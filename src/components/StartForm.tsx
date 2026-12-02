"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FlowTop, Icon } from "./ui";
import SkillInput from "./SkillInput";
import { createPkg, getProfile, saveProfileCv, upload } from "@/lib/db";
import { MAX_CV_BYTES, prepImage, toBase64 } from "@/lib/upload-prep";
import { bi, emptyCv, newCertificate, newEducation, newExperience, newProject } from "@/lib/cv";
import type { CvData, Entry, Lang, Link as LinkT } from "@/lib/types";

const STEPS = ["المعلومات الشخصية", "التعليم", "الخبرات", "المهارات", "الشهادات", "المشاريع"];
const ADD = ["", "أضف مؤهلاً آخر", "أضف خبرة أخرى", "", "أضف شهادة أخرى", "أضف مشروعاً آخر"];

/** يكتب المستخدم بلغة واحدة؛ نحفظ في خانة ar مؤقتاً ثم ننقلها للغة المكتشفة */
function relang(cv: CvData, lang: Lang): CvData {
  if (lang === "ar") return cv;
  const s = (b: { ar: string; en: string }) => ({ ar: "", en: b.en || b.ar });
  return {
    ...cv,
    personal: { ...cv.personal, name: s(cv.personal.name), title: s(cv.personal.title), city: s(cv.personal.city) },
    education: cv.education.map((e) => ({ ...e, degree: s(e.degree), school: s(e.school) })),
    experience: cv.experience.map((e) => ({ ...e, title: s(e.title), org: s(e.org), details: s(e.details) })),
    skills: cv.skills.map(s),
    certificates: cv.certificates.map((c) => ({ ...c, name: s(c.name), issuer: s(c.issuer) })),
    projects: cv.projects.map((p) => ({ ...p, name: s(p.name), role: s(p.role), desc: s(p.desc) })),
  };
}
/** يحوّل بيانات محفوظة ثنائية اللغة إلى نسخة التحرير (خانة ar) */
function toDraft(cv: CvData, lang: Lang): CvData {
  if (lang === "ar") return cv;
  const s = (b: { ar: string; en: string }) => ({ ar: b.en || b.ar, en: "" });
  return {
    ...cv,
    personal: { ...cv.personal, name: s(cv.personal.name), title: s(cv.personal.title), city: s(cv.personal.city) },
    education: cv.education.map((e) => ({ ...e, degree: s(e.degree), school: s(e.school) })),
    experience: cv.experience.map((e) => ({ ...e, title: s(e.title), org: s(e.org), details: s(e.details) })),
    skills: cv.skills.map(s),
    certificates: cv.certificates.map((c) => ({ ...c, name: s(c.name), issuer: s(c.issuer) })),
    projects: cv.projects.map((p) => ({ ...p, name: s(p.name), role: s(p.role), desc: s(p.desc) })),
  };
}

