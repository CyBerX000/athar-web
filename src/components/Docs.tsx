import type { CvData, Docs, Lang, Pkg, Template } from "@/lib/types";
import { paperOf } from "@/lib/cv";

const L = {
  ar: { summary: "الملخص المهني", exp: "الخبرات", edu: "التعليم", skills: "المهارات", certs: "الشهادات", proj: "المشاريع", now: "حتى الآن", dear: "", sign: "مع خالص التقدير،" },
  en: { summary: "Professional Summary", exp: "Experience", edu: "Education", skills: "Skills", certs: "Certifications", proj: "Projects", now: "Present", dear: "", sign: "Sincerely," },
};

const pick = (b: { ar: string; en: string } | undefined, lang: Lang) => (b ? b[lang] || b[lang === "ar" ? "en" : "ar"] || "" : "");

/** سطر التواصل: يتبع اتجاه اللغة، وكل عنصر معزول ليبقى البريد والرقم بترتيبهما الصحيح */
function Contact({ items }: { items: string[] }) {
  return (
    <div style={{ fontSize: 12, marginTop: 6, opacity: 0.85 }}>
      {items.map((x, i) => (
        <span key={i}>{i > 0 && <span style={{ opacity: 0.5 }}>{"  |  "}</span>}<bdi dir="ltr" style={{ unicodeBidi: "isolate" }}>{x}</bdi></span>
      ))}
    </div>
  );
}

type DocProps = { cv: CvData; docs: Docs | null; lang: Lang; template: Template; accent: string; hl?: string | null };

