import "server-only";
/**
 * طبقة الذكاء الاصطناعي: سلسلة مزودين مجانيين تتحول تلقائياً عند امتلاء الحصة أو الخطأ.
 * - Gemini: يقرأ ملفات PDF والصور، وحصته المجانية أوسع.
 * - Groq: نصوص فقط، ولا يدرّب على البيانات.
 * لتغيير الترتيب: AI_ORDER=groq,gemini في إعدادات Vercel. وإذا فشل الجميع، يرجع المتصل للمحرك المحلي.
 */

export type FilePart = { mime: string; data: string }; // base64
export type AskOpts = { system: string; prompt: string; files?: FilePart[]; maxTokens?: number; timeoutMs?: number; perCallMs?: number; only?: "gemini" | "groq" };
export type AskResult<T> = { json: T; provider: string; model: string };

const GEMINI_MODELS = (process.env.GEMINI_MODELS || "gemini-3.5-flash-lite,gemini-3.6-flash,gemini-3.1-flash-lite,gemini-flash-latest").split(",").map((s) => s.trim()).filter(Boolean);
const GROQ_MODELS = (process.env.GROQ_MODELS || "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",").map((s) => s.trim()).filter(Boolean);

class ProviderError extends Error {
  constructor(public provider: string, public status: number, msg: string, public skipModel = false) { super(msg); }
}

/** يستخرج أول كائن JSON من الرد حتى لو أحاطه النموذج بنص أو علامات ``` */
export function parseJSON<T>(raw: string): T {
  const s = raw.replace(/```(?:json)?/gi, "").trim();
  try { return JSON.parse(s) as T; } catch {}
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1)) as T;
  throw new Error("bad-json");
}

async function gemini(model: string, o: AskOpts): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new ProviderError("gemini", 0, "no key");
  const parts: unknown[] = [...(o.files || []).map((f) => ({ inlineData: { mimeType: f.mime, data: f.data } })), { text: o.prompt }];
  const r = await fetch(`${process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com"}/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: o.system }] },
      contents: [{ role: "user", parts }],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: o.maxTokens || 8192 },
    }),
    signal: AbortSignal.timeout(o.timeoutMs || 55000),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new ProviderError("gemini", r.status, t.slice(0, 300), r.status === 404 || (r.status === 400 && /model/i.test(t)));
  }
  const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
  const text = (j.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
  if (!text) throw new ProviderError("gemini", 502, "empty");
  return text;
}

async function groq(model: string, o: AskOpts): Promise<string> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new ProviderError("groq", 0, "no key");
  if (o.files?.length) throw new ProviderError("groq", 415, "files unsupported");
  const r = await fetch(`${process.env.GROQ_BASE_URL || "https://api.groq.com"}/openai/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: o.system }, { role: "user", content: o.prompt }],
      response_format: { type: "json_object" },
      max_tokens: o.maxTokens || 8192,
      temperature: 0.3,
    }),
    signal: AbortSignal.timeout(o.timeoutMs || 55000),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new ProviderError("groq", r.status, t.slice(0, 300), r.status === 404 || /model_not_found|decommissioned|does not exist/i.test(t));
  }
  const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
  const text = j.choices?.[0]?.message?.content || "";
  if (!text) throw new ProviderError("groq", 502, "empty");
  return text;
}

const RUNNERS = { gemini: { run: gemini, models: GEMINI_MODELS }, groq: { run: groq, models: GROQ_MODELS } } as const;
type Name = keyof typeof RUNNERS;

function order(files: boolean): Name[] {
  const pref = (process.env.AI_ORDER || "gemini,groq").split(",").map((s) => s.trim()).filter((s): s is Name => s in RUNNERS);
  return files ? pref.filter((p) => p === "gemini") : pref;
}

// نموذج ثبت أنه غير موجود لا نعيد تجربته في نفس النسخة من الخادم
const deadModels = new Set<string>();

export function aiConfigured() {
  return !!(process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY);
}

/** يسأل أول مزود متاح ويعيد JSON. يرمي خطأ "ai-unavailable" إذا فشل الجميع */
export async function askJSON<T>(o: AskOpts): Promise<AskResult<T>> {
  const errors: string[] = [];
  // ميزانية وقت كلية حتى لا تتجاوز مدة الدالة في Vercel (60 ثانية)
  const deadline = Date.now() + (o.timeoutMs ? o.timeoutMs + 2000 : 52000);
  for (const name of order(!!o.files?.length).filter((n) => !o.only || n === o.only)) {
    const { run, models } = RUNNERS[name];
    for (const model of models) {
      if (deadModels.has(`${name}:${model}`)) continue;
      const left = deadline - Date.now();
      if (left < 6000) { errors.push(`${name}/${model}: skipped, no time left`); continue; }
      try {
        const raw = await run(model, { ...o, timeoutMs: Math.min(o.perCallMs || 28000, left - 1000) });
        return { json: parseJSON<T>(raw), provider: name, model };
      } catch (e) {
        const pe = e as ProviderError;
        errors.push(`${name}/${model}: ${pe.status ?? ""} ${(pe.message || "").slice(0, 120)}`);
        if (pe.skipModel) { deadModels.add(`${name}:${model}`); continue; }
        if (pe.status === 0 || pe.status === 415 || pe.status === 401 || pe.status === 403) break; // مشكلة مفتاح أو لا يدعم الملفات: المزود التالي
        // ضغط أو حصة أو عطل أو رد غير صالح: كل نموذج له حصته، فنجرّب النموذج التالي لنفس المزود
        continue;
      }
    }
  }
  console.error("[ai] all providers failed:", errors.join(" | "));
  const err = new Error("ai-unavailable") as Error & { details?: string[] };
  err.details = errors;
  throw err;
}

/** فحص خفيف بدون استهلاك حصة التوليد: هل المفاتيح صالحة وما النماذج المتاحة */
export async function health() {
  const out: Record<string, unknown> = {};
  if (process.env.GEMINI_API_KEY) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": process.env.GEMINI_API_KEY }, signal: AbortSignal.timeout(15000) });
      const j = (await r.json().catch(() => ({}))) as { models?: { name: string }[]; error?: { message?: string } };
      const names = (j.models || []).map((m) => m.name.replace("models/", ""));
      out.gemini = r.ok ? { ok: true, wanted: GEMINI_MODELS.map((m) => `${m}:${names.includes(m) ? "yes" : "no"}`), flash: names.filter((n) => /flash/.test(n)).slice(0, 12) } : { ok: false, status: r.status, error: j.error?.message?.slice(0, 160) };
    } catch (e) { out.gemini = { ok: false, error: String(e).slice(0, 160) }; }
  } else out.gemini = { ok: false, error: "no key" };
  if (process.env.GROQ_API_KEY) {
    try {
      const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` }, signal: AbortSignal.timeout(15000) });
      const j = (await r.json().catch(() => ({}))) as { data?: { id: string }[]; error?: { message?: string } };
      const ids = (j.data || []).map((m) => m.id);
      out.groq = r.ok ? { ok: true, wanted: GROQ_MODELS.map((m) => `${m}:${ids.includes(m) ? "yes" : "no"}`) } : { ok: false, status: r.status, error: j.error?.message?.slice(0, 160) };
    } catch (e) { out.groq = { ok: false, error: String(e).slice(0, 160) }; }
  } else out.groq = { ok: false, error: "no key" };
  return out;
}
