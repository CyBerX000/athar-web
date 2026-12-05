import "server-only";
import type { Bi, CvData, Docs, JobAd, Lang } from "../types";
import { atsScore, bi, emptyCv } from "../cv";
import { askJSON, type FilePart } from "./llm";
import * as mock from "./mock";

/* ---------- أدوات ---------- */

const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : typeof v === "number" ? String(v) : "");
const toBi = (v: unknown, max = 2000): Bi => {
  if (v && typeof v === "object") { const o = v as Record<string, unknown>; return { ar: str(o.ar, max), en: str(o.en, max) }; }
  const s = str(v, max);
  return /[؀-ۿ]/.test(s) ? { ar: s, en: "" } : { ar: "", en: s };
};
const arr = (v: unknown, cap = 30): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object").slice(0, cap) : []);

/** يحوّل رد النموذج إلى CvData سليم مهما كان شكله */
export function normalizeCv(raw: unknown, keep?: CvData): CvData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const p = (r.personal && typeof r.personal === "object" ? r.personal : {}) as Record<string, unknown>;
  const base = emptyCv();
  const cv: CvData = {
    personal: { name: toBi(p.name, 120), title: toBi(p.title, 160), email: str(p.email, 160), phone: str(p.phone, 60), city: toBi(p.city, 120), linkedin: str(p.linkedin, 300) },
    links: keep?.links || base.links,
    education: arr(r.education).map((e) => ({ degree: toBi(e.degree, 200), school: toBi(e.school, 200), year: str(e.year, 30) })),
    experience: arr(r.experience).map((e) => ({ title: toBi(e.title, 160), org: toBi(e.org, 160), from: str(e.from, 40), to: str(e.to, 40), current: e.current === true || e.current === "true", details: toBi(e.details, 3000) })),
    skills: (Array.isArray(r.skills) ? r.skills : []).slice(0, 40).map((s) => toBi(s, 80)).filter((s) => s.ar || s.en),
    certificates: arr(r.certificates).map((c) => ({ name: toBi(c.name, 200), issuer: toBi(c.issuer, 200), date: str(c.date, 40), url: str(c.url, 300) })),
    projects: arr(r.projects).map((x, i) => ({ name: toBi(x.name, 200), role: toBi(x.role, 120), url: str(x.url, 300), desc: toBi(x.desc, 1500), file: keep?.projects[i]?.file || "" })),
  };
  return cv;
}

const LANG_RULES = `
- العربية: فصحى مهنية مبسطة وواضحة، بدون تكلّف أو سجع، وبصيغة المتكلم في الرسالة.
- الإنجليزية: صياغة مهنية طبيعية كما يكتبها محترف، لا ترجمة حرفية. استخدم أفعال إنجاز قوية (Led, Built, Reduced…).
- الأسماء الشخصية: انقلها صوتياً بالطريقة الشائعة (مثل: Mohammed، Alotaibi)، والجهات المعروفة باسمها الرسمي إن كان معروفاً.
- لا تخترع أي معلومة أو رقم أو تاريخ أو شهادة غير موجودة في المدخلات.
- فصل اللغتين إلزامي: النسخة الإنجليزية ما فيها ولا حرف عربي أبداً (ترجم كل شيء، وانقل أسماء الجهات والأماكن صوتياً، مثل «شركة ميديسترا» ← Medistra، «الطائف» ← Taif).
- النسخة العربية بالعربي بالكامل، ولا يبقى فيها إنجليزي إلا الاختصارات والأدوات والأسماء المعروفة عالمياً (ATS, SEO, Excel, Power BI, LinkedIn, PMP)، ولا تكتب جملة أو عبارة إنجليزية فيها.`;

/* ---------- 1) قراءة السيرة والإعلان ---------- */

