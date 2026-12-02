"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon, Lockup, TabBar, ThemeToggle, Toast, useTheme } from "./ui";
import { CvThumb } from "./Docs";
import Download from "./Download";
import { pkgTitle } from "./Home";
import { createClient } from "@/lib/supabase/client";
import { deletePkg, getProfile, listPkgs, me, saveProfileCv, updatePkg } from "@/lib/db";
import { counts, emptyCv } from "@/lib/cv";
import { useInstall } from "@/lib/pwa";
import type { CvData, Pkg } from "@/lib/types";

export default function Profile() {
  const router = useRouter();
  const sp = useSearchParams();
  const [tab, setTab] = useState<"files" | "data">(sp.get("tab") === "data" ? "data" : "files");
  const [pkgs, setPkgs] = useState<Pkg[] | null>(null);
  const [cv, setCvState] = useState<CvData>(emptyCv());
  const [email, setEmail] = useState("");
  const [savedId, setSavedId] = useState<string | null>(sp.get("saved"));
  const [menu, setMenu] = useState<string | null>(null);
  const [dl, setDl] = useState<Pkg | null>(null);
  const [modal, setModal] = useState<null | "personal" | "link" | "password" | "privacy" | "ios">(null);
  const [toast, setToast] = useState("");
  const [theme, toggleTheme] = useTheme();
  const inst = useInstall();

  useEffect(() => {
    listPkgs().then(setPkgs).catch(() => setPkgs([]));
    getProfile().then((p) => p?.cv?.personal && setCvState(p.cv));
    me().then((u) => setEmail(u?.email || ""));
  }, []);
  useEffect(() => { setTab(sp.get("tab") === "data" ? "data" : "files"); }, [sp]);

  const setCv = (next: CvData) => { setCvState(next); saveProfileCv(next).catch(() => setToast("تعذّر الحفظ.")); };
  const P = cv.personal;
  const name = P.name.ar || P.name.en || "";
  const saved = pkgs?.find((p) => p.id === savedId);

  async function remove(p: Pkg) {
    if (!confirm("حذف هذا الملف نهائياً؟")) return;
    await deletePkg(p.id).catch(() => setToast("تعذّر الحذف."));
    setPkgs((l) => (l || []).filter((x) => x.id !== p.id));
    setMenu(null);
  }

  const ctas = (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      <Link className="bt b1 sg" href="/start/cv">ابدأ سيرتي</Link>
      <Link className="bt b2 sg" href="/start/ad">عندي إعلان</Link>
    </div>
  );

  const c = counts(cv);
  const DATA: { t: string; n: number; preview: string }[] = [
    { t: "التعليم", n: c.edu, preview: cv.education.map((e) => e.degree.ar || e.degree.en).filter(Boolean).join("، ") },
    { t: "الخبرات", n: c.exp, preview: cv.experience.map((e) => e.title.ar || e.title.en).filter(Boolean).join("، ") },
    { t: "المهارات", n: c.skills, preview: cv.skills.map((s) => s.ar || s.en).join("، ") },
    { t: "الشهادات", n: c.certs, preview: cv.certificates.map((x) => x.name.ar || x.name.en).join("، ") },
    { t: "المشاريع", n: c.proj, preview: cv.projects.map((x) => x.name.ar || x.name.en).join("، ") },
  ];

  return (
    <>
      <header className="top">
        <div className="wrap">
          <Lockup />
          <nav className="dsk" aria-label="التنقل" style={{ gap: 26, fontSize: 15 }}>
            <Link href="/" style={{ color: "var(--mut)", textDecoration: "none", paddingBottom: 4 }}>الرئيسية</Link>
            <Link href="/profile" aria-current="page" style={{ color: "var(--fg)", fontWeight: 600, textDecoration: "none", borderBottom: "2px solid #C9A24B", paddingBottom: 4 }}>ملفاتي</Link>
          </nav>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <ThemeToggle />
            <button className="bt ib" aria-label="حسابي" style={{ borderRadius: "50%", fontWeight: 600 }} onClick={() => { setTab("data"); document.getElementById("account")?.scrollIntoView({ behavior: "smooth" }); }}>{name.slice(0, 1) || <Icon name="user" />}</button>
          </div>
        </div>
      </header>

      <main className="wrap has-tabs" style={{ padding: "32px 32px 100px", display: "flex", flexDirection: "column", gap: 22 }}>
        {saved && (
          <div role="status" className="vc" style={{ padding: "14px 18px", display: "flex", alignItems: "center", gap: 12, animation: "fade .4s both", border: "1.5px solid rgba(201,162,75,.5)" }}>
            <span style={{ color: "#C9A24B" }}><Icon name="check" stroke={2.4} /></span>
            <span style={{ flex: 1 }}>حُفظت {saved.job_ad ? "سيرتك ورسالتك" : "سيرتك"}{saved.job_ad?.title ? ` لوظيفة ${saved.job_ad.title}` : ""}{saved.job_ad?.org ? ` في ${saved.job_ad.org}` : ""}.</span>
            <button className="bt ib" aria-label="إغلاق" onClick={() => { setSavedId(null); router.replace("/profile"); }}><Icon name="x" size={18} /></button>
          </div>
        )}

        {/* بطاقة الملف الشخصي */}
        <section className="vel cd" style={{ padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <span style={{ width: 64, height: 64, borderRadius: "50%", background: "rgba(255,255,255,.14)", display: "grid", placeItems: "center", fontSize: 26, fontWeight: 600 }}>{name.slice(0, 1) || "؟"}</span>
            <div style={{ flex: 1, minWidth: 180 }}>
              <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{name || "أكمل ملفك"}</h1>
              <p className="mut" style={{ margin: "4px 0 0" }}>{[P.title.ar || P.title.en, P.city.ar || P.city.en].filter(Boolean).join(" · ") || "أضف مسماك ومدينتك"}</p>
            </div>
            <button className="bt b3 sg" style={{ background: "rgba(255,255,255,.12)", color: "inherit" }} onClick={() => setModal("personal")}>تعديل الملف</button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {P.linkedin && <a className="bt sg" href={P.linkedin} target="_blank" rel="noreferrer" style={{ background: "#fff", color: "#0A1A33" }}>LinkedIn <small style={{ opacity: 0.6 }}>· في السيرة</small></a>}
            {cv.links.map((l, i) => (
              <a key={i} className="bt sg" href={l.url} target="_blank" rel="noreferrer" style={{ background: l.inCv ? "#fff" : "rgba(255,255,255,.10)", color: l.inCv ? "#0A1A33" : "#fff" }}>{l.name}{l.inCv && <small style={{ opacity: 0.6 }}> · في السيرة</small>}</a>
            ))}
            <button className="bt sg" style={{ background: "transparent", border: "1.5px dashed rgba(255,255,255,.35)", color: "inherit" }} onClick={() => setModal("link")}><Icon name="plus" size={16} />أضف رابطاً</button>
          </div>
        </section>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div className="seg" role="tablist" aria-label="أقسام الملف" style={{ minWidth: 300 }}>
            <button role="tab" aria-selected={tab === "files"} onClick={() => { setTab("files"); router.replace("/profile"); }}>ملفاتي المحفوظة</button>
            <button role="tab" aria-selected={tab === "data"} onClick={() => { setTab("data"); router.replace("/profile?tab=data"); }}>بياناتي</button>
          </div>
          <div className="dsk" style={{ display: "flex" }}>{ctas}</div>
        </div>

        {tab === "files" && (
          pkgs === null ? <p className="mut">لحظة…</p> : pkgs.length === 0 ? (
            <div className="vc cd" style={{ padding: 36, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
              <span className="icn"><Icon name="folder" /></span>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>ما عندك ملفات بعد</h2>
              <p className="mut" style={{ margin: 0 }}>ابدأ سيرتك، أو ألصق إعلان وظيفة وجهّز سيرة ورسالة على مقاسها.</p>
              {ctas}
            </div>
          ) : (
            <div className="g2">
              {pkgs.map((p) => {
                const ready = p.status === "ready";
                const open = ready ? `/result/${p.id}` : `/review/${p.id}`;
                const isNew = p.id === savedId || Date.now() - new Date(p.created_at).getTime() < 864e5;
                return (
                  <article key={p.id} className="vc cd hov" style={{ padding: 20, display: "flex", gap: 16, position: "relative" }}>
                    <Link href={open} aria-label={`فتح ${pkgTitle(p)}`}><CvThumb pkg={p} w={92} /></Link>
                    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        {p.ats != null && <span className="chip gold">{p.ats}%</span>}
                        {isNew && <span className="chip ok">جديد</span>}
                        {!ready && <span className="chip warn">مسودة</span>}
                      </div>
                      <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pkgTitle(p)}</h3>
                      <small className="mut">حُفظت {new Date(p.updated_at).toLocaleDateString("ar-SA-u-nu-latn", { day: "numeric", month: "long" })}</small>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        <span className="chip">السيرة</span>{p.job_ad && <span className="chip">الرسالة</span>}<span className="chip">العربية</span><span className="chip">English</span>
                      </div>
                      <div className="dsk" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                        <Link className="bt b1 sg" href={open}>{ready ? "فتح وتعديل" : "أكمل المراجعة"}</Link>
                        {ready && <button className="bt b3 sg" onClick={() => setDl(p)}>تحميل</button>}
                        <Link className="bt b3 sg" href="/start/ad">استخدمها لإعلان جديد</Link>
                        <button className="lk" style={{ color: "var(--mut)" }} onClick={() => remove(p)}>حذف</button>
                      </div>
                      <div className="mob" style={{ gap: 8, marginTop: 4 }}>
                        <Link className="bt b1 sg" style={{ flex: 1 }} href={open}>فتح</Link>
                        <button className="bt ib" aria-label="خيارات أخرى" aria-expanded={menu === p.id} onClick={() => setMenu(menu === p.id ? null : p.id)}>⋯</button>
                      </div>
                    </div>
                    {menu === p.id && (
                      <div role="menu" className="vc" style={{ position: "absolute", insetInlineEnd: 16, bottom: 64, zIndex: 5, padding: 8, display: "flex", flexDirection: "column", minWidth: 200, animation: "fade .2s both" }}>
                        {ready && <button role="menuitem" className="bt b3 sg" style={{ justifyContent: "flex-start", background: "transparent" }} onClick={() => { setDl(p); setMenu(null); }}>تحميل</button>}
                        <Link role="menuitem" className="bt b3 sg" style={{ justifyContent: "flex-start", background: "transparent" }} href="/start/ad">استخدمها لإعلان جديد</Link>
                        <button role="menuitem" className="bt b3 sg" style={{ justifyContent: "flex-start", background: "transparent", color: "#E5867A" }} onClick={() => remove(p)}>حذف</button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )
        )}

        {tab === "data" && (
          <>
            <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>هذه بياناتك المحفوظة بالعربية والإنجليزية. أي تعديل هنا يُستخدم في سيرك القادمة، ولا يغيّر الملفات التي حمّلتها سابقاً.</p>
            <div className="g2">
              {DATA.map((d) => (
                <div key={d.t} className="vc cd" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <b style={{ fontWeight: 600 }}>{d.t}</b><span className="chip">{d.n}</span>
                  </div>
                  <small className="mut" style={{ lineHeight: 1.7, minHeight: 22 }}>{d.preview || "لا يوجد بعد"}</small>
                  <Link className="lk" href="/start/cv" style={{ alignSelf: "flex-start", display: "flex", alignItems: "center" }}>{d.n ? "تعديل" : "إضافة"}</Link>
                </div>
              ))}
            </div>

            <section id="account" className="vc cd" style={{ padding: 8, display: "flex", flexDirection: "column", scrollMarginTop: 90 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, padding: "16px 18px 8px" }}>الحساب والإعدادات</h2>
              {!inst.installed && (
                <Row title="تثبيت التطبيق على جوالك" sub="افتح أثر من أيقونته، بدون متجر وبدون تحميل">
                  <button className="bt b1 sg" onClick={async () => { if (inst.canPrompt) { await inst.prompt(); } else setModal("ios"); }}>تثبيت</button>
                </Row>
              )}
              <Row title="المظهر" sub={`${theme === "light" ? "الوضع الفاتح" : "الوضع الداكن"} · يتبع جهازك حتى تغيّره`}>
                <button className="bt b3 sg" onClick={toggleTheme}>{theme === "light" ? "التبديل إلى الداكن" : "التبديل إلى الفاتح"}</button>
              </Row>
              <Row title="البريد وكلمة المرور" sub={email}><button className="bt b3 sg" onClick={() => setModal("password")}>تغيير كلمة المرور</button></Row>
              <Row title="الخصوصية والبيانات" sub="نزّل نسخة من بياناتك، أو احذف حسابك وكل ملفاته"><button className="bt b3 sg" onClick={() => setModal("privacy")}>إدارة</button></Row>
              <form action="/auth/signout" method="post" style={{ padding: "8px 18px 16px" }}><button className="lk" style={{ color: "#E5867A" }}>تسجيل الخروج</button></form>
            </section>

            <section className="vc cd" style={{ padding: 24, display: "flex", gap: 14, alignItems: "flex-start", opacity: 0.85 }}>
              <span className="icn"><Icon name="star" /></span>
              <div><b style={{ fontWeight: 600 }}>البورتفوليو · قريباً</b><p className="mut" style={{ margin: "4px 0 0", lineHeight: 1.7 }}>روابطك ومشاريعك وملفاتها محفوظة هنا، وستكون جاهزة لبناء بورتفوليو يبرز شخصيتك.</p></div>
            </section>
          </>
        )}
      </main>

      <TabBar active={tab === "data" ? "me" : "files"} loggedIn />

      {dl && <Download pkg={dl} onClose={() => setDl(null)} onDone={() => { if (!dl.downloaded) updatePkg(dl.id, { downloaded: true }).catch(() => {}); }} goProfile={() => setDl(null)} />}
      {modal === "personal" && <PersonalModal cv={cv} onClose={() => setModal(null)} onSave={(n) => { setCv(n); setModal(null); setToast("حُفظ ملفك."); }} />}
      {modal === "link" && <LinkModal onClose={() => setModal(null)} onSave={(l) => { setCv({ ...cv, links: [...cv.links, { ...l, inCv: false }] }); setModal(null); }} />}
      {modal === "password" && <PasswordModal onClose={() => setModal(null)} onDone={() => { setModal(null); setToast("تم تغيير كلمة المرور."); }} />}
      {modal === "privacy" && <PrivacyModal cv={cv} pkgs={pkgs || []} onClose={() => setModal(null)} />}
      {modal === "ios" && (
        <Modal title="ثبّت أثر على شاشتك" onClose={() => setModal(null)}>
          <ol style={{ margin: 0, paddingInlineStart: 20, lineHeight: 2 }}>
            <li>افتح أثر في Safari على iPhone، أو Chrome على Android.</li>
            <li>اضغط زر المشاركة <Icon name="up" size={16} /> أو قائمة المتصفح.</li>
            <li>اختر «إضافة إلى الشاشة الرئيسية».</li>
          </ol>
        </Modal>
      )}
      {toast && <Toast msg={toast} onDone={() => setToast("")} />}
    </>
  );
}

function Row({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 18px", borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
      <div style={{ flex: 1, minWidth: 180 }}><b style={{ fontWeight: 600 }}>{title}</b><div className="mut ltr-auto" style={{ fontSize: 13.5 }}>{sub}</div></div>
      {children}
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}><h2 style={{ margin: 0, fontSize: 21, fontWeight: 600, flex: 1 }}>{title}</h2><button className="bt ib" aria-label="إغلاق" onClick={onClose}><Icon name="x" size={20} /></button></div>
        {children}
      </div>
    </div>
  );
}

function PersonalModal({ cv, onClose, onSave }: { cv: CvData; onClose: () => void; onSave: (c: CvData) => void }) {
  const [p, setP] = useState(cv.personal);
  const [links, setLinks] = useState(cv.links);
  const f = (label: string, v: string, on: (x: string) => void, ltr = false) => <label className="lb">{label}<input className={`fd${ltr ? " ltr" : ""}`} value={v} onChange={(e) => on(e.target.value)} dir={ltr ? "ltr" : undefined} /></label>;
  return (
    <Modal title="تعديل الملف" onClose={onClose}>
      <div className="g2">
        {f("الاسم بالعربية", p.name.ar, (x) => setP({ ...p, name: { ...p.name, ar: x } }))}
        {f("Name in English", p.name.en, (x) => setP({ ...p, name: { ...p.name, en: x } }), true)}
        {f("المسمى بالعربية", p.title.ar, (x) => setP({ ...p, title: { ...p.title, ar: x } }))}
        {f("Title in English", p.title.en, (x) => setP({ ...p, title: { ...p.title, en: x } }), true)}
        {f("المدينة", p.city.ar, (x) => setP({ ...p, city: { ...p.city, ar: x } }))}
        {f("City", p.city.en, (x) => setP({ ...p, city: { ...p.city, en: x } }), true)}
        {f("البريد الإلكتروني", p.email, (x) => setP({ ...p, email: x }), true)}
        {f("رقم الجوال", p.phone, (x) => setP({ ...p, phone: x }), true)}
        <div className="wd">{f("LinkedIn", p.linkedin, (x) => setP({ ...p, linkedin: x }), true)}</div>
      </div>
      {links.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <small className="mut">روابطك · رابط واحد يظهر في السيرة مع LinkedIn</small>
          {links.map((l, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ flex: 1 }}>{l.name}</span>
              <button className="bt sg" aria-pressed={l.inCv} onClick={() => setLinks(links.map((x, j) => ({ ...x, inCv: j === i ? !x.inCv : false })))} style={{ background: l.inCv ? "var(--on)" : "var(--seg)", color: l.inCv ? "var(--onf)" : "var(--mut)" }}>{l.inCv ? "✓ في السيرة" : "في السيرة"}</button>
              <button className="bt ib" aria-label={`حذف ${l.name}`} onClick={() => setLinks(links.filter((_, j) => j !== i))}><Icon name="trash" size={18} /></button>
            </div>
          ))}
        </div>
      )}
      <button className="bt b1" onClick={() => onSave({ ...cv, personal: p, links })}>حفظ</button>
    </Modal>
  );
}

function LinkModal({ onClose, onSave }: { onClose: () => void; onSave: (l: { name: string; url: string }) => void }) {
  const [n, setN] = useState(""); const [u, setU] = useState("");
  return (
    <Modal title="أضف رابطاً" onClose={onClose}>
      <label className="lb">اسم الرابط<input className="fd" value={n} onChange={(e) => setN(e.target.value)} placeholder="مثل: أعمالي" /></label>
      <label className="lb">الرابط<input className="fd ltr" type="url" value={u} onChange={(e) => setU(e.target.value)} placeholder="https://" /></label>
      <button className="bt b1" disabled={!n.trim() || !u.trim()} onClick={() => onSave({ name: n.trim(), url: u.trim() })}>اعتماد الرابط</button>
    </Modal>
  );
}

function PasswordModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [a, setA] = useState(""); const [b, setB] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  return (
    <Modal title="تغيير كلمة المرور" onClose={onClose}>
      <label className="lb">كلمة المرور الجديدة<input className="fd ltr" type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} /></label>
      <label className="lb">تأكيد كلمة المرور<input className="fd ltr" type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} /></label>
      {err && <p role="alert" style={{ margin: 0, color: "#E5867A" }}>{err}</p>}
      <button className="bt b1" disabled={busy} onClick={async () => {
        if (a.length < 8) return setErr("8 أحرف على الأقل."); if (a !== b) return setErr("كلمتا المرور غير متطابقتين.");
        setBusy(true); const { error } = await createClient().auth.updateUser({ password: a }); setBusy(false);
        if (error) setErr("تعذّر التغيير. سجّل الدخول من جديد ثم أعد المحاولة."); else onDone();
      }}>حفظ</button>
    </Modal>
  );
}

function PrivacyModal({ cv, pkgs, onClose }: { cv: CvData; pkgs: Pkg[]; onClose: () => void }) {
  const [sure, setSure] = useState(""); const [busy, setBusy] = useState(false);
  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ profile: cv, packages: pkgs }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "athar-data.json"; a.click();
  };
  const wipe = async () => {
    setBusy(true);
    const sb = createClient();
    await sb.from("packages").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    const u = (await sb.auth.getUser()).data.user;
    if (u) {
      const { data } = await sb.storage.from("uploads").list(u.id);
      if (data?.length) await sb.storage.from("uploads").remove(data.map((f) => `${u.id}/${f.name}`));
      await sb.from("profiles").update({ cv: null, full_name: null }).eq("id", u.id);
    }
    await fetch("/auth/signout", { method: "POST" });
    location.href = "/";
  };
  return (
    <Modal title="الخصوصية والبيانات" onClose={onClose}>
      <button className="bt b3" onClick={exportJson}><Icon name="dl" size={18} />نزّل نسخة من بياناتك</button>
      <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
        <b style={{ fontWeight: 600, color: "#E5867A" }}>حذف كل بياناتك</b>
        <p className="mut" style={{ margin: 0, lineHeight: 1.7, fontSize: 14 }}>نحذف ملفاتك وسيرك ورسائلك وكل ما رفعته، ثم نسجّل خروجك. لا يمكن التراجع. اكتب «احذف» للتأكيد.</p>
        <input className="fd" value={sure} onChange={(e) => setSure(e.target.value)} aria-label="اكتب احذف للتأكيد" />
        <button className="bt" disabled={sure.trim() !== "احذف" || busy} onClick={wipe} style={{ background: "#7A2E3A", color: "#fff" }}>{busy ? "نحذف…" : "احذف بياناتي نهائياً"}</button>
      </div>
    </Modal>
  );
}