/** السيرة: عمود واحد، عناوين نصية، بدون جداول أو صور، متوافقة مع ATS */
export function CvDoc({ cv, docs, lang, template, accent, hl }: DocProps) {
  const t = L[lang];
  const dir = lang === "ar" ? "rtl" : "ltr";
  const compact = template === "compact";
  const gap = compact ? 12 : 18;
  const H = ({ children, id }: { children: React.ReactNode; id: string }) => (
    <h4 className={hl === id ? "hl" : undefined} style={{
      color: template === "classic" ? "#0A1A33" : accent, borderBottom: template === "modern" || template === "compact" ? `1.5px solid ${accent}` : `1px solid ${paperOf(accent).line}`, fontWeight: 700,
      textAlign: template === "classic" ? "center" : undefined, letterSpacing: lang === "en" ? ".06em" : undefined, textTransform: lang === "en" ? "uppercase" : undefined, fontSize: compact ? 12.5 : 13.5,
    }}>{children}</h4>
  );
  const p = cv.personal;
  const contact = [p.email, p.phone, pick(p.city, lang), p.linkedin, ...cv.links.filter((l) => l.inCv && l.name !== "LinkedIn").slice(0, 1).map((l) => l.url)].filter(Boolean);
  const summary = docs ? pick(docs.summary, lang) : "";
  return (
    <article className="paper" dir={dir} lang={lang} style={{ lineHeight: compact ? 1.6 : 1.85, background: paperOf(accent).paper }}>
      <header style={{
        textAlign: template === "classic" || template === "exec" ? "center" : undefined, marginBottom: gap,
        ...(template === "exec" ? { background: accent, color: "#F7F3E9", margin: "calc(-1 * var(--pv)) calc(-1 * var(--ph)) 22px", padding: "34px var(--ph) 24px", borderRadius: "6px 6px 0 0" } : {}),
      }}>
        <div className={hl === "personal" ? "hl" : undefined} style={{ fontSize: compact ? 21 : 25, fontWeight: 600, lineHeight: 1.3 }}>{pick(p.name, lang) || (lang === "ar" ? "[اسمك]" : "[Your name]")}</div>
        <div style={{ fontSize: 14.5, fontWeight: 500, opacity: 0.85 }}>{pick(p.title, lang)}</div>
        <Contact items={contact as string[]} />
      </header>
      {summary && (<section style={{ marginBottom: gap }}><H id="summary">{t.summary}</H><p style={{ margin: 0 }}>{summary}</p></section>)}
      {cv.experience.length > 0 && (
        <section style={{ marginBottom: gap }}><H id="exp">{t.exp}</H>
          {cv.experience.map((e, i) => (
            <div key={i} style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontWeight: 600 }}>
                <span>{pick(e.title, lang)}{pick(e.org, lang) ? ` — ${pick(e.org, lang)}` : ""}</span>
                <span style={{ fontWeight: 400, fontSize: 12, whiteSpace: "nowrap" }}>{[e.from, e.current ? t.now : e.to].filter(Boolean).join(" – ")}</span>
              </div>
              {pick(e.details, lang) && (
                <ul style={{ margin: "4px 0 0", paddingInlineStart: 18 }}>
                  {pick(e.details, lang).split(/\n+/).filter(Boolean).map((l, j) => <li key={j}>{l.replace(/^[-•]\s*/, "")}</li>)}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}
      {cv.education.length > 0 && (
        <section style={{ marginBottom: gap }}><H id="edu">{t.edu}</H>
          {cv.education.map((e, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <span><b style={{ fontWeight: 600 }}>{pick(e.degree, lang)}</b>{pick(e.school, lang) ? ` — ${pick(e.school, lang)}` : ""}</span>
              <span style={{ fontSize: 12 }}>{e.year}</span>
            </div>
          ))}
        </section>
      )}
      {cv.skills.length > 0 && (
        <section style={{ marginBottom: gap }}><H id="skills">{t.skills}</H>
          <p style={{ margin: 0 }}>{cv.skills.map((s) => pick(s, lang)).filter(Boolean).join(lang === "ar" ? "، " : ", ")}</p>
        </section>
      )}
      {cv.certificates.length > 0 && (
        <section style={{ marginBottom: gap }}><H id="certs">{t.certs}</H>
          {cv.certificates.map((c, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <span>{pick(c.name, lang)}{pick(c.issuer, lang) ? ` — ${pick(c.issuer, lang)}` : ""}</span><span style={{ fontSize: 12 }}>{c.date}</span>
            </div>
          ))}
        </section>
      )}
      {cv.projects.length > 0 && (
        <section><H id="proj">{t.proj}</H>
          {cv.projects.map((pr, i) => (
            <div key={i} style={{ marginBottom: 6 }}>
              <b style={{ fontWeight: 600 }}>{pick(pr.name, lang)}</b>{pick(pr.role, lang) ? ` (${pick(pr.role, lang)})` : ""}
              {pick(pr.desc, lang) && <div>{pick(pr.desc, lang)}</div>}
            </div>
          ))}
        </section>
      )}
    </article>
  );
}

/** رسالة التغطية */
export function LetterDoc({ cv, docs, lang, template, accent, hl, ad }: DocProps & { ad: Pkg["job_ad"] }) {
  const t = L[lang];
  const dir = lang === "ar" ? "rtl" : "ltr";
  const p = cv.personal;
  const date = new Date().toLocaleDateString(lang === "ar" ? "ar-SA-u-nu-latn" : "en-GB", { year: "numeric", month: "long", day: "numeric" });
  return (
    <article className="paper" dir={dir} lang={lang} style={{ background: paperOf(accent).paper }}>
      <header style={{ borderBottom: `1.5px solid ${template === "classic" ? "#0A1A33" : accent}`, paddingBottom: 12, marginBottom: 18 }}>
        <div style={{ fontSize: 21, fontWeight: 600 }}>{pick(p.name, lang)}</div>
        <Contact items={[p.email, p.phone, pick(p.city, lang)].filter(Boolean) as string[]} />
      </header>
      <p style={{ margin: "0 0 4px", fontSize: 12.5 }}>{date}</p>
      {ad?.org && <p style={{ margin: "0 0 14px", fontWeight: 600 }}>{ad.org}{ad.title ? (lang === "ar" ? ` — وظيفة ${ad.title}` : ` — ${ad.title}`) : ""}</p>}
      {docs ? (
        <>
          <p className={hl === "opening" ? "hl" : undefined}>{pick(docs.letter.opening, lang)}</p>
          {docs.letter.body.map((b, i) => <p key={i} className={hl === `body${i}` ? "hl" : undefined}>{pick(b, lang)}</p>)}
          <p className={hl === "closing" ? "hl" : undefined}>{pick(docs.letter.closing, lang)}</p>
        </>
      ) : <p style={{ opacity: 0.6 }}>…</p>}
      <p style={{ marginTop: 22, marginBottom: 0 }}>{t.sign}<br /><b style={{ fontWeight: 600 }}>{pick(p.name, lang)}</b></p>
    </article>
  );
}

/** صورة مصغّرة للسيرة في بطاقات الملفات */
export function CvThumb({ pkg, w = 92 }: { pkg: Pkg; w?: number }) {
  const scale = w / 720;
  return (
    <span aria-hidden="true" style={{ display: "block", width: w, height: w * 1.32, overflow: "hidden", borderRadius: 8, background: "#F7F3E9", boxShadow: "0 12px 24px -14px rgba(0,0,0,.6)", flex: "none", position: "relative" }}>
      <span style={{ display: "block", width: 720, transform: `scale(${scale})`, transformOrigin: "top right", position: "absolute", top: 0, right: 0, pointerEvents: "none" }}>
        <CvDoc cv={pkg.cv} docs={pkg.docs} lang={pkg.src_lang} template={pkg.template} accent={pkg.accent} />
      </span>
    </span>
  );
}