export default function StartForm({ entry }: { entry: Entry }) {
  const router = useRouter();
  const ad = entry === "ad";
  const [method, setMethod] = useState<"upload" | "manual">("manual");
  const [file, setFile] = useState<File | null>(null);
  const [adOpen, setAdOpen] = useState(ad);
  const [adSrc, setAdSrc] = useState<"text" | "image">("text");
  const [adText, setAdText] = useState("");
  const [adImg, setAdImg] = useState<File | null>(null);
  const [org, setOrg] = useState("");
  const [title, setTitle] = useState("");
  const [cv, setCv] = useState<CvData>(() => ({ ...emptyCv(), education: [newEducation()], experience: [newExperience()], certificates: [newCertificate()], projects: [newProject()] }));
  const [step, setStep] = useState(0);
  const [linkForm, setLinkForm] = useState<{ name: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [err, setErr] = useState("");
  const [prefilled, setPrefilled] = useState(false);
  const adRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getProfile().then((p) => {
      if (p?.cv?.personal && (p.cv.personal.name.ar || p.cv.personal.name.en)) {
        const lang: Lang = p.cv.personal.name.ar ? "ar" : "en";
        const d = toDraft(p.cv, lang);
        setCv({ ...d, education: d.education.length ? d.education : [newEducation()], experience: d.experience.length ? d.experience : [newExperience()], certificates: d.certificates.length ? d.certificates : [newCertificate()], projects: d.projects.length ? d.projects : [newProject()] });
        setPrefilled(true);
      } else if (p?.full_name) {
        setCv((c) => ({ ...c, personal: { ...c.personal, name: bi(p.full_name || "") } }));
      }
    }).catch(() => {});
  }, []);

  const P = cv.personal;
  const setP = (k: keyof CvData["personal"], v: string) =>
    setCv((c) => ({ ...c, personal: { ...c.personal, [k]: typeof c.personal[k] === "string" ? v : bi(v) } }));
  function setItem<K extends "education" | "experience" | "certificates" | "projects">(k: K, i: number, f: string, v: string | boolean) {
    setCv((c) => {
      const arr = [...c[k]] as Record<string, unknown>[];
      const cur = arr[i] as Record<string, unknown>;
      arr[i] = { ...cur, [f]: typeof cur[f] === "object" ? bi(String(v)) : v };
      return { ...c, [k]: arr };
    });
  }
  const addItem = () => setCv((c) => step === 1 ? { ...c, education: [...c.education, newEducation()] } : step === 2 ? { ...c, experience: [...c.experience, newExperience()] } : step === 4 ? { ...c, certificates: [...c.certificates, newCertificate()] } : { ...c, projects: [...c.projects, newProject()] });
  const rmItem = (k: "education" | "experience" | "certificates" | "projects", i: number) => setCv((c) => ({ ...c, [k]: c[k].filter((_, j) => j !== i) }));

  const links: LinkT[] = cv.links;
  const setLinks = (l: LinkT[]) => setCv((c) => ({ ...c, links: l }));
  const toggleInCv = (i: number) => setLinks(links.map((l, j) => ({ ...l, inCv: j === i ? !l.inCv : false })));

  const adOk = !ad || adText.trim().length > 20 || !!adImg;
  const cvOk = method === "upload" ? !!file : !!P.name.ar.trim();

  async function submit() {
    setErr("");
    if (!adOk) { setErr("أضف نص الإعلان أو صورته أولاً."); adRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (!cvOk) { setErr(method === "upload" ? "ارفع ملف سيرتك أو اختر «عبّئها خطوة بخطوة»." : "اكتب اسمك على الأقل في المعلومات الشخصية."); setStep(0); return; }
    if (method === "upload" && file && file.size > MAX_CV_BYTES) { setErr("حجم الملف أكبر من 3MB. صغّره أو احفظه PDF من جديد."); return; }
    setBusy(true);
    try {
      const clean: CvData = {
        ...cv,
        education: cv.education.filter((e) => e.degree.ar || e.school.ar),
        experience: cv.experience.filter((e) => e.title.ar || e.org.ar),
        certificates: cv.certificates.filter((c) => c.name.ar),
        projects: cv.projects.filter((p) => p.name.ar),
        skills: cv.skills.filter((s) => s.ar),
      };
      const typed: Lang = /[\u0600-\u06FF]/.test(JSON.stringify(clean)) ? "ar" : "en";
      const useFile = method === "upload" && file;
      setStage(useFile ? "نقرأ سيرتك…" : adImg ? "نقرأ صورة الإعلان…" : "نرتّب بياناتك…");
      const [sourcePath, imagePath, filePart, imgPart] = await Promise.all([
        useFile ? upload(file, "cv") : Promise.resolve(null),
        adImg ? upload(adImg, "ad") : Promise.resolve(null),
        useFile ? toBase64(file).then((data) => ({ name: file.name, mime: file.type || "application/octet-stream", data })) : Promise.resolve(undefined),
        adImg ? prepImage(adImg) : Promise.resolve(undefined),
      ]);
      const slow = setTimeout(() => setStage("نكتب النسختين العربية والإنجليزية…"), 9000);
      const res = await fetch("/api/extract", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cv: useFile ? emptyCvLinks(clean) : relang(clean, typed), adText: adText.trim(), org, title, file: filePart, adImage: imgPart }) }).finally(() => clearTimeout(slow));
      const out = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(out.message || (res.status === 401 ? "انتهت جلستك. سجّل الدخول من جديد." : "تعذّر تحليل بياناتك. أعد المحاولة.")); setBusy(false); setStage(""); return; }
      const lang: Lang = out.srcLang || typed;
      const jobAd = out.ad ? { ...out.ad, imagePath } : imagePath ? { text: "", imagePath, org, title, requirements: [], keywords: [], lang } : null;
      const flags: Record<string, string> = { ...(out.flags || {}) };
      if (out.unread) flags._unread = "1";
      setStage("نجهّز المراجعة…");
      const pkg = await createPkg(entry, out.cv, jobAd, sourcePath, lang, flags);
      await saveProfileCv(out.cv).catch(() => {});
      router.push(`/review/${pkg.id}`);
    } catch (e) {
      setErr("ما قدرنا نحفظ بياناتك. تأكد من اتصالك وأعد المحاولة.");
      console.error(e);
      setBusy(false); setStage("");
    }
  }

  const field = (label: string, value: string, on: (v: string) => void, o: { ph?: string; type?: string; ltr?: boolean; area?: boolean; wd?: boolean } = {}) => (
    <label className={`lb${o.wd || o.area ? " wd" : ""}`}>{label}
      {o.area
        ? <textarea className="fd" rows={4} value={value} placeholder={o.ph} onChange={(e) => on(e.target.value)} style={{ resize: "vertical", minHeight: 110, paddingTop: 12, lineHeight: 1.7 }} />
        : <input className={`fd${o.ltr ? " ltr" : ""}`} type={o.type || "text"} value={value} placeholder={o.ph} onChange={(e) => on(e.target.value)} />}
    </label>
  );

  const adCard = (
    <div ref={adRef} className={`${ad ? "vel" : "vc"} cd`} style={{ padding: 28, display: "flex", flexDirection: "column", gap: 16, order: ad ? 1 : 3 }}>
      <div className="adhead">
        <span className="icn" style={ad ? { background: "rgba(255,255,255,.12)" } : undefined}><Icon name="mail" /></span>
        <div className="adtitle">
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>{ad ? "إعلان الوظيفة" : "عندك إعلان وظيفة؟"}</h2>
          <p className="mut" style={{ margin: "4px 0 0", fontSize: 14.5 }}>{ad ? "هو أساس تخصيص السيرة والرسالة" : "أضفه إن أردت سيرة ورسالة لوظيفة محددة"}</p>
        </div>
        <div className="adact">
          <span className="chip" style={{ background: ad ? "rgba(79,179,246,.18)" : undefined, color: ad ? "#8FD0FA" : undefined }}>{ad ? "مطلوب" : "اختياري"}</span>
          {!ad && <button type="button" className="bt b3 sg" aria-expanded={adOpen} onClick={() => setAdOpen((o) => !o)}>{adOpen ? "إخفاء" : "أضف الإعلان"}</button>}
        </div>
      </div>
      {adOpen && (
        <>
          <div className="seg" role="tablist" aria-label="مصدر الإعلان">
            <button type="button" role="tab" aria-selected={adSrc === "text"} onClick={() => setAdSrc("text")}>ألصق النص</button>
            <button type="button" role="tab" aria-selected={adSrc === "image"} onClick={() => setAdSrc("image")}>ارفع صورة</button>
          </div>
          {adSrc === "text" ? (
            <label className="lb">نص الإعلان
              <textarea className="fd" rows={7} value={adText} onChange={(e) => setAdText(e.target.value)} placeholder="ألصق إعلان الوظيفة كاملاً: المسمى، الجهة، المهام، المتطلبات…" style={{ resize: "vertical", minHeight: 170, paddingTop: 12, lineHeight: 1.75 }} />
            </label>
          ) : (
            <label className="dz" style={{ padding: 28, display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center", cursor: "pointer" }}>
              <Icon name="img" size={30} />
              <b style={{ fontWeight: 600 }}>{adImg ? adImg.name : "ارفع صورة الإعلان أو لقطة شاشة"}</b>
              <small className="mut">PNG أو JPG، ويقرأ الذكاء الاصطناعي النص منها</small>
              <span className="bt b3 sg">{adImg ? "استبدال" : "اختر صورة"}</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr" onChange={(e) => setAdImg(e.target.files?.[0] || null)} />
            </label>
          )}
          <div className="g2">
            <label className="lb">اسم الجهة <small>اختياري</small><input className="fd" value={org} onChange={(e) => setOrg(e.target.value)} /></label>
            <label className="lb">المسمى أو التخصص <small>اختياري</small><input className="fd" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          </div>
          <small className="mut" style={{ fontSize: 13.5, lineHeight: 1.7 }}>إذا تركتهما فارغين نستخرجهما من الإعلان. وإذا ذكر الإعلان أكثر من تخصص، نكتب سيرة ورسالة تناسبها كلها.</small>
        </>
      )}
    </div>
  );

  return (
    <>
      <FlowTop at={1} title={ad ? "عندي إعلان" : "ابدأ سيرتي"} back="/" />
      <main className="wrap stack" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 340px", gap: 28, padding: "40px 32px 120px", alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ order: 0 }}>
            <h1 style={{ margin: 0, fontSize: "clamp(26px,3.4vw,34px)", fontWeight: 600 }}>{ad ? "جهّز سيرتك ورسالتك لهذه الوظيفة" : "لنبدأ سيرتك"}</h1>
            <p className="mut" style={{ margin: "8px 0 0", fontSize: 16.5 }}>{ad ? "أضف إعلان الوظيفة وسيرتك، ونفصّل لك الاثنين على مقاسها." : "ارفع سيرتك الحالية أو ابنها خطوة بخطوة. إعلان الوظيفة اختياري."}</p>
            {prefilled && <span className="chip ok" style={{ display: "inline-block", marginTop: 12 }}>عبّأنا النموذج من بياناتك المحفوظة</span>}
          </div>

          {adCard}

          <div className="vc cd" style={{ padding: 28, display: "flex", flexDirection: "column", gap: 18, order: 2 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
              <span className="icn"><Icon name="doc" /></span>
              <div><h2 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>سيرتك</h2><p className="mut" style={{ margin: "4px 0 0", fontSize: 14.5 }}>ارفع ملفك أو ابنِ سيرتك من البداية</p></div>
            </div>
            <div className="seg" role="tablist" aria-label="طريقة إدخال السيرة">
              <button type="button" role="tab" aria-selected={method === "upload"} onClick={() => setMethod("upload")}>ارفع ملفاً</button>
              <button type="button" role="tab" aria-selected={method === "manual"} onClick={() => setMethod("manual")}>عبّئها خطوة بخطوة</button>
            </div>

            {method === "upload" && (!file ? (
              <label className="dz" style={{ padding: 36, display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center", cursor: "pointer" }}
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) setFile(f); }}>
                <Icon name="up" size={32} />
                <b style={{ fontWeight: 600, fontSize: 17 }}>اسحب سيرتك هنا</b>
                <small className="mut" style={{ maxWidth: 380, lineHeight: 1.7 }}>PDF أو DOCX حتى 3MB، بالعربية أو الإنجليزية. يقرأ الذكاء الاصطناعي بياناتك ويجهّز سيرتك بالنسختين</small>
                <span className="bt b1 sg">اختر ملفاً</span>
                <input type="file" className="sr" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              </label>
            ) : (
              <div className="dz" style={{ padding: 18, display: "flex", alignItems: "center", gap: 14, borderStyle: "solid" }}>
                <span className="icn" style={{ fontSize: 12, fontWeight: 600 }}>{(file.name.split(".").pop() || "").toUpperCase()}</span>
                <div style={{ flex: 1, minWidth: 0 }}><b className="ltr" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", fontWeight: 600 }}>{file.name}</b><small style={{ color: "#4FB3F6" }}>رُفعت، وجاهزة للتحليل</small></div>
                <button type="button" className="bt b3 sg" onClick={() => setFile(null)}>استبدال</button>
              </div>
            ))}
            {method === "upload" && file && (
              <p className="mut" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.7 }}>
                <Icon name="info" size={16} /> يقرأ الذكاء الاصطناعي ملفك ويرتب بياناتك بالعربية والإنجليزية، ثم تراجعها قبل المتابعة.
              </p>
            )}

            {method === "manual" && (
              <>
                <ol aria-label="أقسام السيرة" style={{ display: "flex", gap: 8, overflowX: "auto", listStyle: "none", margin: 0, padding: "2px 0 4px" }}>
                  {STEPS.map((s, i) => {
                    const cur = i === step, done = i < step;
                    return (
                      <li key={s}><button type="button" aria-current={cur ? "step" : undefined} onClick={() => setStep(i)} className="bt sg" style={{ whiteSpace: "nowrap", gap: 8, background: cur ? "var(--on)" : "transparent", color: cur ? "var(--onf)" : "var(--mut)", border: `1.5px solid ${cur ? "transparent" : "var(--inb)"}` }}>
                        <span style={{ width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, background: cur ? "rgba(127,127,127,.18)" : done ? "rgba(79,179,246,.18)" : "var(--seg)", color: done && !cur ? "#4FB3F6" : "inherit" }}>{done ? "✓" : i + 1}</span>{s}
                      </button></li>
                    );
                  })}
                </ol>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{STEPS[step]}</h3>
                  <span className="mut" style={{ fontSize: 13.5 }}>{step + 1} من {STEPS.length}</span>
                </div>

                {step === 0 && (
                  <div className="g2">
                    {field("الاسم الكامل", P.name.ar, (v) => setP("name", v), { ph: "كما تريده في سيرتك" })}
                    {field("المسمى المهني", P.title.ar, (v) => setP("title", v), { ph: "مثل: محاسب، مصمم، مهندس" })}
                    {field("البريد الإلكتروني", P.email, (v) => setP("email", v), { ph: "name@example.com", type: "email", ltr: true })}
                    {field("رقم الجوال", P.phone, (v) => setP("phone", v), { ph: "05XXXXXXXX", type: "tel", ltr: true })}
                    {field("المدينة", P.city.ar, (v) => setP("city", v), { ph: "مدينتك الحالية" })}
                    {field("رابط LinkedIn (اختياري)", P.linkedin, (v) => setP("linkedin", v), { ph: "https://linkedin.com/in/", type: "url", ltr: true })}

                    <div className="wd" style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                        <div><b style={{ fontWeight: 600 }}>روابطك الأخرى</b><div className="mut" style={{ fontSize: 13.5 }}>موقعك، أعمالك، GitHub، Behance… أضف ما تشاء</div></div>
                        {!linkForm && <button type="button" className="bt b3 sg" style={{ whiteSpace: "nowrap", flex: "none" }} onClick={() => setLinkForm({ name: "", url: "" })}><Icon name="plus" size={18} />أضف رابطاً</button>}
                      </div>
                      {linkForm && (
                        <div className="g2" style={{ padding: 16, borderRadius: 18, background: "var(--seg)" }}>
                          {field("اسم الرابط", linkForm.name, (v) => setLinkForm({ ...linkForm, name: v }), { ph: "مثل: أعمالي" })}
                          {field("الرابط", linkForm.url, (v) => setLinkForm({ ...linkForm, url: v }), { ph: "https://", type: "url", ltr: true })}
                          <div className="wd" style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                            <button type="button" className="bt b3 sg" onClick={() => setLinkForm(null)}>إلغاء</button>
                            <button type="button" className="bt b1 sg" disabled={!linkForm.name.trim() || !linkForm.url.trim()} onClick={() => { setLinks([...links, { name: linkForm.name.trim(), url: linkForm.url.trim(), inCv: false }]); setLinkForm(null); }}>اعتماد الرابط</button>
                          </div>
                        </div>
                      )}
                      {links.map((l, i) => (
                        <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 14, background: "var(--in)", boxShadow: "var(--insh)" }}>
                          <Icon name="ext" size={18} />
                          <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontWeight: 600 }}>{l.name}</b><div className="mut ltr" style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.url}</div></div>
                          <button type="button" className="bt sg" aria-pressed={l.inCv} onClick={() => toggleInCv(i)} style={{ background: l.inCv ? "var(--on)" : "var(--seg)", color: l.inCv ? "var(--onf)" : "var(--mut)" }}>{l.inCv ? "✓ في السيرة" : "في السيرة"}</button>
                          <button type="button" className="bt ib" aria-label={`حذف ${l.name}`} onClick={() => setLinks(links.filter((_, j) => j !== i))}><Icon name="trash" size={18} /></button>
                        </div>
                      ))}
                      <small className="mut" style={{ fontSize: 13, lineHeight: 1.7 }}>تظهر في مستند السيرة رابطان بحد أقصى: LinkedIn، ورابط واحد تختاره بزر «في السيرة». وتبقى كل روابطك أزراراً في ملفك على أثر.</small>
                    </div>
                  </div>
                )}

                {step === 1 && cv.education.map((e, i) => (
                  <ItemBox key={i} n={i} total={cv.education.length} onRemove={() => rmItem("education", i)}>
                    {field("الدرجة العلمية والتخصص", e.degree.ar, (v) => setItem("education", i, "degree", v), { ph: "مثل: بكالوريوس محاسبة" })}
                    {field("الجامعة أو المعهد", e.school.ar, (v) => setItem("education", i, "school", v), { ph: "اسم الجهة التعليمية" })}
                    {field("سنة التخرج", e.year, (v) => setItem("education", i, "year", v), { ph: "مثل: 2025", ltr: true })}
                  </ItemBox>
                ))}

                {step === 2 && cv.experience.map((e, i) => (
                  <ItemBox key={i} n={i} total={cv.experience.length} onRemove={() => rmItem("experience", i)}>
                    {field("المسمى الوظيفي", e.title.ar, (v) => setItem("experience", i, "title", v), { ph: "منصبك في هذه الوظيفة" })}
                    {field("الجهة", e.org.ar, (v) => setItem("experience", i, "org", v), { ph: "اسم الشركة أو الجهة" })}
                    {field("من", e.from, (v) => setItem("experience", i, "from", v), { ph: "الشهر والسنة" })}
                    {!e.current && field("إلى", e.to, (v) => setItem("experience", i, "to", v), { ph: "الشهر والسنة" })}
                    <label className="wd" style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, cursor: "pointer", minHeight: 44 }}>
                      <input type="checkbox" checked={e.current} onChange={(ev) => setItem("experience", i, "current", ev.target.checked)} style={{ width: 20, height: 20, accentColor: "#4FB3F6" }} />أعمل هنا حالياً
                    </label>
                    {field("المهام والإنجازات", e.details.ar, (v) => setItem("experience", i, "details", v), { area: true, ph: "اكتب ما قمت به ونتائجه، ولو بنقاط مختصرة. يعيد الذكاء الاصطناعي صياغتها." })}
                  </ItemBox>
                ))}

                {step === 3 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <SkillInput existing={cv.skills.map((x) => x.ar)} onAdd={(list) => setCv((c) => ({ ...c, skills: [...c.skills, ...list.map((x) => bi(x))] }))} />
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {cv.skills.map((s, i) => (
                        <span key={i} className="chip wrap" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14, padding: "6px 8px 6px 14px", color: "var(--fg)" }}>
                          {s.ar}<button type="button" aria-label={`حذف ${s.ar}`} onClick={() => setCv((c) => ({ ...c, skills: c.skills.filter((_, j) => j !== i) }))} style={{ background: "none", border: 0, color: "var(--mut)", cursor: "pointer", display: "grid", placeItems: "center", width: 24, height: 24 }}><Icon name="x" size={14} /></button>
                        </span>
                      ))}
                    </div>
                    {cv.skills.length === 0 && <p className="mut" style={{ margin: 0, fontSize: 14 }}>المهارات التي تضيفها تظهر هنا. ويقترح الذكاء الاصطناعي مهارات من الإعلان في المراجعة.</p>}
                  </div>
                )}

                {step === 4 && cv.certificates.map((c, i) => (
                  <ItemBox key={i} n={i} total={cv.certificates.length} onRemove={() => rmItem("certificates", i)}>
                    {field("اسم الشهادة", c.name.ar, (v) => setItem("certificates", i, "name", v), { ph: "مثل: PMP" })}
                    {field("الجهة المانحة", c.issuer.ar, (v) => setItem("certificates", i, "issuer", v), { ph: "من أصدرها" })}
                    {field("تاريخ الحصول", c.date, (v) => setItem("certificates", i, "date", v), { ph: "الشهر والسنة" })}
                    {field("رابط التحقق (اختياري)", c.url, (v) => setItem("certificates", i, "url", v), { ph: "https://", ltr: true })}
                  </ItemBox>
                ))}

                {step === 5 && cv.projects.map((p, i) => (
                  <ItemBox key={i} n={i} total={cv.projects.length} onRemove={() => rmItem("projects", i)}>
                    {field("اسم المشروع", p.name.ar, (v) => setItem("projects", i, "name", v), { ph: "عنوان قصير" })}
                    {field("الرابط (اختياري)", p.url, (v) => setItem("projects", i, "url", v), { ph: "https://", ltr: true })}
                    {field("وصف مختصر", p.desc.ar, (v) => setItem("projects", i, "desc", v), { area: true, ph: "ما المشروع، ودورك فيه، ونتيجته." })}
                  </ItemBox>
                ))}

                {ADD[step] && <button type="button" className="bt b3 sg" style={{ alignSelf: "flex-start" }} onClick={addItem}><Icon name="plus" size={18} />{ADD[step]}</button>}

                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, borderTop: "1px solid var(--line)", paddingTop: 16 }}>
                  <button type="button" className="bt b3" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>السابق</button>
                  {step < STEPS.length - 1
                    ? <button type="button" className="bt b2" onClick={() => setStep((s) => s + 1)}>التالي: {STEPS[step + 1]}</button>
                    : <button type="button" className="bt b1" onClick={submit} disabled={busy}>{busy ? stage || "لحظة…" : "إلى المراجعة"}</button>}
                </div>
              </>
            )}
          </div>
        </div>

        <aside className="vc cd dsk" style={{ padding: 26, display: "flex", flexDirection: "column", gap: 16, position: "sticky", top: 100 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>ماذا يحدث بعدها؟</h2>
          {[`يقرأ الذكاء الاصطناعي سيرتك${ad ? " والإعلان" : ""} ويرتب بياناتك.`, "تراجع ما استخرجه وتصحّحه قبل المتابعة.", ad ? "تحصل على سيرة ورسالة تغطية مخصصة للإعلان." : "تحصل على سيرة متوافقة مع ATS بالعربية والإنجليزية."].map((t, i) => (
            <div key={i} style={{ display: "flex", gap: 12 }}><span style={{ fontWeight: 600, color: "#4FB3F6", direction: "ltr" }}>0{i + 1}</span><span className="mut" style={{ lineHeight: 1.7 }}>{t}</span></div>
          ))}
          <small className="mut" style={{ display: "flex", gap: 8, lineHeight: 1.7, borderTop: "1px solid var(--line)", paddingTop: 14 }}><Icon name="lock" size={18} /><span>تُحفظ بياناتك في حسابك فقط، وتعدّلها أو تحذفها متى شئت. يقرؤها الذكاء الاصطناعي لتجهيز ملفاتك، <a href="/privacy" target="_blank" style={{ color: "inherit" }}>التفاصيل</a>.</span></small>
          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 6 }}>
            <b style={{ fontWeight: 600, fontSize: 14.5 }}>{ad ? "ما عندك إعلان الآن؟" : "عندك إعلان محدد؟"}</b>
            <a className="lk" href={ad ? "/start/cv" : "/start/ad"} style={{ minHeight: 0 }}>{ad ? "ابدأ سيرتك بدون إعلان" : "انتقل إلى «عندي إعلان»"}</a>
          </div>
        </aside>
      </main>

      <div className="actbar">
        <div className="wrap">
          <span className="mut dsk" style={{ fontSize: 14 }}>الخطوة التالية: تراجع ما استخرجه الذكاء الاصطناعي وتصحّحه.</span>
          {err && <span role="alert" style={{ color: "#E5867A", fontSize: 14 }}>{err}</span>}
          <button className="bt b1" onClick={submit} disabled={busy} style={{ minWidth: 200 }}>{busy ? stage || "لحظة…" : ad ? "حلّل الإعلان وسيرتي" : "حلّل سيرتي"}</button>
        </div>
      </div>
    </>
  );
}

function ItemBox({ n, total, onRemove, children }: { n: number; total: number; onRemove: () => void; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: total > 1 ? 16 : 0, borderRadius: 18, background: total > 1 ? "var(--seg)" : "transparent" }}>
      {total > 1 && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <b style={{ fontWeight: 600, fontSize: 14 }}>#{n + 1}</b>
          <button type="button" className="lk" style={{ minHeight: 0, color: "var(--mut)" }} onClick={onRemove}>حذف</button>
        </div>
      )}
      <div className="g2">{children}</div>
    </div>
  );
}

/** عند الرفع نرسل الروابط فقط، والباقي يستخرجه الذكاء الاصطناعي من الملف */
function emptyCvLinks(cv: CvData): CvData { return { ...emptyCv(), links: cv.links }; }
