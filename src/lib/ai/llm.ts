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
  constructor(public provider: string, public status: number, msg: string, public skipModel = false, public coolMs = 0) { super(msg); }
}

/* ───────── التجديد التلقائي ─────────
 * المزودان يجددان حصتهما بنفسهما: Gemini يومياً منتصف الليل بتوقيت المحيط الهادئ (11 صباحاً بتوقيت الرياض تقريباً)،
 * و Groq يحدد مدة الانتظار في كل رد 429. هنا نتذكر متى يرجع كل نموذج فنتخطاه حتى يتجدد ثم نعود له تلقائياً،
 * بدل ما نضيّع وقت المستخدم على نموذج حصته خالصة. */
const coolUntil = new Map<string, number>(); // "gemini:model" → وقت العودة
const MIN = 60_000, HOUR = 60 * MIN;

/** الوقت الباقي حتى منتصف الليل بتوقيت المحيط الهادئ (موعد تجديد حصة Gemini اليومية) */
export function msToPacificMidnight(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(now).map((x) => [x.type, x.value]));
  const passed = ((Number(p.hour) % 24) * 3600 + Number(p.minute) * 60 + Number(p.second)) * 1000;
  return 24 * HOUR - passed + 30_000; // هامش نصف دقيقة
}

/** يحوّل "2m59.56s" أو "1h2m" أو "7.66s" أو "120ms" إلى مللي ثانية */
export function parseDuration(v?: string | null): number {
  if (!v) return 0;
  if (/^\d+(\.\d+)?$/.test(v.trim())) return Math.round(Number(v) * 1000);
  let ms = 0;
  for (const [, n, u] of v.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)) ms += Number(n) * (u === "h" ? HOUR : u === "m" ? MIN : u === "s" ? 1000 : 1);
  return Math.round(ms);
}

/** مدة التبريد من رد Gemini 429: حصة يومية ← حتى التجديد، وإلا مدة retryDelay */
function geminiCool(body: string): number {
  if (/PerDay|per_day|RequestsPerDay|daily/i.test(body)) return msToPacificMidnight();
  const d = body.match(/"retryDelay"\s*:\s*"([\d.]+)s"/);
  return d ? Math.max(5000, Number(d[1]) * 1000) : MIN;
}

/** مدة التبريد من رد Groq 429: retry-after، وإذا خلصت الحصة اليومية فموعد تجديدها */
function groqCool(h: Headers): number {
  const after = parseDuration(h.get("retry-after"));
  const dayLeft = Number(h.get("x-ratelimit-remaining-requests") ?? "1");
  const dayReset = dayLeft <= 0 ? parseDuration(h.get("x-ratelimit-reset-requests")) : 0;
  return Math.max(after, dayReset, 5000);
}

function cool(key: string, ms: number) {
  if (ms > 0) coolUntil.set(key, Math.max(coolUntil.get(key) || 0, Date.now() + Math.min(ms, 26 * HOUR)));
}
function cooling(key: string) {
  const t = coolUntil.get(key);
  if (!t) return 0;
  if (t <= Date.now()) { coolUntil.delete(key); return 0; } // تجددت: نرجع لها تلقائياً
  return t - Date.now();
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
    const gone = r.status === 404 || (r.status === 400 && /model/i.test(t) && /not found|not supported|deprecat/i.test(t));
    throw new ProviderError("gemini", r.status, t.slice(0, 300), gone, gone ? 6 * HOUR : r.status === 429 ? geminiCool(t) : r.status >= 500 ? 30_000 : 0);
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
    const gone = r.status === 404 || /model_not_found|decommissioned|does not exist/i.test(t);
    throw new ProviderError("groq", r.status, t.slice(0, 300), gone, gone ? 6 * HOUR : r.status === 429 ? groqCool(r.headers) : r.status >= 500 ? 30_000 : 0);
  }
  const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
  const text = j.choices?.[0]?.message?.content || "";
  if (!text) throw new ProviderError("groq", 502, "empty");
  return text;
}

const RUNNERS = { gemini: { run: gemini, models: GEMINI_MODELS }, groq: { run: groq, models: GROQ_MODELS } } as const;
type Name = keyof typeof RUNNERS;

/* ───────── اكتشاف النماذج البديلة ─────────
 * إذا أوقفت Google أو Groq نموذجاً من قائمتنا، نسأل المزود عن نماذجه المتاحة ونضيف أنسبها تلقائياً،
 * فلا يتعطل الموقع لين أحد يحدّث القائمة يدوياً. تُحدَّث القائمة كل 6 ساعات. */
const discovered: Record<Name, { at: number; models: string[] }> = { gemini: { at: 0, models: [] }, groq: { at: 0, models: [] } };

