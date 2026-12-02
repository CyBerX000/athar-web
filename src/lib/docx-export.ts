"use client";
/**
 * ملف Word حقيقي (.docx) بنفس محتوى السيرة والرسالة: عمود واحد، عناوين نصية، بدون جداول، متوافق مع ATS.
 * يدعم الاتجاه من اليمين لليسار، ولون اللمسة، ودرجة الورقة.
 */
import { AlignmentType, BorderStyle, Document, Packer, Paragraph, TextRun } from "docx";
import type { Bi, CvData, Docs, JobAd, Lang, Template } from "./types";
import { paperOf } from "./cv";

const L = {
  ar: { summary: "الملخص المهني", exp: "الخبرات", edu: "التعليم", skills: "المهارات", certs: "الشهادات", proj: "المشاريع", now: "حتى الآن", sign: "مع خالص التقدير،" },
  en: { summary: "PROFESSIONAL SUMMARY", exp: "EXPERIENCE", edu: "EDUCATION", skills: "SKILLS", certs: "CERTIFICATIONS", proj: "PROJECTS", now: "Present", sign: "Sincerely," },
};
const pick = (b: Bi | undefined, l: Lang) => (b ? b[l] || b[l === "ar" ? "en" : "ar"] || "" : "");
const hex = (c: string) => c.replace("#", "").toUpperCase();
const FONT = { ascii: "Arial", hAnsi: "Arial", cs: "Arial", eastAsia: "Arial" };

type Ctx = { lang: Lang; accent: string; template: Template };

function run(text: string, c: Ctx, o: { bold?: boolean; size?: number; color?: string } = {}) {
  return new TextRun({ text, bold: o.bold, boldComplexScript: o.bold, size: o.size ?? 21, sizeComplexScript: o.size ?? 21, color: o.color ?? "0A1A33", font: FONT, rightToLeft: c.lang === "ar" });
}
function para(children: TextRun[], c: Ctx, o: { center?: boolean; after?: number; before?: number; border?: string; indent?: boolean } = {}) {
  return new Paragraph({
    children,
    bidirectional: c.lang === "ar",
    alignment: o.center ? AlignmentType.CENTER : AlignmentType.START, // START = بداية السطر حسب الاتجاه (يمين للعربي، يسار للإنجليزي)
    spacing: { after: o.after ?? 60, before: o.before ?? 0, line: 300 },
    border: o.border ? { bottom: { style: BorderStyle.SINGLE, size: 8, color: o.border, space: 2 } } : undefined,
    indent: o.indent ? (c.lang === "ar" ? { right: 280 } : { left: 280 }) : undefined,
  });
}
function heading(text: string, c: Ctx) {
  const color = c.template === "classic" ? "0A1A33" : hex(c.accent);
  const line = c.template === "modern" || c.template === "compact" ? hex(c.accent) : hex(paperOf(c.accent).line);
  return para([run(text, c, { bold: true, size: 23, color })], c, { before: 220, after: 100, border: line, center: c.template === "classic" });
}
const bullets = (text: string, c: Ctx) =>
  text.split(/\n+/).map((l) => l.replace(/^[-•]\s*/, "").trim()).filter(Boolean).map((l) => para([run(`•  ${l}`, c)], c, { indent: true, after: 30 }));

function header(cv: CvData, c: Ctx, withLinks: boolean) {
  const p = cv.personal, l = c.lang;
  const contact = [p.email, p.phone, pick(p.city, l), ...(withLinks ? [p.linkedin, ...cv.links.filter((x) => x.inCv && x.name !== "LinkedIn").slice(0, 1).map((x) => x.url)] : [])].filter(Boolean);
  const center = c.template === "classic" || c.template === "exec";
  return [
    para([run(pick(p.name, l) || (l === "ar" ? "[اسمك]" : "[Your name]"), c, { bold: true, size: 40, color: c.template === "exec" ? hex(c.accent) : "0A1A33" })], c, { center, after: 40 }),
    ...(pick(p.title, l) ? [para([run(pick(p.title, l), c, { size: 24, color: "333F55" })], c, { center, after: 40 })] : []),
    para([run(contact.join("  |  "), c, { size: 18, color: "4A566B" })], c, { center, after: 160 }),
  ];
}

