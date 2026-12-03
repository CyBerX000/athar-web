/**
 * محرك احتياطي: نتائج ثابتة ومنطقية بدون ذكاء اصطناعي.
 * يُستخدم إذا لم تُضبط مفاتيح Gemini/Groq أو فشل المزودون جميعاً،
 * مع الإبقاء على نفس المدخلات والمخرجات.
 */
import type { CvData, Docs, JobAd, Lang, Template } from "../types";
import { ACCENTS, TEMPLATES, atsScore, bi, fillBi } from "../cv";

const STOP = new Set(["في", "من", "على", "إلى", "الى", "عن", "مع", "او", "أو", "و", "the", "and", "or", "for", "with", "to", "of", "in", "a", "an", "is", "are", "be", "will", "our", "you", "we", "ان", "أن", "التي", "الذي", "هذا", "هذه", "لدى", "لديه", "يكون", "خبرة", "سنوات", "years", "experience", "شركة", "أول", "اول", "قدرة", "معرفة", "إجادة", "اجادة", "مطلوب", "وظيفة", "للعمل", "الشهرية", "company", "senior", "required", "المتطلبات", "متطلبات", "المؤهلات", "مؤهلات", "المهام", "مهام", "العمل", "ضمن", "إتقان", "اتقان", "مهارات", "requirements", "skills", "responsibilities"]);

/** يستخرج الجهة والمسمى والمتطلبات والكلمات المفتاحية من نص الإعلان */
export function parseAd(text: string, org = "", title = ""): JobAd {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const lang: Lang = /[؀-ۿ]/.test(text) ? "ar" : "en";
  const reqs = lines.filter((l) => /^[-•*\d]/.test(l) || /(خبرة|إجادة|اجادة|معرفة|قدرة|درجة|شهادة|experience|knowledge|ability|degree|proficien)/i.test(l)).map((l) => l.replace(/^[-•*\d.)\s]+/, "")).slice(0, 10);
  const skip = new Set((org + " " + title + " " + (lines[0] || "") + " " + (lines[1] || "")).toLowerCase().split(/\s+/));
  const freq = new Map<string, number>();
  text.toLowerCase().replace(/[^\p{L}\p{N}\s+#.]/gu, " ").split(/\s+/).forEach((w) => {
    const k = w.replace(/^ال/, "").replace(/\.$/, "");
    if (k.length < 3 || skip.has(w) || STOP.has(w) || STOP.has(k) || /^\d+$/.test(k)) return;
    freq.set(w, (freq.get(w) || 0) + 1);
  });
  const keywords = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w]) => w);
  // تخمين بسيط للمسمى والجهة من صيغ شائعة: "مطلوب محاسب لدى شركة ..." / "X is hiring a Y"
  const gT = text.match(/(?:مطلوب|نبحث عن|توفر|حاجتها? (?:إلى|ل))\s+(?:وظيفة\s+|وظائف\s+)?([^\s.،,:\n]+(?:\s+(?!لدى|في|ل|بال)[^\s.،,:\n]+)?)/)?.[1] || text.match(/hiring (?:an? )?([A-Za-z ]{3,40}?)(?:[.,\n]| at | to )/i)?.[1] || "";
  const gO = text.match(/(?:لدى|في|تعلن)\s+((?:شركة|مؤسسة|مجموعة|بنك|مستشفى|جامعة|وزارة|هيئة)\s+[^.،,:\n]{2,40}?)(?=\s+(?:ب|في|عن)|[.،,:\n]|$)/)?.[1] || text.match(/(?:^|\n)\s*([A-Z][\w&.\- ]{2,40}?) is hiring/)?.[1] || "";
  const guessT = gT.replace(/\s+(لدى|في|ل)$/, "").trim();
  return { text, imagePath: null, org: org || gO.trim(), title: title || guessT || (lines[0] && lines[0].length < 70 ? lines[0] : ""), requirements: reqs, keywords, lang };
}

/** يكمّل النسخة الثانية من كل حقل (ترجمة مؤقتة = نسخ) */
export function bilingual(cv: CvData): CvData {
  return {
    ...cv,
    personal: { ...cv.personal, name: fillBi(cv.personal.name), title: fillBi(cv.personal.title), city: fillBi(cv.personal.city) },
    education: cv.education.map((e) => ({ ...e, degree: fillBi(e.degree), school: fillBi(e.school) })),
    experience: cv.experience.map((e) => ({ ...e, title: fillBi(e.title), org: fillBi(e.org), details: fillBi(e.details) })),
    skills: cv.skills.map(fillBi),
    certificates: cv.certificates.map((c) => ({ ...c, name: fillBi(c.name), issuer: fillBi(c.issuer) })),
    projects: cv.projects.map((p) => ({ ...p, name: fillBi(p.name), role: fillBi(p.role), desc: fillBi(p.desc) })),
  };
}