async function listModels(name: Name): Promise<string[]> {
  if (name === "gemini") {
    const key = process.env.GEMINI_API_KEY; if (!key) return [];
    const r = await fetch(`${process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com"}/v1beta/models?pageSize=200`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(6000) });
    const j = (await r.json().catch(() => ({}))) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    return (j.models || [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => m.name.replace("models/", ""))
      .filter((n) => /flash/.test(n) && !/image|tts|audio|live|thinking|embedding|exp/i.test(n))
      // المستقرة قبل التجريبية (preview حصتها أضيق)، ثم الأسرع والأحدث
      .sort((a, b) => Number(/preview/.test(a)) - Number(/preview/.test(b)) || Number(/lite/.test(b)) - Number(/lite/.test(a)) || b.localeCompare(a, "en", { numeric: true }));
  }
  const key = process.env.GROQ_API_KEY; if (!key) return [];
  const r = await fetch(`${process.env.GROQ_BASE_URL || "https://api.groq.com"}/openai/v1/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(6000) });
  const j = (await r.json().catch(() => ({}))) as { data?: { id: string; active?: boolean }[] };
  return (j.data || [])
    .filter((m) => m.active !== false && !/whisper|guard|tts|playai|orpheus|compound|prompt/i.test(m.id))
    .map((m) => m.id)
    .sort((a, b) => Number(/gpt-oss-120b|70b|llama-4/.test(b)) - Number(/gpt-oss-120b|70b|llama-4/.test(a)));
}

/** النماذج المرشحة: قائمتنا أولاً، ثم البدائل المكتشفة إذا كان شيء من قائمتنا متوقف */
async function candidates(name: Name): Promise<string[]> {
  const base = RUNNERS[name].models;
  const anyGone = base.some((m) => (coolUntil.get(`${name}:${m}`) || 0) - Date.now() > 5 * HOUR);
  if (!anyGone) return [...base];
  const d = discovered[name];
  if (Date.now() - d.at > 6 * HOUR) {
    d.at = Date.now();
    try { d.models = (await listModels(name)).slice(0, 6); } catch { d.models = []; }
  }
  return [...base, ...d.models.filter((m) => !base.includes(m))];
}

function order(files: boolean): Name[] {
  const pref = (process.env.AI_ORDER || "gemini,groq").split(",").map((s) => s.trim()).filter((s): s is Name => s in RUNNERS);
  return files ? pref.filter((p) => p === "gemini") : pref;
}

export function aiConfigured() {
  return !!(process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY);
}

/** يسأل أول مزود متاح ويعيد JSON. يرمي خطأ "ai-unavailable" إذا فشل الجميع */
export async function askJSON<T>(o: AskOpts): Promise<AskResult<T>> {
  const errors: string[] = [];
  // ميزانية وقت كلية حتى لا تتجاوز مدة الدالة في Vercel (60 ثانية)
  const deadline = Date.now() + (o.timeoutMs ? o.timeoutMs + 2000 : 52000);
  const names = order(!!o.files?.length).filter((n) => !o.only || n === o.only);
  const tried = new Set<string>(), brokenKey = new Set<Name>();
  // جولتان: الثانية تجرّب البدائل المكتشفة إذا توقف نموذج أثناء الجولة الأولى
  for (let pass = 0; pass < 2; pass++) {
    // الترتيب: النماذج الجاهزة أولاً، ثم اللي في فترة التبريد (أقربها تجدداً) كمحاولة أخيرة بدل الفشل مباشرة
    const ready: [Name, string][] = [], waiting: [Name, string, number][] = [];
    for (const name of names) {
      if (brokenKey.has(name)) continue;
      for (const model of await candidates(name)) {
        const key = `${name}:${model}`;
        if (tried.has(key)) continue;
        const left = cooling(key);
        if (!left) ready.push([name, model]);
        else if (left < 5 * HOUR) waiting.push([name, model, left]);
        else if (pass === 0) errors.push(`${name}/${model}: retired, recheck in ${Math.round(left / HOUR)}h`); // متوقف: لا نعيده
      }
    }
    waiting.sort((x, y) => x[2] - y[2]);
    const queue = [...ready, ...waiting.map(([n, m]) => [n, m] as [Name, string])];
    if (!queue.length) break;
    for (const [name, model] of queue) {
      if (brokenKey.has(name)) continue;
      const key = `${name}:${model}`;
      tried.add(key);
      const left = deadline - Date.now();
      if (left < 6000) { errors.push(`${name}/${model}: skipped, no time left`); continue; }
      try {
        const raw = await RUNNERS[name].run(model, { ...o, timeoutMs: Math.min(o.perCallMs || 28000, left - 1000) });
        coolUntil.delete(key);
        return { json: parseJSON<T>(raw), provider: name, model };
      } catch (e) {
        const pe = e as ProviderError;
        errors.push(`${name}/${model}: ${pe.status ?? ""} ${(pe.message || "").slice(0, 120)}`);
        if (pe.coolMs) cool(key, pe.coolMs);
        // مشكلة مفتاح أو لا يدعم الملفات: نتخطى المزود كله
        if (pe.status === 0 || pe.status === 415 || pe.status === 401 || pe.status === 403) brokenKey.add(name);
        // غير ذلك (ضغط، حصة، عطل، رد غير صالح): كل نموذج له حصته، فنجرّب التالي
      }
    }
  }
  console.error("[ai] all providers failed:", errors.join(" | "));
  const err = new Error("ai-unavailable") as Error & { details?: string[] };
  err.details = errors;
  throw err;
}

/** حالة التجديد: أي النماذج في فترة انتظار ومتى ترجع (بتوقيت الرياض) */
export function cooldowns() {
  const fmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });
  const out: Record<string, string> = {};
  for (const [k, t] of coolUntil) if (t > Date.now()) out[k] = `يرجع ${fmt.format(t)} (بعد ${Math.ceil((t - Date.now()) / MIN)} دقيقة)`;
  return { waiting: out, discovered: { gemini: discovered.gemini.models, groq: discovered.groq.models }, geminiDailyResetIn: `${Math.round(msToPacificMidnight() / MIN)} دقيقة` };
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
