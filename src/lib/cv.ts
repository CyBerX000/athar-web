import type { Bi, CvData, Docs, Lang, Review, SectionId, CvData as C } from "./types";

export const bi = (ar = "", en = ""): Bi => ({ ar, en });

export const emptyCv = (): CvData => ({
  personal: { name: bi(), title: bi(), email: "", phone: "", city: bi(), linkedin: "" },
  links: [],
  education: [],
  experience: [],
  skills: [],
  certificates: [],
  projects: [],
});

export const emptyReview = (): Review => ({ ok: {}, skipped: {}, trOk: false, flags: {} });

export const newEducation = () => ({ degree: bi(), school: bi(), year: "" });
export const newExperience = () => ({ title: bi(), org: bi(), from: "", to: "", current: false, details: bi() });
export const newCertificate = () => ({ name: bi(), issuer: bi(), date: "", url: "" });
export const newProject = () => ({ name: bi(), role: bi(), url: "", desc: bi(), file: "" });

/** يرجع العدد في كل قسم، ليستخدم في الملخصات */
export function counts(cv: C): Record<SectionId, number> {
  return {
    personal: cv.personal.name.ar || cv.personal.name.en ? 1 : 0,
    edu: cv.education.length,
    exp: cv.experience.length,
    skills: cv.skills.length,
    certs: cv.certificates.length,
    proj: cv.projects.length,
  };
}

/** يملأ النسخة الناقصة من الأخرى إلى أن يترجمها الذكاء الاصطناعي */
export function fillBi(b: Bi): Bi {
  return { ar: b.ar || b.en, en: b.en || b.ar };
}

/** نص السيرة كاملاً، لحساب التوافق مع كلمات الإعلان */
export function cvText(cv: CvData, docs?: Docs | null): string {
  const parts: string[] = [cv.personal.title.ar, cv.personal.title.en];
  if (docs) parts.push(docs.summary.ar, docs.summary.en);
  cv.experience.forEach((e) => parts.push(e.title.ar, e.title.en, e.details.ar, e.details.en));
  cv.skills.forEach((s) => parts.push(s.ar, s.en));
  cv.certificates.forEach((c) => parts.push(c.name.ar, c.name.en));
  cv.projects.forEach((p) => parts.push(p.name.ar, p.name.en, p.desc.ar, p.desc.en));
  cv.education.forEach((e) => parts.push(e.degree.ar, e.degree.en));
  return norm(parts.join(" "));
}

/** توحيد الكتابة للمطابقة: الهمزات والتاء المربوطة والألف المقصورة والتشكيل وأل التعريف */
export function norm(t: string): string {
  return ` ${t.toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}+#.]+/gu, " ")
    .replace(/(^|\s)(و?ب?ال|و?لل|و?ك?ال)(?=\p{L}{2})/gu, "$1")
    .replace(/\s+/g, " ")} `;
}

/** الكلمات المفتاحية الموجودة والناقصة في السيرة (مع الملخص) */
export function matchKeywords(cv: CvData, keywords: string[], docs?: Docs | null): { hit: string[]; miss: string[] } {
  const t = cvText(cv, docs);
  const hit: string[] = [], miss: string[] = [];
  for (const k of keywords) {
    const n = norm(k).trim();
    (n && t.includes(` ${n}`) ? hit : miss).push(k);
  }
  return { hit, miss };
}

/** 40 للتنسيق المتوافق مع ATS، و60 حسب نسبة الكلمات المفتاحية الموجودة */
export function atsScore(cv: CvData, keywords: string[], docs?: Docs | null): number | null {
  if (!keywords.length) return null;
  const { hit } = matchKeywords(cv, keywords, docs);
  return Math.round(40 + (hit.length / keywords.length) * 60);
}

export const ACCENTS = [
  { name: "كحلي", c: "#143266", paper: "#F4F6FA", line: "#D5DCE8", words: ["كحلي", "أزرق", "ازرق", "navy", "blue"] },
  { name: "ذهبي", c: "#C9A24B", paper: "#FAF6EC", line: "#E6DAC0", words: ["ذهبي", "أصفر", "اصفر", "gold"] },
  { name: "أخضر داكن", c: "#2F5D50", paper: "#F3F7F4", line: "#D2E0D8", words: ["أخضر", "اخضر", "green"] },
  { name: "عنابي", c: "#7A2E3A", paper: "#FAF4F3", line: "#E8D4D4", words: ["أحمر", "احمر", "عنابي", "وردي", "red"] },
  { name: "رمادي", c: "#4A5568", paper: "#F6F6F7", line: "#DCDDE1", words: ["رمادي", "أسود", "اسود", "gray", "grey", "black"] },
];

export const TEMPLATES = [
  { id: "modern", name: "عصري" },
  { id: "classic", name: "كلاسيكي" },
  { id: "compact", name: "مختصر" },
  { id: "exec", name: "تنفيذي" },
] as const;

/** لون الورقة وخطوطها المطابقان للون اللمسة */
export function paperOf(accent: string) {
  const a = ACCENTS.find((x) => x.c.toLowerCase() === (accent || "").toLowerCase()) || ACCENTS[1];
  return { paper: a.paper, line: a.line };
}

/** يقسم إدخال المهارات بالفاصلة العربية أو الإنجليزية أو سطر جديد؛ كل مهارة 5 كلمات بحد أقصى */
export const SKILL_MAX_WORDS = 5;
export function parseSkills(input: string): { skills: string[]; tooLong: string | null } {
  const skills = input.split(/[,،;؛\n]+/).map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean);
  const tooLong = skills.find((x) => x.split(" ").length > SKILL_MAX_WORDS) || null;
  return { skills, tooLong };
}


/** سطر «الجهة — المسمى» في رسالة التغطية، باللغة الصحيحة */
export function adLine(ad: { org: string; title: string; names?: { org: Bi; title: Bi } } | null | undefined, lang: Lang): string {
  if (!ad) return "";
  const hasAr = (x: string) => /[\u0600-\u06FF]/.test(x);
  const pick = (b: Bi | undefined, raw: string) => {
    const v = (b && b[lang]) || raw || "";
    // ما نعرض نص عربي في النسخة الإنجليزية (أو العكس) لو الترجمة ما وصلت بعد
    if (lang === "en" && hasAr(v)) return "";
    return v.replace(/_/g, " ").trim();
  };
  const org = pick(ad.names?.org, ad.org), title = pick(ad.names?.title, ad.title);
  if (!org) return "";
  return title ? (lang === "ar" ? `${org} — وظيفة ${title}` : `${org} — ${title}`) : org;
}