export type ExtractIn = {
  cv: CvData;                // ما عبّأه المستخدم في النموذج (قد يكون فارغاً عند الرفع)
  fileText?: string;         // نص مستخرج من PDF أو Word
  file?: FilePart;           // ملف PDF ممسوح ضوئياً يقرؤه Gemini مباشرة
  adText?: string;
  adImage?: FilePart;
  org?: string;
  title?: string;
};
export type ExtractOut = { cv: CvData; ad: JobAd | null; srcLang: Lang; flags: Record<string, string>; engine: string };

type ExtractJSON = { src_lang?: string; cv?: unknown; flags?: { path?: string; why?: string }[]; ad?: { org?: string; title?: string; requirements?: unknown; keywords?: unknown; text?: string; lang?: string } | null };

export async function extract(i: ExtractIn): Promise<ExtractOut> {
  const hasAd = !!(i.adText?.trim() || i.adImage);
  const files: FilePart[] = [];
  if (i.file) files.push(i.file);
  if (i.adImage) files.push(i.adImage);
  const formFilled = !!(i.cv.personal.name.ar || i.cv.personal.name.en);

  const system = `أنت خبير توظيف وكاتب سير ذاتية متوافقة مع أنظمة ATS في السوق الخليجي. مهمتك استخراج بيانات السيرة وتنظيمها بدقة، وكتابة كل حقل باللغتين العربية والإنجليزية.
${LANG_RULES}
- أعد JSON فقط بالشكل المطلوب، بدون أي نص خارجه.`;

  const prompt = `${formFilled ? `## بيانات عبّأها المستخدم بنفسه (اعتمدها كما هي، وصحّح الإملاء فقط، وأكمل اللغة الأخرى):\n${JSON.stringify(stripLinks(i.cv))}\n` : ""}
${i.fileText ? `## نص ملف السيرة المرفوع:\n"""\n${i.fileText.slice(0, 24000)}\n"""\n` : ""}${i.file ? "## ملف السيرة مرفق (PDF).\n" : ""}
${hasAd ? `## إعلان الوظيفة${i.adImage ? " (صورته مرفقة" + (i.file ? "، وهي الملف الأخير" : "") + ")" : ""}:\n${i.adText ? `"""\n${i.adText.slice(0, 8000)}\n"""` : ""}\nالجهة كما كتبها المستخدم: ${i.org || "غير محددة"} · المسمى: ${i.title || "غير محدد"}\n` : "لا يوجد إعلان وظيفة.\n"}
## المطلوب: JSON بهذا الشكل بالضبط
{
  "src_lang": "ar أو en (لغة السيرة الأصلية)",
  "cv": {
    "personal": {"name":{"ar":"","en":""},"title":{"ar":"","en":""},"email":"","phone":"","city":{"ar":"","en":""},"linkedin":""},
    "education": [{"degree":{"ar":"الدرجة والتخصص","en":""},"school":{"ar":"","en":""},"year":"سنة التخرج"}],
    "experience": [{"title":{"ar":"","en":""},"org":{"ar":"","en":""},"from":"الشهر والسنة كما في الأصل","to":"","current":false,"details":{"ar":"كل مهمة أو إنجاز في سطر منفصل","en":"one line per bullet"}}],
    "skills": [{"ar":"","en":""}],
    "certificates": [{"name":{"ar":"","en":""},"issuer":{"ar":"","en":""},"date":"","url":""}],
    "projects": [{"name":{"ar":"","en":""},"role":{"ar":"","en":""},"url":"","desc":{"ar":"","en":""}}]
  },
  "flags": [{"path":"المسار بالبادئات: personal.<الحقل> أو edu.<رقم>.<الحقل> أو exp.<رقم>.<الحقل> أو certs.<رقم>.<الحقل> أو proj.<رقم>.<الحقل>، مثل personal.phone أو exp.0.from","why":"سبب الشك باختصار بالعربية"}],
  "ad": ${hasAd ? `{"org":"اسم الجهة","title":"المسمى الوظيفي","requirements":["أهم 4-8 متطلبات بصياغة قصيرة"],"keywords":["8-15 كلمة مفتاحية للفرز ATS: مهارات وأدوات ومؤهلات، بلغة الإعلان"],"text":"نص الإعلان كما قرأته (إن كان من صورة)","lang":"ar أو en"}` : "null"}
}
قواعد: الخبرات من الأحدث للأقدم. كل مهارة 5 كلمات بحد أقصى. ضع في flags فقط ما لم تكن متأكداً منه (تاريخ ناقص، رقم غير واضح، اسم جهة غامض). اترك الحقل فارغاً "" إن لم يوجد.`;

  try {
    const { json, provider } = await askJSON<ExtractJSON>({ system, prompt, files, maxTokens: 12000 });
    const cv = normalizeCv(json.cv, i.cv);
    if (formFilled) mergeForm(cv, i.cv);
    const srcLang: Lang = json.src_lang === "en" ? "en" : json.src_lang === "ar" ? "ar" : /[؀-ۿ]/.test(JSON.stringify(i.cv) + (i.fileText || "")) ? "ar" : "en";
    const flags: Record<string, string> = {};
    for (const f of Array.isArray(json.flags) ? json.flags.slice(0, 20) : []) if (f?.path) flags[str(f.path, 60)] = str(f.why, 160) || "تحقق من هذا الحقل";
    let ad: JobAd | null = null;
    if (hasAd && json.ad) {
      const a = json.ad;
      ad = {
        text: i.adText?.trim() || str(a.text, 8000), imagePath: null,
        org: i.org?.trim() || str(a.org, 160), title: i.title?.trim() || str(a.title, 160),
        requirements: (Array.isArray(a.requirements) ? a.requirements : []).map((x) => str(x, 200)).filter(Boolean).slice(0, 10),
        keywords: (Array.isArray(a.keywords) ? a.keywords : []).map((x) => str(x, 60)).filter(Boolean).slice(0, 15),
        lang: a.lang === "en" ? "en" : "ar",
      };
    } else if (hasAd) ad = mock.parseAd(i.adText || "", i.org, i.title);
    return { cv, ad, srcLang, flags, engine: provider };
  } catch (e) {
    if ((e as Error).message !== "ai-unavailable" && !(e instanceof SyntaxError)) console.error("[ai] extract", e);
    // المحرك المحلي: يحافظ على بيانات النموذج، ويحلل الإعلان بالقواعد
    const ad = i.adText?.trim() ? mock.parseAd(i.adText, i.org, i.title) : i.org || i.title ? mock.parseAd("", i.org, i.title) : null;
    const srcLang: Lang = /[؀-ۿ]/.test(JSON.stringify(i.cv)) || !formFilled ? "ar" : "en";
    return { cv: mock.bilingual(i.cv), ad, srcLang, flags: {}, engine: "local" };
  }
}

function stripLinks(cv: CvData) { const { links: _l, ...rest } = cv; void _l; return rest; }

/** ما كتبه المستخدم بيده في لغة المصدر يبقى كما هو */
function mergeForm(out: CvData, form: CvData) {
  const keep = (o: Bi, f: Bi) => { if (f.ar) o.ar = f.ar; if (f.en) o.en = f.en; };
  keep(out.personal.name, form.personal.name); keep(out.personal.title, form.personal.title); keep(out.personal.city, form.personal.city);
  out.personal.email = form.personal.email || out.personal.email; out.personal.phone = form.personal.phone || out.personal.phone; out.personal.linkedin = form.personal.linkedin || out.personal.linkedin;
  if (out.experience.length < form.experience.length) out.experience = mock.bilingual(form).experience;
  if (out.education.length < form.education.length) out.education = mock.bilingual(form).education;
  if (out.skills.length < form.skills.length) out.skills = mock.bilingual(form).skills;
  if (out.certificates.length < form.certificates.length) out.certificates = mock.bilingual(form).certificates;
  if (out.projects.length < form.projects.length) out.projects = mock.bilingual(form).projects;
}

/* ---------- 2) الملخص ورسالة التغطية ---------- */

type DocsJSON = { summary?: unknown; letter?: { opening?: unknown; body?: unknown; closing?: unknown } };

export function normalizeDocs(raw: DocsJSON | undefined, fallback: Docs): Docs {
  const l = raw?.letter || {};
  const body = (Array.isArray(l.body) ? l.body : []).slice(0, 4).map((b) => toBi(b, 1500)).filter((b) => b.ar || b.en);
  const s = toBi(raw?.summary, 900);
  return {
    summary: { ar: s.ar || fallback.summary.ar, en: s.en || fallback.summary.en },
    letter: {
      opening: pickBi(toBi(l.opening, 300), fallback.letter.opening),
      body: body.length ? body : fallback.letter.body,
      closing: pickBi(toBi(l.closing, 600), fallback.letter.closing),
    },
  };
}
const pickBi = (a: Bi, b: Bi): Bi => ({ ar: a.ar || b.ar, en: a.en || b.en });

export async function generate(cv: CvData, ad: JobAd | null): Promise<{ docs: Docs; ats: number | null; engine: string }> {
  const base = mock.generate(cv, ad);
  const system = `أنت كاتب سير ذاتية ورسائل تغطية محترف للسوق الخليجي، تكتب باللغتين العربية والإنجليزية.
${LANG_RULES}
- الملخص المهني: جملتان أو ثلاث (40-60 كلمة)، يبرز التخصص وأقوى الخبرات والمهارات${ad ? " المطابقة لمتطلبات الإعلان وكلماته المفتاحية" : ""}، بدون ضمير المتكلم في الإنجليزية.
- رسالة التغطية: افتتاحية تحية قصيرة، ثم 2-3 فقرات (لماذا هذه الوظيفة، وما الذي تقدمه بأدلة من الخبرات، ولماذا هذه الجهة)، ثم خاتمة مهذبة تطلب مقابلة. 180-260 كلمة.
- أعد JSON فقط.`;
  const prompt = `## السيرة (ثنائية اللغة):\n${JSON.stringify(stripLinks(cv))}\n
${ad ? `## الإعلان:\nالجهة: ${ad.names ? `${ad.names.org.ar} / ${ad.names.org.en}` : ad.org || "غير مذكورة"}\nالمسمى: ${ad.names ? `${ad.names.title.ar} / ${ad.names.title.en}` : ad.title || "غير مذكور"}\nالمتطلبات: ${ad.requirements.join(" | ")}\nالكلمات المفتاحية: ${ad.keywords.join("، ")}\nالنص: """${(ad.text || "").slice(0, 5000)}"""` : "## لا يوجد إعلان: اكتب ملخصاً عاماً قوياً، ورسالة عامة قابلة للتعديل تذكر [اسم الجهة] بين قوسين."}
## الشكل المطلوب:
{"summary":{"ar":"","en":""},"letter":{"opening":{"ar":"","en":""},"body":[{"ar":"","en":""}],"closing":{"ar":"","en":""}}}
لا تكتب التوقيع أو الاسم في الخاتمة، فهو يضاف تلقائياً.`;
  try {
    const { json, provider } = await askJSON<DocsJSON>({ system, prompt, maxTokens: 6000 });
    const docs = normalizeDocs(json, base.docs);
    return { docs, ats: ad ? atsScore(cv, ad.keywords, docs) : null, engine: provider };
  } catch {
    return { ...base, engine: "local" };
  }
}

/* ---------- 3) التعديل بالمحادثة ---------- */

export type ChatPatch = {
  reply: string;
  docs?: Docs;
  experience?: { index: number; details: Bi }[];
  skills?: Bi[];
  engine: string;
};
type ChatJSON = {
  reply?: string;
  summary?: unknown;
  letter?: { opening?: unknown; body?: unknown; closing?: unknown };
  experience?: { index?: number; details?: unknown }[];
  skills?: unknown;
};

export async function chatEdit(i: { msg: string; tab: "cv" | "letter"; target: Lang | "both"; cv: CvData; docs: Docs; ad: JobAd | null; history: { ai: boolean; t: string }[] }): Promise<ChatPatch | null> {
  const scope = i.target === "both" ? "طبّق التعديل على النسختين العربية والإنجليزية معاً." : `طبّق التعديل على النسخة ${i.target === "ar" ? "العربية" : "الإنجليزية"} فقط، وأعد الأخرى كما هي.`;
  const system = `أنت مساعد تحرير داخل موقع "أثر" للسير الذاتية. المستخدم يطلب تعديلاً على ${i.tab === "cv" ? "سيرته" : "رسالة التغطية"}، وأنت تعدّل النص مباشرة.
${LANG_RULES}
- ${scope}
- عدّل فقط ما طلبه المستخدم، وأبقِ الباقي حرفياً.
- إذا ظهر في المحادثة رد يبدأ بـ [تراجع]، فالمستخدم رجع للنسخة السابقة: النصوص المرسلة لك هي النسخة المعتمدة الحالية، ولا تُرجع التعديل المُلغى إلا إذا طلبه من جديد.
- إذا طلب التراجع أو الرجوع لنسخة سابقة، لا تعيد الكتابة من ذاكرتك: قل له يضغط زر التراجع ↩︎ فوق المحادثة.
- لا تغيّر التصميم أو الألوان أو القوالب (يتولاها الموقع)، ولا تضف جداول أو أعمدة أو رموزاً.
- إن طلب معلومة غير موجودة (رقم، إنجاز، شهادة)، لا تخترعها: اطلب منه في الرد أن يزودك بها.
- إن طلب إضافة كلمة مفتاحية من الإعلان: أضفها إلى المهارات بنصها كما وردت في نسخة لغة الإعلان (لأن أنظمة ATS تبحث عنها حرفياً)، وبترجمتها المهنية في النسخة الأخرى (مثال: {"ar":"تدقيق لغوي","en":"Proofreading"}). أسماء الأدوات والاختصارات تبقى كما هي في النسختين. واذكرها أيضاً في نقطة خبرة مناسبة إن كانت تصف عملاً مذكوراً فيها. لا تضف خبرة جديدة.
- "skills" إن أرسلتها: القائمة الكاملة بعد التعديل (القديمة مع الجديدة)، كل مهارة 5 كلمات بحد أقصى.
- "reply": جملة أو جملتان بالعربية الفصحى المبسطة، بصيغة المفرد، تشرح ما عدّلته.
- أعد JSON فقط، وضع فيه الحقول التي تغيّرت فقط.`;
  const prompt = `## السيرة الحالية:\n${JSON.stringify({ title: i.cv.personal.title, experience: i.cv.experience.map((e, n) => ({ index: n, title: e.title, org: e.org, details: e.details })), skills: i.cv.skills })}
## الملخص والرسالة الحاليان:\n${JSON.stringify(i.docs)}
${i.ad ? `## الإعلان: ${i.ad.title} · ${i.ad.org} · الكلمات: ${i.ad.keywords.join("، ")}` : ""}
## آخر المحادثة:\n${i.history.slice(-6).map((m) => `${m.ai ? "المساعد" : "المستخدم"}: ${m.t}`).join("\n")}
## طلب المستخدم الآن: ${i.msg}
## الشكل (ضع فقط ما تغيّر):
{"reply":"","summary":{"ar":"","en":""},"letter":{"opening":{"ar":"","en":""},"body":[{"ar":"","en":""}],"closing":{"ar":"","en":""}},"experience":[{"index":0,"details":{"ar":"سطر لكل نقطة","en":""}}],"skills":[{"ar":"","en":""}]}`;
  try {
    const { json, provider } = await askJSON<ChatJSON>({ system, prompt, maxTokens: 6000 });
    const out: ChatPatch = { reply: str(json.reply, 600) || "عدّلت النص كما طلبت.", engine: provider };
    if (json.summary || json.letter) {
      const merged: DocsJSON = { summary: json.summary ? mergeBi(i.docs.summary, toBi(json.summary, 900)) : i.docs.summary, letter: json.letter ? {
        opening: json.letter.opening ? mergeBi(i.docs.letter.opening, toBi(json.letter.opening, 300)) : i.docs.letter.opening,
        body: Array.isArray(json.letter.body) && json.letter.body.length ? json.letter.body.map((b, n) => mergeBi(i.docs.letter.body[n] || bi(), toBi(b, 1500))) : i.docs.letter.body,
        closing: json.letter.closing ? mergeBi(i.docs.letter.closing, toBi(json.letter.closing, 600)) : i.docs.letter.closing,
      } : i.docs.letter };
      out.docs = normalizeDocs(merged, i.docs);
    }
    if (Array.isArray(json.experience)) {
      out.experience = json.experience.filter((e) => typeof e?.index === "number" && i.cv.experience[e.index!]).slice(0, 10)
        .map((e) => ({ index: e.index!, details: mergeBi(i.cv.experience[e.index!].details, toBi(e.details, 3000)) }));
    }
    if (Array.isArray(json.skills) && json.skills.length) {
      const next = json.skills.slice(0, 40).map((s) => toBi(s, 80)).filter((s) => s.ar || s.en);
      // إن أعاد النموذج الجديد فقط بدل القائمة الكاملة، ولم يطلب المستخدم حذفاً، نضيفها للقديمة
      const removing = /(احذف|حذف|شيل|أزل|ازل|remove|delete)/i.test(i.msg);
      if (!removing && next.length < i.cv.skills.length) {
        const key = (b: Bi) => (b.ar + "|" + b.en).toLowerCase();
        const have = new Set(i.cv.skills.map(key));
        out.skills = [...i.cv.skills, ...next.filter((b) => !have.has(key(b)))];
      } else out.skills = next;
    }
    return out;
  } catch {
    return null;
  }
}
/** إن أعاد النموذج لغة واحدة فقط، نحتفظ بالأخرى كما كانت */
const mergeBi = (old: Bi, nu: Bi): Bi => ({ ar: nu.ar || old.ar, en: nu.en || old.en });


/* ---------- 4) إكمال الترجمة الناقصة ---------- */

const AR = /[\u0600-\u06FF]/;
/** عبارة إنجليزية (3 كلمات أو أكثر) داخل نص عربي: تحتاج تعريب. الاختصارات وأسماء الأدوات القصيرة مسموحة */
const EN_PHRASE = /[A-Za-z][a-z]+(?:[\s,-]+[A-Za-z][a-z]+){2,}/;
type Slot = { id: string; get: () => Bi; set: (v: Bi) => void; arOk?: boolean };

/** الحقول التي تحتاج ترجمة: نسخة إنجليزية فيها عربي، أو نسخة عربية بلا عربي (عدا أسماء الجهات والأشخاص) */
function slots(cv: CvData): Slot[] {
  const out: Slot[] = [];
  const add = (id: string, o: Record<string, unknown>, k: string, arOk = false) => out.push({ id, get: () => o[k] as Bi, set: (v) => { o[k] = v; }, arOk });
  add("personal.title", cv.personal, "title"); add("personal.city", cv.personal, "city", true);
  cv.skills.forEach((_, n) => out.push({ id: `skills.${n}`, get: () => cv.skills[n], set: (v) => { cv.skills[n] = v; } }));
  cv.experience.forEach((e, n) => { add(`exp.${n}.title`, e, "title"); add(`exp.${n}.org`, e, "org", true); add(`exp.${n}.details`, e, "details"); });
  cv.education.forEach((e, n) => { add(`edu.${n}.degree`, e, "degree"); add(`edu.${n}.school`, e, "school", true); });
  cv.certificates.forEach((c, n) => { add(`certs.${n}.name`, c, "name", true); add(`certs.${n}.issuer`, c, "issuer", true); });
  cv.projects.forEach((p, n) => { add(`proj.${n}.name`, p, "name", true); add(`proj.${n}.role`, p, "role"); add(`proj.${n}.desc`, p, "desc"); });
  return out;
}

/** يترجم ما نقص من النسختين في طلب واحد صغير. يعدّل cv مباشرة ويعيد عدد الحقول المترجمة */
export async function fixBilingual(cv: CvData): Promise<number> {
  const todo: { id: string; text: string; to: Lang; s: Slot }[] = [];
  for (const s of slots(cv)) {
    const b = s.get();
    if (!b || (!b.ar && !b.en)) continue;
    if (b.en && AR.test(b.en)) todo.push({ id: s.id, text: b.en, to: "en", s });
    else if (!b.en && b.ar) todo.push({ id: s.id, text: b.ar, to: "en", s });
    const src = b.ar || b.en;
    const oneToken = /^[A-Za-z0-9][\w.+#&]*$/.test(src.trim()); // Excel, SAP, IFRS: تبقى كما هي
    if (!s.arOk && !oneToken && ((b.ar && !AR.test(b.ar)) || (!b.ar && b.en))) todo.push({ id: s.id, text: b.ar || b.en, to: "ar", s });
    else if (!s.arOk && b.ar && AR.test(b.ar) && EN_PHRASE.test(b.ar)) todo.push({ id: s.id, text: b.ar, to: "ar", s });
  }
  if (!todo.length) return 0;
  const system = `أنت مترجم مهني للسير الذاتية بين العربية والإنجليزية.
${LANG_RULES}
- أسماء الأدوات والبرامج والاختصارات المعروفة (Excel, SAP, IFRS, Power BI, SEO) تبقى كما هي في النسختين.
- المصطلح المركّب يُترجم ويبقى الاختصار، مثل On-Page SEO ← «تحسين SEO داخل الصفحة».
- المهارة 5 كلمات بحد أقصى. النقاط المتعددة: سطر لكل نقطة كما في الأصل.
- أعد JSON فقط.`;
  const prompt = `ترجم كل عنصر إلى اللغة المحددة في "to". إذا كان النص مختلطاً، أعد كتابته كاملاً باللغة المطلوبة (وفي العربي أبقِ فقط الاختصارات وأسماء الأدوات):\n${JSON.stringify(todo.slice(0, 60).map(({ id, text, to }) => ({ id: `${id}>${to}`, text, to })))}\n\nالشكل: {"t":{"<id>":"الترجمة"}}`;
  try {
    const { json } = await askJSON<{ t?: Record<string, string> }>({ system, prompt, maxTokens: 4000, timeoutMs: 25000 });
    let n = 0;
    for (const x of todo.slice(0, 60)) {
      const v = str(json.t?.[`${x.id}>${x.to}`], 3000);
      if (!v) continue;
      if (x.to === "en" && AR.test(v)) continue;
      if (x.to === "ar" && !AR.test(v) && !/^[A-Za-z0-9 .+#&/-]{1,30}$/.test(v)) continue;
      x.s.set({ ...x.s.get(), [x.to]: v });
      n++;
    }
    return n;
  } catch { return 0; }
}


/* ---------- 5) فصل اللغتين في الملخص والرسالة + اسم الجهة والمسمى ---------- */

/** يراجع الملخص والرسالة: أي عربي في الإنجليزي، أو عبارات إنجليزية في العربي، يعاد كتابتها. يعدّل docs مباشرة */
export async function fixDocsLang(docs: Docs): Promise<number> {
  const fields: { id: string; get: () => Bi; set: (v: Bi) => void }[] = [
    { id: "summary", get: () => docs.summary, set: (v) => { docs.summary = v; } },
    { id: "opening", get: () => docs.letter.opening, set: (v) => { docs.letter.opening = v; } },
    ...docs.letter.body.map((_, n) => ({ id: `body.${n}`, get: () => docs.letter.body[n], set: (v: Bi) => { docs.letter.body[n] = v; } })),
    { id: "closing", get: () => docs.letter.closing, set: (v) => { docs.letter.closing = v; } },
  ];
  const todo: { id: string; to: Lang; text: string; ref: string; f: (typeof fields)[number] }[] = [];
  for (const f of fields) {
    const b = f.get();
    if (b.en && AR.test(b.en)) todo.push({ id: `${f.id}>en`, to: "en", text: b.en, ref: b.ar, f });
    if (b.ar && EN_PHRASE.test(b.ar)) todo.push({ id: `${f.id}>ar`, to: "ar", text: b.ar, ref: b.en, f });
  }
  if (!todo.length) return 0;
  const system = `أنت محرر لغوي للسير الذاتية ورسائل التغطية.
${LANG_RULES}
- أعد كتابة كل نص كاملاً باللغة المطلوبة بنفس المعنى والطول، وصحّح فقط الأجزاء المكتوبة باللغة الخطأ.
- أعد JSON فقط.`;
  const prompt = `${JSON.stringify(todo.map(({ id, to, text, ref }) => ({ id, to, text, other_language_version: ref.slice(0, 1500) })))}

الشكل: {"t":{"<id>":"النص بعد التصحيح"}}`;
  try {
    const { json } = await askJSON<{ t?: Record<string, string> }>({ system, prompt, maxTokens: 5000, timeoutMs: 25000 });
    let n = 0;
    for (const x of todo) {
      const v = str(json.t?.[x.id], 3000);
      if (!v || (x.to === "en" && AR.test(v)) || (x.to === "ar" && !AR.test(v))) continue;
      x.f.set({ ...x.f.get(), [x.to]: v });
      n++;
    }
    return n;
  } catch { return 0; }
}

/** اسم الجهة والمسمى باللغتين، لسطر الجهة في الرسالة. يعيد الإعلان بعد التعبئة (أو نفسه لو مكتمل) */
export async function adNames(ad: JobAd | null): Promise<JobAd | null> {
  if (!ad || (!ad.org && !ad.title)) return ad;
  const n = ad.names;
  const ok = (b: Bi | undefined, raw: string) => !raw || (b && b.ar && b.en && !AR.test(b.en));
  if (n && ok(n.org, ad.org) && ok(n.title, ad.title)) return ad;
  const clean = (x: string) => x.replace(/_/g, " ").trim();
  try {
    const { json } = await askJSON<{ org?: unknown; title?: unknown }>({
      system: `أنت مترجم مهني. ${LANG_RULES}
- أعد JSON فقط.`,
      prompt: `اكتب اسم الجهة والمسمى الوظيفي باللغتين. اسم الجهة: انقله صوتياً أو استخدم اسمها الرسمي المعروف (بدون كلمة "شركة" في الإنجليزي إلا إن كانت جزءاً من الاسم). المسمى: ترجمة مهنية.
الجهة: ${clean(ad.org) || "-"}
المسمى: ${clean(ad.title) || "-"}

الشكل: {"org":{"ar":"","en":""},"title":{"ar":"","en":""}}`,
      maxTokens: 600, timeoutMs: 15000,
    });
    const org = toBi(json.org, 160), title = toBi(json.title, 160);
    if (AR.test(org.en)) org.en = ""; if (AR.test(title.en)) title.en = "";
    return { ...ad, names: { org: { ar: org.ar || clean(ad.org), en: org.en }, title: { ar: title.ar || clean(ad.title), en: title.en } } };
  } catch { return ad; }
}