export function cvDocx(cv: CvData, docs: Docs | null, lang: Lang, template: Template, accent: string): Document {
  const c: Ctx = { lang, accent, template }, t = L[lang];
  const kids: Paragraph[] = [...header(cv, c, true)];
  const summary = docs ? pick(docs.summary, lang) : "";
  if (summary) kids.push(heading(t.summary, c), para([run(summary, c)], c, { after: 80 }));
  if (cv.experience.length) {
    kids.push(heading(t.exp, c));
    for (const e of cv.experience) {
      const dates = [e.from, e.current ? t.now : e.to].filter(Boolean).join(" – ");
      kids.push(para([run(`${pick(e.title, lang)}${pick(e.org, lang) ? ` — ${pick(e.org, lang)}` : ""}`, c, { bold: true }), ...(dates ? [run(`   |   ${dates}`, c, { size: 19, color: "4A566B" })] : [])], c, { before: 80, after: 40 }));
      kids.push(...bullets(pick(e.details, lang), c));
    }
  }
  if (cv.education.length) {
    kids.push(heading(t.edu, c));
    for (const e of cv.education) kids.push(para([run(pick(e.degree, lang), c, { bold: true }), run(`${pick(e.school, lang) ? ` — ${pick(e.school, lang)}` : ""}${e.year ? `   |   ${e.year}` : ""}`, c)], c));
  }
  if (cv.skills.length) kids.push(heading(t.skills, c), para([run(cv.skills.map((s) => pick(s, lang)).filter(Boolean).join(lang === "ar" ? "، " : ", "), c)], c));
  if (cv.certificates.length) {
    kids.push(heading(t.certs, c));
    for (const x of cv.certificates) kids.push(para([run(`${pick(x.name, lang)}${pick(x.issuer, lang) ? ` — ${pick(x.issuer, lang)}` : ""}${x.date ? `   |   ${x.date}` : ""}`, c)], c));
  }
  if (cv.projects.length) {
    kids.push(heading(t.proj, c));
    for (const x of cv.projects) {
      kids.push(para([run(pick(x.name, lang), c, { bold: true }), run(pick(x.role, lang) ? ` (${pick(x.role, lang)})` : "", c)], c, { after: 20 }));
      if (pick(x.desc, lang)) kids.push(para([run(pick(x.desc, lang), c)], c));
    }
  }
  return doc(kids, c);
}

export function letterDocx(cv: CvData, docs: Docs | null, lang: Lang, template: Template, accent: string, ad: JobAd | null): Document {
  const c: Ctx = { lang, accent, template }, t = L[lang];
  const date = new Date().toLocaleDateString(lang === "ar" ? "ar-SA-u-nu-latn" : "en-GB", { year: "numeric", month: "long", day: "numeric" });
  const kids: Paragraph[] = [...header(cv, { ...c, template: template === "exec" ? "modern" : template }, false), para([run(date, c, { size: 19, color: "4A566B" })], c, { after: 80 })];
  if (ad?.org) kids.push(para([run(`${ad.org}${ad.title ? (lang === "ar" ? ` — وظيفة ${ad.title}` : ` — ${ad.title}`) : ""}`, c, { bold: true })], c, { after: 200 }));
  if (docs) {
    kids.push(para([run(pick(docs.letter.opening, lang), c)], c, { after: 160 }));
    for (const b of docs.letter.body) kids.push(para([run(pick(b, lang), c)], c, { after: 160 }));
    kids.push(para([run(pick(docs.letter.closing, lang), c)], c, { after: 240 }));
  }
  kids.push(para([run(t.sign, c)], c, { after: 20 }), para([run(pick(cv.personal.name, lang), c, { bold: true })], c));
  return doc(kids, c);
}

function doc(children: Paragraph[], c: Ctx) {
  return new Document({
    creator: "ATHAR | أثر",
    background: { color: hex(paperOf(c.accent).paper) },
    styles: { default: { document: { run: { font: FONT, size: 21 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } },
      children,
    }],
  });
}

export const docxBlob = (d: Document) => Packer.toBlob(d);
