"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AuthPanel from "./AuthPanel";
import Splash from "./Splash";
import { CvThumb } from "./Docs";
import { Icon, Lockup, Mark, TabBar, ThemeToggle } from "./ui";
import type { Pkg } from "@/lib/types";
import { avatarUrl, getProfile, listPkgs } from "@/lib/db";
import { Toast } from "./ui";

const STEPS = [
  { n: "01", icon: "up", t: "ارفع سيرتك أو عبّئها", d: "ارفع ملف PDF أو Word، أو عبّئ النموذج الذكي خطوة بخطوة. يرتب الذكاء الاصطناعي بياناتك وتراجعها قبل المتابعة." },
  { n: "02", icon: "mail", t: "أضف إعلان الوظيفة", d: "ألصق نص الإعلان أو ارفع صورته، مع اسم الجهة والمسمى إن أردت. بدون إعلان؟ نحسّن سيرتك بشكل عام." },
  { n: "03", icon: "chat", t: "عدّل بالمحادثة وحمّل", d: "السيرة والرسالة في تابين، اكتب تعديلك تحت الملف ويظهر أمامك فوراً، ثم حمّلهما PDF أو Word." },
];
const FEATS = [
  { icon: "ats", t: "سيرة متوافقة مع ATS", d: "ترتيب وكلمات مفتاحية تقرؤها أنظمة فرز المتقدمين." },
  { icon: "mail", t: "رسالة تغطية من الإعلان", d: "مكتوبة للجهة والمسمى الوظيفي، لا قالب عام." },
  { icon: "chat", t: "تعديل بالمحادثة", d: "اكتب ما تريد تغييره، ويتحدّث الملف أمامك." },
  { icon: "dl", t: "PDF أو Word", d: "حمّل السيرة والرسالة معاً بالصيغة التي تحتاجها." },
];