export function generate(cv: CvData, ad: JobAd | null): { docs: Docs; ats: number | null } {
  const title = { ar: cv.personal.title.ar || "مهني", en: cv.personal.title.en || "Professional" };
  const yrs = cv.experience.length;
  const top = cv.skills.slice(0, 4);
  const sk = { ar: top.map((s) => s.ar).filter(Boolean).join("، "), en: top.map((s) => s.en).filter(Boolean).join(", ") };
  const role = { ar: ad?.title || "الوظيفة", en: ad?.title || "the role" };
  const org = { ar: ad?.org || "جهتكم", en: ad?.org || "your organization" };
  const summary = bi(
    `${title.ar} ${yrs ? `بخبرة في ${yrs} ${yrs > 2 ? "جهات" : yrs === 2 ? "جهتين" : "جهة"}` : ""}${sk.ar ? `، أتقن ${sk.ar}` : ""}. أركّز على نتائج قابلة للقياس وأبحث عن فرصة أضيف فيها أثراً واضحاً${ad ? ` في ${org.ar}` : ""}.`.replace(/\s+/g, " ").replace(/\s+([.،,])/g, "$1"),
    `${title.en}${yrs ? ` with experience across ${yrs} organization${yrs > 1 ? "s" : ""}` : ""}${sk.en ? `, skilled in ${sk.en}` : ""}. Focused on measurable results and seeking to make a clear impact${ad ? ` at ${org.en}` : ""}.`
  );
  const last = cv.experience[0];
  const docs: Docs = {
    summary,
    letter: {
      opening: ad?.org ? bi(`السادة ${org.ar} المحترمين،`, `Dear ${org.en} Hiring Team,`) : bi("السادة مسؤولي التوظيف المحترمين،", "Dear Hiring Team,"),
      body: [
        bi(`${ad?.title ? `يسعدني التقدم لوظيفة ${role.ar}.` : "يسعدني التقدم للوظيفة المعلنة لديكم."} اطلعت على متطلبات الإعلان، وأرى أن خبرتي ومهاراتي تتوافق معها بشكل مباشر.`, `I am pleased to apply for ${role.en}. Having reviewed the requirements, I believe my experience and skills align directly with them.`),
        bi(last ? `في عملي الأخير بوظيفة ${last.title.ar} لدى ${last.org.ar}، اكتسبت خبرة عملية${sk.ar ? ` في ${sk.ar}` : ""}، وأسهمت في تحقيق نتائج ملموسة للفريق.` : `أمتلك أساساً متيناً${sk.ar ? ` في ${sk.ar}` : ""}، وحرصاً على التعلم السريع وتحقيق نتائج ملموسة.`,
           last ? `In my recent role as ${last.title.en} at ${last.org.en}, I gained hands-on experience${sk.en ? ` in ${sk.en}` : ""} and contributed to tangible team results.` : `I bring a solid foundation${sk.en ? ` in ${sk.en}` : ""}, a drive to learn quickly, and a focus on tangible results.`),
      ],
      closing: bi(`أتطلع إلى فرصة لقائكم ومناقشة ما يمكنني تقديمه ${ad?.org ? `لـ${org.ar}` : "لفريقكم"}. شاكراً لكم وقتكم واهتمامكم.`, `I look forward to discussing how I can contribute to ${ad?.org ? org.en : "your team"}. Thank you for your time and consideration.`),
    },
  };
  return { docs, ats: ad ? atsScore(cv, ad.keywords, docs) : null };
}

const COMPLEX = /(صورة|صوره|صورتي|عمودين|أعمدة|اعمدة|جدول|جداول|أيقونات|ايقونات|رسوم|إنفوجرافيك|انفوجرافيك|تدرج|خلفية|زخرفة|ألوان كثيرة|ملون|photo|columns|table|icons|infographic|gradient|background)/i;

export type ChatOut = { reply: string; patch: { accent?: string; template?: Template; summary?: { ar?: string; en?: string } }; target: Lang | "both" };

/** يفهم طلبات التعديل الشائعة ويطبق قواعد ATS */
export function chat(msg: string, tab: "cv" | "letter", docs: Docs | null): ChatOut {
  const m = msg.toLowerCase();
  const target: ChatOut["target"] = /(الإنجليزي|الانجليزي|english|بالإنجليزية)/i.test(m) && !/(العربي|arabic)/i.test(m) ? "en" : /(النسخة العربية|بالعربي فقط|arabic only)/i.test(m) ? "ar" : "both";
  const scope = target === "both" ? "على النسختين العربية والإنجليزية" : target === "en" ? "على النسخة الإنجليزية فقط" : "على النسخة العربية فقط";

  if (COMPLEX.test(m)) {
    return { target, patch: {}, reply: "أنصحك ما نضيف هذا للسيرة: الصور والأعمدة والجداول والزخارف تربك أنظمة ATS وقد تُسقط بياناتك. أبقيت التصميم بسيطاً ومقروءاً. إذا تبي تعرض شخصيتك بصرياً، مكانها المناسب ملفك وبورتفوليو أثر القادم." };
  }
  const acc = ACCENTS.find((a) => a.words.some((w) => m.includes(w)));
  if (acc) {
    const exact = acc.words.slice(0, 1).some((w) => m.includes(w));
    return { target: "both", patch: { accent: acc.c }, reply: `${exact ? "" : "أقرب لون آمن لأنظمة ATS هو "}غيّرت لون العناوين إلى ${acc.name} ${scope}. اللون يظهر في العناوين والخطوط فقط، والنص يبقى داكناً ليُقرأ بوضوح.` };
  }
  const tpl = TEMPLATES.find((t) => m.includes(t.name));
  if (tpl) return { target: "both", patch: { template: tpl.id }, reply: `طبقت قالب «${tpl.name}». كل القوالب عمود واحد وعناوين نصية، فتبقى متوافقة مع ATS.` };

  if (/(أقصر|اقصر|اختصر|قصّر|قصر|shorter|shorten)/i.test(m) && docs && tab === "cv") {
    const cut = (s: string) => (s.split(/[.!؟]\s*/)[0] || s) + ".";
    return { target, patch: { summary: { ...(target !== "en" ? { ar: cut(docs.summary.ar) } : {}), ...(target !== "ar" ? { en: cut(docs.summary.en) } : {}) } }, reply: `اختصرت الملخص إلى جملة واحدة مركّزة ${scope}.` };
  }
  return { target, patch: {}, reply: `استلمت طلبك: «${msg}». التعديل الذكي الكامل بالمحادثة يُفعَّل في المرحلة الثانية، وحالياً أقدر أغيّر اللون والقالب وأختصر الملخص.` };
}
