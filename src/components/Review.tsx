"use client";
import { sfx } from "@/lib/sound";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FlowTop, Icon, Toast } from "./ui";
import SkillInput from "./SkillInput";
import { debouncer, getPkg, saveProfileCv, updatePkg, upload } from "@/lib/db";
import { bi, counts, newCertificate, newEducation, newExperience, newProject } from "@/lib/cv";
import { SECTIONS, type Bi, type CvData, type JobAd, type Lang, type Pkg, type Review as Rv, type SectionId } from "@/lib/types";

type ListKey = "education" | "experience" | "certificates" | "projects";
const LIST: Partial<Record<SectionId, { key: ListKey; one: string; add: string; make: () => object }>> = {
  edu: { key: "education", one: "مؤهل", add: "أضف مؤهلاً", make: newEducation },
  exp: { key: "experience", one: "خبرة", add: "أضف خبرة", make: newExperience },
  certs: { key: "certificates", one: "شهادة", add: "أضف شهادة", make: newCertificate },
  proj: { key: "projects", one: "مشروع", add: "أضف مشروعاً", make: newProject },
};

export default function Review({ id }: { id: string }) {
  const router = useRouter();
  const [pkg, setPkg] = useState<Pkg | null>(null);
  const [missing, setMissing] = useState(false);
  const [view, setView] = useState<"src" | "tr">("src");
  const [editing, setEditing] = useState<Partial<Record<SectionId | "ad", boolean>>>({});
  const [flash, setFlash] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const save = useRef(debouncer(600)).current;
  const refs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => { getPkg(id).then((p) => (p ? setPkg(p) : setMissing(true))); }, [id]);

  const src: Lang = pkg?.src_lang || "ar";
  const tr: Lang = src === "ar" ? "en" : "ar";
  const c = useMemo(() => (pkg ? counts(pkg.cv) : null), [pkg]);

  if (missing) return <Empty />;
  if (!pkg || !c) return <Loading />;

  const R = pkg.review;
  const patch = (p: Partial<Pkg>) => {
    const next = { ...pkg, ...p };
    setPkg(next);
    save(() => { updatePkg(id, { cv: next.cv, review: next.review, job_ad: next.job_ad }).catch(() => setToast("تعذّر الحفظ. تحقق من الاتصال.")); });
  };
  const setCv = (fn: (cv: CvData) => CvData) => patch({ cv: fn(pkg.cv) });
  const setR = (fn: (r: Rv) => Rv) => patch({ review: fn(R) });
  const setBi = (b: Bi, lang: Lang, v: string): Bi => ({ ...b, [lang]: v });

  const done = (s: SectionId) => !!(R.ok[s] || R.skipped[s]);
  const doneCount = SECTIONS.filter((s) => done(s.id)).length + (R.trOk ? 1 : 0);
  const allDone = doneCount === 7;

  const confirm = (s: SectionId) => { setR((r) => ({ ...r, ok: { ...r.ok, [s]: true }, skipped: { ...r.skipped, [s]: false } })); setEditing((e) => ({ ...e, [s]: false })); };
  const undo = (s: SectionId) => setR((r) => ({ ...r, ok: { ...r.ok, [s]: false }, skipped: { ...r.skipped, [s]: false } }));
  const skip = (s: SectionId) => setR((r) => ({ ...r, skipped: { ...r.skipped, [s]: true }, ok: { ...r.ok, [s]: false } }));
  const edit = (s: SectionId) => { setEditing((e) => ({ ...e, [s]: !e[s] })); if (R.ok[s]) undo(s); };

  function goFirstPending() {
    const first = SECTIONS.find((s) => !done(s.id))?.id || (!R.trOk ? "tr" : null);
    if (!first) return;
    if (first === "tr") setView("tr"); else setView("src");
    setTimeout(() => {
      refs.current[first]?.scrollIntoView({ behavior: "smooth", block: "center" });
      setFlash(first); setTimeout(() => setFlash(null), 1600);
    }, 60);
    setToast(first === "tr" ? "أكّد الترجمة الإنجليزية قبل إنشاء ملفاتك." : "أكّد هذا القسم قبل المتابعة.");
  }

  async function create() {
    if (!allDone) return goFirstPending();
    setBusy(true);
    try {
      const cv: CvData = { ...pkg!.cv, projects: R.skipped.proj ? [] : pkg!.cv.projects, certificates: R.skipped.certs ? [] : pkg!.cv.certificates };
      const res = await fetch("/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cv, ad: pkg!.job_ad }) });
      const out = await res.json();
      if (!res.ok) { setToast(out.message || "ما قدرنا ننشئ ملفاتك. أعد المحاولة."); setBusy(false); return; }
      await updatePkg(id, { cv: out.cv, docs: out.docs, ats: out.ats, status: "ready", review: R, ...(out.ad ? { job_ad: out.ad } : {}) });
      await saveProfileCv(out.cv).catch(() => {});
      sfx.success();
      router.push(`/result/${id}`);
    } catch {
      setToast("ما قدرنا ننشئ ملفاتك. أعد المحاولة.");
      setBusy(false);
    }
  }

  const status = (s: SectionId): [string, string] => {
    if (R.skipped[s]) return ["تم التخطي", ""];
    if (R.ok[s]) return ["مؤكَّد", "ok"];
    if (c[s] === 0) return ["غير موجود", "warn"];
    if (Object.keys(R.flags).some((k) => k.startsWith(s))) return ["يحتاج مراجعة", "warn"];
    return ["جاهز للتأكيد", ""];
  };

  const flagDot = (fk?: string) => (fk && R.flags[fk] ? <span role="img" aria-label={`يحتاج تحقق: ${R.flags[fk]}`} title={R.flags[fk]} className="fdot" /> : null);
  const inp = (label: string, value: string, on: (v: string) => void, o: { ltr?: boolean; area?: boolean; ph?: string; wd?: boolean; fk?: string } = {}) => (
    <label className={`lb${o.area || o.wd ? " wd" : ""}`}><span>{label}{flagDot(o.fk)}</span>
      {o.area ? <textarea className="fd" rows={3} value={value} placeholder={o.ph} onChange={(e) => on(e.target.value)} style={{ minHeight: 96, paddingTop: 12, lineHeight: 1.7, resize: "vertical" }} />
        : <input className={`fd${o.ltr ? " ltr" : ""}`} value={value} placeholder={o.ph} onChange={(e) => on(e.target.value)} dir={src === "en" && !o.ltr ? "ltr" : undefined} />}
    </label>
  );
  const ro = (label: string, value: string, fk?: string) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}><small className="mut" style={{ fontSize: 13 }}>{label}{flagDot(fk)}</small><span style={{ fontWeight: 500, whiteSpace: "pre-line", direction: src === "en" ? "ltr" : undefined, textAlign: "start" }}>{value || <span className="mut">—</span>}</span></div>
  );

  function setList(key: ListKey, i: number, f: string, v: string | boolean) {
    setCv((cv) => {
      const arr = [...cv[key]] as Record<string, unknown>[];
      const cur = arr[i];
      arr[i] = { ...cur, [f]: typeof cur[f] === "object" && cur[f] !== null ? setBi(cur[f] as Bi, src, String(v)) : v };
      return { ...cv, [key]: arr };
    });
  }

  function sectionBody(s: SectionId) {
    const cv = pkg!.cv, ed = !!editing[s];
    if (s === "personal") {
      const P = cv.personal;
      const setP = (k: keyof CvData["personal"], v: string) => setCv((x) => ({ ...x, personal: { ...x.personal, [k]: typeof x.personal[k] === "string" ? v : setBi(x.personal[k] as Bi, src, v) } }));
      const others = cv.links.filter((l) => l.name !== "LinkedIn");
      return (
        <>
          <div className="g2">
            {ed ? <>
              {inp("الاسم الكامل", P.name[src], (v) => setP("name", v), { fk: "personal.name" })}
              {inp("المسمى المهني", P.title[src], (v) => setP("title", v), { fk: "personal.title" })}
              {inp("البريد الإلكتروني", P.email, (v) => setP("email", v), { ltr: true, fk: "personal.email" })}
              {inp("رقم الجوال", P.phone, (v) => setP("phone", v), { ltr: true, fk: "personal.phone" })}
              {inp("المدينة", P.city[src], (v) => setP("city", v), { fk: "personal.city" })}
              {inp("LinkedIn", P.linkedin, (v) => setP("linkedin", v), { ltr: true, fk: "personal.linkedin" })}
            </> : <>
              {ro("الاسم الكامل", P.name[src], "personal.name")}{ro("المسمى المهني", P.title[src], "personal.title")}{ro("البريد الإلكتروني", P.email, "personal.email")}{ro("رقم الجوال", P.phone, "personal.phone")}{ro("المدينة", P.city[src], "personal.city")}{ro("LinkedIn", P.linkedin, "personal.linkedin")}
            </>}
          </div>
          {others.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
              <small className="mut">روابطك الأخرى · اختر رابطاً واحداً يظهر في السيرة مع LinkedIn</small>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {others.map((l) => (
                  <button key={l.name + l.url} type="button" className="bt sg" aria-pressed={l.inCv}
                    onClick={() => setCv((x) => ({ ...x, links: x.links.map((k) => ({ ...k, inCv: k === l || (k.name === l.name && k.url === l.url) ? !l.inCv : false })) }))}
                    style={{ background: l.inCv ? "var(--on)" : "var(--seg)", color: l.inCv ? "var(--onf)" : "var(--fg)" }}>{l.inCv ? "✓ " : ""}{l.name} · في السيرة</button>
                ))}
              </div>
              <small className="mut" style={{ fontSize: 12.5 }}>أضفتها في الخطوة السابقة، وتُعدَّل من ملفك.</small>
            </div>
          )}
        </>
      );
    }
    if (s === "skills") {
      const sugg = (pkg!.job_ad?.keywords || []).filter((k) => !cv.skills.some((x) => (x.ar + " " + x.en).toLowerCase().includes(k.toLowerCase()))).slice(0, 8);
      return (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {cv.skills.map((k, i) => (
              <span key={i} className="chip wrap" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14, padding: "6px 8px 6px 14px", color: "var(--fg)" }}>
                {k[src] || k[tr]}
                {ed && <button type="button" aria-label="حذف" onClick={() => setCv((x) => ({ ...x, skills: x.skills.filter((_, j) => j !== i) }))} style={{ background: "none", border: 0, color: "var(--mut)", cursor: "pointer", width: 24, height: 24, display: "grid", placeItems: "center" }}><Icon name="x" size={14} /></button>}
              </span>
            ))}
            {cv.skills.length === 0 && <span className="mut">لا توجد مهارات بعد.</span>}
          </div>
          {ed && (
            <SkillInput existing={cv.skills.map((x) => x[src] || x[tr])} onAdd={(list) => setCv((x) => ({ ...x, skills: [...x.skills, ...list.map((k) => ({ ...bi(), [src]: k }))] }))} />
          )}
          {sugg.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <small className="mut">مقترحة من الإعلان، أضف ما يصدق عليك فقط</small>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {sugg.map((k) => <button key={k} type="button" className="bt sg" style={{ border: "1.5px dashed var(--inb)", background: "transparent", color: "var(--fg)" }} onClick={() => { setCv((x) => ({ ...x, skills: [...x.skills, { ...bi(), [src]: k }] })); if (R.ok.skills) undo("skills"); }}><Icon name="plus" size={16} />{k}</button>)}
              </div>
            </div>
          )}
        </>
      );
    }
    const L = LIST[s]!;
    const arr = cv[L.key] as unknown as Record<string, unknown>[];
    if (arr.length === 0 && !ed) {
      return <p className="mut" style={{ margin: 0, lineHeight: 1.7 }}>{s === "proj" ? "لم نجد مشاريع في سيرتك. المشاريع تقوّي سيرتك، خاصة إن كانت خبرتك قصيرة." : `لم نجد ${SECTIONS.find((x) => x.id === s)!.title} في سيرتك.`}</p>;
    }
    const v = (o: Record<string, unknown>, k: string) => (typeof o[k] === "object" ? (o[k] as Bi)[src] : String(o[k] ?? ""));
    return arr.map((it, i) => (
      <div key={i} style={{ display: "flex", flexDirection: "column", gap: 12, padding: 16, borderRadius: 18, background: "var(--seg)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <b style={{ fontWeight: 600, fontSize: 14 }}>{L.one} {i + 1}</b>
          {ed && <button type="button" className="lk" style={{ minHeight: 0, color: "var(--mut)" }} onClick={() => setCv((x) => ({ ...x, [L.key]: (x[L.key] as unknown[]).filter((_, j) => j !== i) }))}>حذف</button>}
        </div>
        <div className="g2">
          {s === "edu" && (ed ? <>
            {inp("الدرجة والتخصص", v(it, "degree"), (x) => setList(L.key, i, "degree", x), { fk: `${s}.${i}.degree`,  ph: "مثل: بكالوريوس في المحاسبة" })}
            {inp("الجامعة", v(it, "school"), (x) => setList(L.key, i, "school", x), { fk: `${s}.${i}.school`,  ph: "اسم الجامعة أو المعهد" })}
            {inp("سنة التخرج", v(it, "year"), (x) => setList(L.key, i, "year", x), { fk: `${s}.${i}.year`,  ltr: true, ph: "مثل: 2025" })}
          </> : <>{ro("الدرجة والتخصص", v(it, "degree"), `${s}.${i}.degree`)}{ro("الجامعة", v(it, "school"), `${s}.${i}.school`)}{ro("سنة التخرج", v(it, "year"), `${s}.${i}.year`)}</>)}
          {s === "exp" && (ed ? <>
            {inp("المسمى الوظيفي", v(it, "title"), (x) => setList(L.key, i, "title", x), { fk: `${s}.${i}.title`,  ph: "منصبك" })}
            {inp("الجهة", v(it, "org"), (x) => setList(L.key, i, "org", x), { fk: `${s}.${i}.org`,  ph: "اسم الجهة" })}
            {inp("من", v(it, "from"), (x) => setList(L.key, i, "from", x), { fk: `${s}.${i}.from` })}
            {it.current ? <label className="lb">إلى<span className="fd" style={{ display: "flex", alignItems: "center" }}>حالياً</span></label> : inp("إلى", v(it, "to"), (x) => setList(L.key, i, "to", x), { fk: `${s}.${i}.to` })}
            <label className="wd" style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 40, cursor: "pointer" }}><input type="checkbox" checked={!!it.current} onChange={(e) => setList(L.key, i, "current", e.target.checked)} style={{ width: 20, height: 20, accentColor: "#4FB3F6" }} />أعمل هنا حالياً</label>
            {inp("المهام والإنجازات", v(it, "details"), (x) => setList(L.key, i, "details", x), { fk: `${s}.${i}.details`,  area: true, ph: "ما قمت به ونتائجه" })}
          </> : <>{ro("المسمى الوظيفي", v(it, "title"), `${s}.${i}.title`)}{ro("الجهة", v(it, "org"), `${s}.${i}.org`)}{ro("الفترة", [v(it, "from"), it.current ? "حالياً" : v(it, "to")].filter(Boolean).join(" – "), R.flags[`${s}.${i}.from`] ? `${s}.${i}.from` : `${s}.${i}.to`)}<div className="wd">{ro("المهام والإنجازات", v(it, "details"), `${s}.${i}.details`)}</div></>)}
          {s === "certs" && (ed ? <>
            {inp("اسم الشهادة", v(it, "name"), (x) => setList(L.key, i, "name", x), { fk: `${s}.${i}.name`,  ph: "مثل: PMP" })}
            {inp("الجهة المانحة", v(it, "issuer"), (x) => setList(L.key, i, "issuer", x), { fk: `${s}.${i}.issuer`,  ph: "من أصدرها" })}
            {inp("تاريخ الحصول", v(it, "date"), (x) => setList(L.key, i, "date", x), { fk: `${s}.${i}.date`,  ph: "الشهر والسنة" })}
            {inp("رابط التحقق", v(it, "url"), (x) => setList(L.key, i, "url", x), { fk: `${s}.${i}.url`,  ltr: true, ph: "https://" })}
          </> : <>{ro("اسم الشهادة", v(it, "name"), `${s}.${i}.name`)}{ro("الجهة المانحة", v(it, "issuer"), `${s}.${i}.issuer`)}{ro("تاريخ الحصول", v(it, "date"), `${s}.${i}.date`)}</>)}
          {s === "proj" && (ed ? <>
            {inp("اسم المشروع", v(it, "name"), (x) => setList(L.key, i, "name", x), { fk: `${s}.${i}.name`,  ph: "عنوان قصير" })}
            {inp("دورك فيه", v(it, "role"), (x) => setList(L.key, i, "role", x), { fk: `${s}.${i}.role`,  ph: "مثل: مصمم، قائد الفريق" })}
            {inp("الرابط (اختياري)", v(it, "url"), (x) => setList(L.key, i, "url", x), { fk: `${s}.${i}.url`,  ltr: true, wd: true, ph: "https://" })}
            {inp("وصف مختصر", v(it, "desc"), (x) => setList(L.key, i, "desc", x), { fk: `${s}.${i}.desc`,  area: true, ph: "ما المشروع، وماذا أنجزت فيه" })}
            <div className="wd lb">ملف المشروع (اختياري)
              <label className="dz" style={{ padding: 14, display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}>
                <Icon name="up" size={20} />
                <span style={{ flex: 1, fontSize: 14 }}>{it.file ? String(it.file).split("/").pop() : "صورة أو PDF أو عرض تقديمي، يظهر في ملفك على أثر"}</span>
                <span className="bt b3 sg">إرفاق ملف</span>
                <input type="file" className="sr" accept="image/*,.pdf,.ppt,.pptx,.key" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const p = await upload(f, "proj"); setList(L.key, i, "file", p); setToast("أُرفق الملف."); } catch { setToast("تعذّر رفع الملف."); } }} />
              </label>
            </div>
          </> : <>{ro("اسم المشروع", v(it, "name"), `${s}.${i}.name`)}{ro("دورك فيه", v(it, "role"), `${s}.${i}.role`)}<div className="wd">{ro("وصف مختصر", v(it, "desc"), `${s}.${i}.desc`)}</div></>)}
        </div>
      </div>
    ));
  }

  // الحقول الحساسة في الترجمة
  const cv = pkg.cv;
  const trRows: { l: string; get: () => Bi; set: (v: string) => void }[] = [
    { l: "الاسم", get: () => cv.personal.name, set: (x) => setCv((k) => ({ ...k, personal: { ...k.personal, name: setBi(k.personal.name, tr, x) } })) },
    { l: "المسمى المهني", get: () => cv.personal.title, set: (x) => setCv((k) => ({ ...k, personal: { ...k.personal, title: setBi(k.personal.title, tr, x) } })) },
    ...cv.experience.flatMap((e, i) => [
      { l: `المسمى في الخبرة ${i + 1}`, get: () => e.title, set: (x: string) => setCv((k) => ({ ...k, experience: k.experience.map((y, j) => (j === i ? { ...y, title: setBi(y.title, tr, x) } : y)) })) },
      { l: `الجهة في الخبرة ${i + 1}`, get: () => e.org, set: (x: string) => setCv((k) => ({ ...k, experience: k.experience.map((y, j) => (j === i ? { ...y, org: setBi(y.org, tr, x) } : y)) })) },
    ]),
    ...cv.education.flatMap((e, i) => [
      { l: "الجامعة", get: () => e.school, set: (x: string) => setCv((k) => ({ ...k, education: k.education.map((y, j) => (j === i ? { ...y, school: setBi(y.school, tr, x) } : y)) })) },
      { l: "الدرجة والتخصص", get: () => e.degree, set: (x: string) => setCv((k) => ({ ...k, education: k.education.map((y, j) => (j === i ? { ...y, degree: setBi(y.degree, tr, x) } : y)) })) },
    ]),
    ...cv.certificates.map((e, i) => ({ l: "اسم الشهادة", get: () => e.name, set: (x: string) => setCv((k) => ({ ...k, certificates: k.certificates.map((y, j) => (j === i ? { ...y, name: setBi(y.name, tr, x) } : y)) })) })),
  ];
  const trName = tr === "en" ? "الإنجليزية" : "العربية";

  return (
    <>
      <FlowTop at={2} title="مراجعة بياناتك" back={`/start/${pkg.entry}`} />
      <main className="wrap stack" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: 28, padding: "40px 32px 130px", alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: "clamp(26px,3.4vw,34px)", fontWeight: 600 }}>راجع ما استخرجناه من سيرتك</h1>
            <p className="mut" style={{ margin: "8px 0 0", fontSize: 16, lineHeight: 1.75 }}>صحّح أي خطأ، وأكّد كل قسم. الحقول المميزة بنقطة رملية لم نكن متأكدين منها.</p>
          </div>

          <div className="vc" style={{ padding: "14px 18px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            {pkg.source_path && <span className="icn" style={{ fontSize: 12, fontWeight: 600 }}>{(pkg.source_path.split(".").pop() || "").toUpperCase()}</span>}
            <span style={{ flex: 1, minWidth: 200, fontSize: 14.5 }}>لغة الملف: {src === "ar" ? "العربية" : "الإنجليزية"} · جهّزنا النسختين العربية والإنجليزية</span>
            {!R.trOk && <span className="chip warn">تحتاج تأكيدك</span>}
            <div className="seg" role="tablist" aria-label="النسخة" style={{ minWidth: 300 }}>
              <button type="button" role="tab" aria-selected={view === "src"} onClick={() => setView("src")}>{src === "ar" ? "العربية · لغة ملفك" : "English · لغة ملفك"}</button>
              <button type="button" role="tab" aria-selected={view === "tr"} onClick={() => setView("tr")}>{tr === "en" ? "English · الترجمة" : "العربية · الترجمة"}</button>
            </div>
            <small className="mut" style={{ width: "100%" }}>{view === "src" ? "راجع نسخة ملفك كاملة" : "تأكد من الحقول الحساسة فقط"}</small>
          </div>

          {R.flags._unread && (
            <div role="status" className="vc" style={{ padding: "14px 18px", display: "flex", gap: 12, alignItems: "flex-start", border: "1.5px solid rgba(216,189,151,.6)" }}>
              <span style={{ color: "#D8BD97", flex: "none" }}><Icon name="info" /></span>
              <span style={{ lineHeight: 1.7, fontSize: 14.5 }}>ما قدرنا نقرأ ملفك تلقائياً الآن لأن الذكاء الاصطناعي مشغول. عبّئ بياناتك هنا بالضغط على «تعديل» في كل قسم، أو ارجع بعد دقائق وارفع الملف من جديد.</span>
            </div>
          )}
          {Object.keys(R.flags).some((k) => k !== "_unread") && !R.flags._unread && (
            <p className="mut" style={{ margin: 0, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}><span className="fdot" aria-hidden="true" />حقول لم يتأكد منها الذكاء الاصطناعي. مرّر عليها لترى السبب، وصحّحها إن لزم.</p>
          )}
          {view === "src" && pkg.job_ad && <AdCard ad={pkg.job_ad} editing={!!editing.ad} toggle={() => setEditing((e) => ({ ...e, ad: !e.ad }))} onChange={(a) => patch({ job_ad: a })} />}

          {view === "src" && SECTIONS.map(({ id: s, title }) => {
            const [chip, cls] = status(s);
            const L = LIST[s];
            const empty = c[s] === 0;
            return (
              <section key={s} ref={(el) => { refs.current[s] = el; }} aria-labelledby={`h-${s}`} className={`vc cd${flash === s ? " hl" : ""}`} style={{ padding: 26, display: "flex", flexDirection: "column", gap: 16, scrollMarginTop: 100, outline: flash === s ? "2px solid #D8BD97" : undefined }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <h2 id={`h-${s}`} style={{ margin: 0, fontSize: 18, fontWeight: 600, flex: 1 }}>{title}</h2>
                  <span className={`chip ${cls}`}>{chip}</span>
                  {!R.skipped[s] && <button type="button" className="bt b3 sg" onClick={() => edit(s)}>{editing[s] ? "تم" : "تعديل"}</button>}
                </div>
                {R.skipped[s] ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 12, justifyContent: "space-between" }}>
                    <span className="mut">تخطّيت هذا القسم، ولن يظهر في سيرتك.</span>
                    <button type="button" className="bt b3 sg" onClick={() => undo(s)}>تراجع</button>
                  </div>
                ) : (
                  <>
                    {sectionBody(s)}
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                        {L && <button type="button" className="bt b3 sg" onClick={() => { setCv((x) => ({ ...x, [L.key]: [...(x[L.key] as unknown[]), L.make()] })); setEditing((e) => ({ ...e, [s]: true })); if (R.ok[s]) undo(s); }}><Icon name="plus" size={18} />{L.add}</button>}
                        {s === "skills" && !editing.skills && <button type="button" className="bt b3 sg" onClick={() => edit("skills")}><Icon name="plus" size={18} />أضف مهارة</button>}
                        {empty && s !== "personal" && <button type="button" className="lk" onClick={() => skip(s)}>تخطَّ هذا القسم</button>}
                      </div>
                      {R.ok[s] ? (
                        <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span style={{ color: "#4FB3F6", fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}><Icon name="check" size={18} stroke={2.4} />أكّدت هذا القسم</span>
                          <button type="button" className="lk" onClick={() => undo(s)}>تراجع</button>
                        </span>
                      ) : (
                        <button type="button" className="bt b1 sg" disabled={empty && s !== "skills"} onClick={() => confirm(s)}>تأكيد {title}</button>
                      )}
                    </div>
                    {empty && s === "proj" && <small className="mut">أضف مشروعاً أو تخطَّ هذا القسم لتتابع.</small>}
                  </>
                )}
              </section>
            );
          })}

          {view === "tr" && (
            <section ref={(el) => { refs.current.tr = el; }} className={`vel cd${flash === "tr" ? " hl" : ""}`} style={{ padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
                <span className="icn" style={{ background: "rgba(255,255,255,.12)", fontWeight: 600, fontSize: 14 }}>{tr === "en" ? "EN" : "ع"}</span>
                <div style={{ flex: 1 }}>
                  <h2 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>الحقول الحساسة في النسخة {trName}</h2>
                  <p className="mut" style={{ margin: "4px 0 0", fontSize: 14.5 }}>ترجمها الذكاء الاصطناعي بصياغة مهنية. تأكد من الأسماء والمسميات فقط.</p>
                </div>
                <span className={`chip ${R.trOk ? "ok" : "warn"}`}>{R.trOk ? "مؤكَّد" : "يحتاج مراجعة"}</span>
              </div>
              {trRows.map((r, i) => (
                <div key={i} className="g2" style={{ alignItems: "end" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}><small className="mut">{r.l}</small><span style={{ fontWeight: 500 }}>{r.get()[src] || "—"}</span></div>
                  <label className="lb">{r.l} بال{trName === "الإنجليزية" ? "إنجليزية" : "عربية"}
                    <input className={`fd${tr === "en" ? " ltr" : ""}`} dir={tr === "en" ? "ltr" : "rtl"} value={r.get()[tr]} onChange={(e) => { r.set(e.target.value); if (R.trOk) setR((x) => ({ ...x, trOk: false })); }} />
                  </label>
                </div>
              ))}
              <small className="mut" style={{ lineHeight: 1.7 }}>باقي النصوص، مثل الملخص والإنجازات، تُكتب بال{trName === "الإنجليزية" ? "إنجليزية" : "عربية"} بأسلوب مهني لا ترجمة حرفية، وتظهر لك في النتيجة.</small>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                {R.trOk
                  ? <span style={{ display: "flex", gap: 10, alignItems: "center" }}><span style={{ color: "#4FB3F6", fontWeight: 600 }}>✓ أكّدت الترجمة</span><button className="lk" onClick={() => setR((x) => ({ ...x, trOk: false }))}>تراجع</button></span>
                  : <button className="bt b1" onClick={() => setR((x) => ({ ...x, trOk: true }))}>تأكيد الترجمة</button>}
              </div>
            </section>
          )}
        </div>

        <aside className="vc cd dsk" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14, position: "sticky", top: 100 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}><b style={{ fontWeight: 600 }}>تقدّم المراجعة</b><span className="mut">{doneCount} من 7</span></div>
          <div style={{ height: 8, borderRadius: 99, background: "var(--seg)", overflow: "hidden" }}><div style={{ height: "100%", width: `${(doneCount / 7) * 100}%`, background: "#4FB3F6", transition: "width .4s" }} /></div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            {[...SECTIONS.map((s) => ({ id: s.id as string, t: s.title, d: done(s.id) })), { id: "tr", t: `الترجمة ${trName}`, d: R.trOk }].map((x) => (
              <li key={x.id}><button type="button" onClick={() => { setView(x.id === "tr" ? "tr" : "src"); setTimeout(() => refs.current[x.id]?.scrollIntoView({ behavior: "smooth", block: "center" }), 50); }} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", background: "none", border: 0, font: "inherit", color: x.d ? "var(--fg)" : "var(--mut)", padding: "8px 0", cursor: "pointer", textAlign: "start" }}>
                <span style={{ width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", background: x.d ? "rgba(79,179,246,.18)" : "var(--seg)", color: "#4FB3F6" }}>{x.d && <Icon name="check" size={13} stroke={2.6} />}</span>{x.t}
              </button></li>
            ))}
          </ul>
          <small className="mut" style={{ lineHeight: 1.7, borderTop: "1px solid var(--line)", paddingTop: 12 }}>ما تصححه هنا يُحفظ في ملفك على أثر، ولن تحتاج لإدخاله مرة أخرى.</small>
        </aside>
      </main>

      <div className="actbar">
        <div className="wrap">
          <span className="mut" style={{ fontSize: 14 }}>{allDone ? "راجعت كل شيء، ملفاتك جاهزة للإنشاء." : `أكّدت ${doneCount} من 7. أكّد الباقي لتتابع.`}</span>
          <button className="bt b1" onClick={create} disabled={busy} style={{ minWidth: 200, opacity: allDone ? 1 : 0.7 }}>{busy ? "نكتب سيرتك ورسالتك…" : pkg.entry === "ad" || pkg.job_ad ? "أنشئ سيرتي ورسالتي" : "أنشئ سيرتي"}</button>
        </div>
      </div>
      {toast && <Toast msg={toast} onDone={() => setToast("")} />}
    </>
  );
}

function AdCard({ ad, editing, toggle, onChange }: { ad: JobAd; editing: boolean; toggle: () => void; onChange: (a: JobAd) => void }) {
  return (
    <section className="vel cd" style={{ padding: 26, display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span className="icn" style={{ background: "rgba(255,255,255,.12)" }}><Icon name="mail" /></span>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, flex: 1 }}>ما فهمناه من الإعلان</h2>
        <button type="button" className="bt b3 sg" style={{ background: "rgba(255,255,255,.12)" }} onClick={toggle}>{editing ? "تم" : "تعديل"}</button>
      </div>
      <div className="g2">
        {editing ? <>
          <label className="lb">الجهة<input className="fd" value={ad.org} onChange={(e) => onChange({ ...ad, org: e.target.value })} /></label>
          <label className="lb">المسمى المطلوب<input className="fd" value={ad.title} onChange={(e) => onChange({ ...ad, title: e.target.value })} /></label>
          <label className="lb wd">أهم ما يطلبه الإعلان <small>سطر لكل متطلب</small>
            <textarea className="fd" rows={4} value={ad.requirements.join("\n")} onChange={(e) => onChange({ ...ad, requirements: e.target.value.split("\n") })} style={{ paddingTop: 12, lineHeight: 1.7 }} />
          </label>
        </> : <>
          <div><small className="mut">الجهة</small><div style={{ fontWeight: 600 }}>{ad.org || "لم تُذكر"}</div></div>
          <div><small className="mut">المسمى المطلوب</small><div style={{ fontWeight: 600 }}>{ad.title || "لم يُذكر"}</div></div>
        </>}
      </div>
      {!editing && ad.requirements.filter(Boolean).length > 0 && (
        <div><small className="mut">أهم ما يطلبه الإعلان</small>
          <ul style={{ margin: "6px 0 0", paddingInlineStart: 20, lineHeight: 1.8 }}>{ad.requirements.filter(Boolean).slice(0, 6).map((r, i) => <li key={i}>{r}</li>)}</ul>
        </div>
      )}
      {!ad.text && ad.imagePath && <small className="mut">رفعت صورة الإعلان. قراءة النص من الصورة تعمل في المرحلة القادمة، فعدّل الجهة والمسمى هنا.</small>}
    </section>
  );
}

function Loading() {
  return <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center" }}><span className="mut">لحظة…</span></main>;
}
function Empty() {
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <div className="vc cd" style={{ padding: 32, textAlign: "center", display: "flex", flexDirection: "column", gap: 14 }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>ما لقينا هذا الملف</h1>
        <p className="mut" style={{ margin: 0 }}>ربما حُذف أو أنه لحساب آخر.</p>
        <a className="bt b1" href="/profile">إلى ملفاتي</a>
      </div>
    </main>
  );
}
export { Loading, Empty };