export default function Home({ loggedIn, demo, firstName: fn0, pkgs: pk0, avatar: av0 }: { loggedIn: boolean; demo: boolean; firstName: string; pkgs: Pkg[]; avatar: string | null }) {
  // في الحساب التجريبي تأتي البيانات من ذاكرة المتصفح لا من الخادم
  const [firstName, setFirstName] = useState(fn0);
  const [pkgs, setPkgs] = useState(pk0);
  const [avatar, setAvatar] = useState(av0);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    if (demo) {
      getProfile().then(async (p) => { setFirstName((p?.full_name || "").split(/\s+/)[0] || ""); setAvatar(await avatarUrl(p)); });
      listPkgs().then((l) => setPkgs(l.slice(0, 3))).catch(() => {});
    }
    if (new URLSearchParams(location.search).get("demo") === "ended") { setEnded(true); history.replaceState(null, "", "/"); }
  }, [demo]);
  const router = useRouter();
  const [auth, setAuth] = useState<{ next: string; initial: "login" | "signup" } | null>(null);
  // الزرّان الثابتان في الجوال يظهران فقط بعد أن يتجاوز المستخدم زرَّي البطل
  const heroCta = useRef<HTMLDivElement>(null);
  const [dock, setDock] = useState(false);
  useEffect(() => {
    const el = heroCta.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setDock(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const open = (path: "ad" | "cv") => {
    if (loggedIn) router.push(`/start/${path}`);
    else setAuth({ next: `/start/${path}`, initial: "signup" });
  };

  const Ctas = ({ center = false }: { center?: boolean }) => (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: center ? "center" : undefined }}>
      <button className="bt b1" onClick={() => open("cv")}>ابدأ سيرتي</button>
      <button className="bt b2" onClick={() => open("ad")}>عندي إعلان</button>
    </div>
  );

  return (
    <>
      {!loggedIn && <Splash />}
      <header className="top">
        <div className="wrap">
          <Lockup />
          {!loggedIn && (
            <nav className="dsk" aria-label="أقسام الصفحة" style={{ gap: 28, fontSize: 15 }}>
              <a href="#how" style={{ color: "var(--mut)", textDecoration: "none" }}>كيف يعمل</a>
              <a href="#paths" style={{ color: "var(--mut)", textDecoration: "none" }}>اختر طريقك</a>
              <a href="#features" style={{ color: "var(--mut)", textDecoration: "none" }}>المزايا</a>
            </nav>
          )}
          {loggedIn && (
            <nav className="dsk" aria-label="التنقل" style={{ gap: 26, fontSize: 15 }}>
              <Link href="/" aria-current="page" style={{ color: "var(--fg)", fontWeight: 600, textDecoration: "none", borderBottom: "2px solid #C9A24B", paddingBottom: 4 }}>الرئيسية</Link>
              <Link href="/profile" style={{ color: "var(--mut)", textDecoration: "none", paddingBottom: 4 }}>ملفاتي</Link>
            </nav>
          )}
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <ThemeToggle />
            {loggedIn ? (
              <Link href="/profile?tab=data" className="bt ib avatar" aria-label="حسابي" style={{ borderRadius: "50%", fontWeight: 600, overflow: "hidden", padding: 0 }}>{avatar ? <img src={avatar} alt="" width={44} height={44} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : firstName.slice(0, 1) || <Icon name="user" />}</Link>
            ) : (
              <button className="bt b3 sg dsk" onClick={() => setAuth({ next: "/profile", initial: "login" })}>تسجيل الدخول</button>
            )}
          </div>
        </div>
      </header>

      <main className="has-tabs has-cta">
        {/* البطل */}
        <section className="wrap hero" style={{ display: "grid", gridTemplateColumns: "minmax(0,1.05fr) minmax(0,.95fr)", gap: 56, alignItems: "center", padding: "80px 24px 96px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 22, animation: "up .6s .1s both" }}>
            {loggedIn ? (
              <>
                <span className="chip gold" style={{ alignSelf: "flex-start" }}>أهلاً بعودتك{firstName ? `، ${firstName}` : ""}</span>
                <h1 style={{ margin: 0, fontSize: "clamp(32px,5vw,52px)", lineHeight: 1.25, fontWeight: 600 }}>اترك أثرك في وظيفتك القادمة</h1>
                <p className="mut" style={{ margin: 0, fontSize: 18, lineHeight: 1.85, maxWidth: 560 }}>بياناتك محفوظة. ألصق إعلاناً جديداً أو حدّث سيرتك، ونعبّئ النموذج من ملفك تلقائياً.</p>
              </>
            ) : (
              <>
                <span className="chip" style={{ alignSelf: "flex-start" }}>سيرة ورسالة تغطية بالذكاء الاصطناعي</span>
                <h1 style={{ margin: 0, fontSize: "clamp(32px,5vw,54px)", lineHeight: 1.25, fontWeight: 600 }}>اترك أثرك في كل وظيفة تتقدم لها</h1>
                <p className="mut" style={{ margin: 0, fontSize: 18, lineHeight: 1.85, maxWidth: 560 }}>ارفع سيرتك أو ألصق إعلان الوظيفة، ويجهز لك أثر سيرة متوافقة مع ATS ورسالة تغطية على مقاس الوظيفة، تعدّلهما بالمحادثة وتحمّلهما PDF أو Word.</p>
              </>
            )}
            <div ref={heroCta}><Ctas /></div>
            <small className="mut" style={{ fontSize: 13.5 }}>ابدأ سيرتي: بدون إعلان · عندي إعلان: سيرة ورسالة لوظيفة محددة</small>
          </div>

          {loggedIn && pkgs.length > 0 ? (
            <div className="vc cd" style={{ padding: 26, display: "flex", flexDirection: "column", gap: 14, animation: "up .6s .25s both" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>آخر ملفاتك</h2>
                <Link href="/profile" className="lk" style={{ display: "flex", alignItems: "center" }}>عرض الكل</Link>
              </div>
              {pkgs.slice(0, 3).map((p) => (
                <Link key={p.id} href={p.status === "ready" ? `/result/${p.id}` : `/review/${p.id}`} className="vc hov" style={{ display: "flex", gap: 14, alignItems: "center", padding: 12, borderRadius: 18, color: "var(--fg)", textDecoration: "none", boxShadow: "none", background: "var(--seg)" }}>
                  <CvThumb pkg={p} w={54} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ fontWeight: 600, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pkgTitle(p)}</b>
                    <small className="mut">{p.status === "ready" ? "جاهز" : "مسودة · أكمل المراجعة"} · {new Date(p.updated_at).toLocaleDateString("ar-SA-u-nu-latn")}</small>
                  </span>
                  {p.ats != null && <span className="chip gold">{p.ats}%</span>}
                </Link>
              ))}
            </div>
          ) : (
            <HeroVisual />
          )}
        </section>

        {/* كيف يعمل */}
        <section id="how" style={{ padding: "96px 0", borderTop: "1px solid var(--line)" }}>
          <div className="wrap" style={{ display: "flex", flexDirection: "column", gap: 40 }}>
            <div className="rv" style={{ textAlign: "center" }}>
              <span className="chip">تعليمات الاستخدام</span>
              <h2 style={{ margin: "14px 0 0", fontSize: "clamp(26px,3.6vw,38px)", fontWeight: 600 }}>ثلاث خطوات، وسيرتك جاهزة</h2>
            </div>
            <div className="g3">
              {STEPS.map((s) => (
                <div key={s.n} className="vc cd hov rv" style={{ padding: 28, display: "flex", flexDirection: "column", gap: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span className="icn"><Icon name={s.icon} /></span>
                    <span style={{ fontSize: 30, fontWeight: 600, color: "var(--mut)", opacity: 0.5, direction: "ltr" }}>{s.n}</span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>{s.t}</h3>
                  <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>{s.d}</p>
                </div>
              ))}
            </div>
            <div className="rv" style={{ display: "flex", justifyContent: "center" }}><Ctas center /></div>
          </div>
        </section>

        {/* اختر طريقك */}
        <section id="paths" style={{ padding: "96px 0", borderTop: "1px solid var(--line)" }}>
          <div className="wrap" style={{ display: "flex", flexDirection: "column", gap: 40 }}>
            <div className="rv" style={{ textAlign: "center" }}>
              <span className="chip">اختر طريقك</span>
              <h2 style={{ margin: "14px 0 0", fontSize: "clamp(26px,3.6vw,38px)", fontWeight: 600 }}>من سيرتك، أو من إعلان الوظيفة</h2>
            </div>
            <div className="g2" style={{ gap: 20 }}>
              <div className="vc cd hov rv" style={{ padding: 32, display: "flex", flexDirection: "column", gap: 16 }}>
                <span className="icn"><Icon name="doc" /></span>
                <h3 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>ابدأ سيرتي</h3>
                <p className="mut" style={{ margin: 0, lineHeight: 1.8, flex: 1 }}>ما عندك إعلان الآن؟ ارفع سيرتك أو ابنها خطوة بخطوة، ونرتبها لتكون متوافقة مع ATS وجاهزة لأي فرصة. خانة الإعلان اختيارية.</p>
                <button className="bt b2" style={{ alignSelf: "flex-start" }} onClick={() => open("cv")}>ابدأ سيرتي</button>
              </div>
              <div className="vel cd hov rv" style={{ padding: 32, display: "flex", flexDirection: "column", gap: 16 }}>
                <span className="icn" style={{ background: "rgba(255,255,255,.12)" }}><Icon name="mail" /></span>
                <h3 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>عندي إعلان</h3>
                <p className="mut" style={{ margin: 0, lineHeight: 1.8, flex: 1 }}>ألصق نص الإعلان أو ارفع صورته، ونفصّل لك سيرة ورسالة تغطية على مقاس الوظيفة والجهة.</p>
                <button className="bt b1" style={{ alignSelf: "flex-start" }} onClick={() => open("ad")}>عندي إعلان</button>
              </div>
            </div>
          </div>
        </section>

        {/* المزايا */}
        <section id="features" style={{ padding: "96px 0", borderTop: "1px solid var(--line)" }}>
          <div className="wrap" style={{ display: "flex", flexDirection: "column", gap: 40 }}>
            <div className="rv" style={{ textAlign: "center" }}>
              <span className="chip">المزايا</span>
              <h2 style={{ margin: "14px 0 0", fontSize: "clamp(26px,3.6vw,38px)", fontWeight: 600 }}>كل ما تحتاجه للتقديم، في مكان واحد</h2>
            </div>
            <div className="g4">
              {FEATS.map((f) => (
                <div key={f.t} className="vc cd hov rv" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
                  <span className="icn"><Icon name={f.icon} /></span>
                  <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{f.t}</h3>
                  <p className="mut" style={{ margin: 0, lineHeight: 1.75, fontSize: 15 }}>{f.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* الدعوة الأخيرة */}
        <section style={{ padding: "40px 0 96px" }}>
          <div className="wrap">
            <div className="vel cd rv" style={{ padding: "56px 32px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
              <h2 style={{ margin: 0, fontSize: "clamp(26px,3.6vw,38px)", fontWeight: 600 }}>جاهز لتترك أثرك؟</h2>
              <p className="mut" style={{ margin: 0, fontSize: 17 }}>دقائق تفصلك عن سيرة ورسالة تليقان بالوظيفة.</p>
              <Ctas center />
            </div>
          </div>
        </section>

        <footer style={{ borderTop: "1px solid var(--line)", padding: "40px 0" }}>
          <div className="wrap" style={{ display: "flex", flexWrap: "wrap", gap: 24, justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Lockup />
              <small className="mut">نتتبع أثر الفرصة، ونبرز أثر إمكانياتك.</small>
            </div>
            <Ctas />
            <div className="mut" style={{ display: "flex", gap: 20, fontSize: 14, flexWrap: "wrap" }}>
              <Link href="/privacy" style={{ color: "inherit" }}>الخصوصية</Link><Link href="/terms" style={{ color: "inherit" }}>الشروط</Link><a href="mailto:hello@athar.app" style={{ color: "inherit" }}>تواصل معنا</a><span>© 2026 أثر | ATHAR</span>
            </div>
          </div>
        </footer>
      </main>

      {/* أزرار ثابتة في الجوال */}
      <div className={`mob mob-cta${dock ? " show" : ""}`} aria-hidden={!dock}>
        <button className="bt b1" tabIndex={dock ? 0 : -1} onClick={() => open("cv")} style={{ flex: 1 }}>ابدأ سيرتي</button>
        <button className="bt b2" tabIndex={dock ? 0 : -1} onClick={() => open("ad")} style={{ flex: 1, background: "var(--bg)" }}>عندي إعلان</button>
      </div>
      <TabBar active="home" loggedIn={loggedIn} onGuest={() => setAuth({ next: "/profile", initial: "login" })} />

      {ended && <Toast msg="انتهت الجلسة التجريبية، وحُذفت كل بياناتها." onDone={() => setEnded(false)} />}
      {auth && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="الدخول" onClick={(e) => e.target === e.currentTarget && setAuth(null)}>
          <div className="modal"><AuthPanel next={auth.next} initial={auth.initial} onClose={() => setAuth(null)} /></div>
        </div>
      )}
    </>
  );
}

export function pkgTitle(p: Pkg) {
  const a = p.job_ad;
  if (a && (a.title || a.org)) return [a.title, a.org].filter(Boolean).join(" · ");
  return p.cv.personal.title.ar || p.cv.personal.title.en || "سيرة عامة";
}

function HeroVisual() {
  return (
    <div aria-hidden="true" style={{ position: "relative", minHeight: 440, animation: "up .7s .25s both" }}>
      <div className="vel" style={{ position: "absolute", inset: "0 40px 40px 0", borderRadius: 30, padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ width: 220, display: "grid", gridTemplateColumns: "1fr 1fr", background: "rgba(255,255,255,.08)", borderRadius: 14, padding: 4, fontSize: 14, fontWeight: 600, textAlign: "center" }}>
          <span style={{ background: "#F7F3E9", color: "#0A1A33", borderRadius: 11, padding: "10px 0" }}>السيرة</span><span style={{ padding: "10px 0", opacity: 0.7 }}>الرسالة</span>
        </div>
        <div style={{ background: "#F7F3E9", color: "#0A1A33", borderRadius: 8, padding: 22, flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}><b style={{ fontSize: 18 }}>[اسمك]</b><span className="chip gold">مخصصة للإعلان</span></div>
          <span style={{ fontSize: 13, opacity: 0.7 }}>[المسمى المطلوب]</span>
          {[90, 76, 84, 60, 72, 50].map((w, i) => <span key={i} style={{ height: 7, borderRadius: 4, width: `${w}%`, background: i % 3 === 0 ? "#143266" : "#d9d2c2", opacity: i % 3 === 0 ? 0.85 : 1 }} />)}
        </div>
        <div style={{ background: "rgba(255,255,255,.1)", borderRadius: 16, padding: "12px 16px", fontSize: 14 }}>اجعل الملخص أقصر وأبرز خبرتي في الإدارة…</div>
      </div>
      <div className="vc" style={{ position: "absolute", left: 0, bottom: 0, padding: "16px 20px", borderRadius: 20, display: "flex", alignItems: "center", gap: 12 }}>
        <Mark size={30} />
        <div><b style={{ fontSize: 24, color: "#C9A24B" }}>92%</b><div className="mut" style={{ fontSize: 12.5 }}>توافق ATS · مثال توضيحي</div></div>
      </div>
    </div>
  );
}
