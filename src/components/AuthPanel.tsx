"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Icon, Mark } from "./ui";
import * as demo from "@/lib/demo";

export type View = "login" | "signup" | "verify" | "forgot" | "otp" | "newpass" | "done" | "demo";

const NEXT_LABEL: Record<string, string> = {
  "/start/ad": "تجهيز ملفك من الإعلان",
  "/start/cv": "بناء سيرتك",
  "/profile": "ملفاتك",
};

function arError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "البريد أو كلمة المرور غير صحيحة.";
  if (m.includes("already registered")) return "هذا البريد مسجّل من قبل. سجّل الدخول بدلاً من ذلك.";
  if (m.includes("banned_email") || m.includes("database error saving new user")) return "هذا البريد محظور من التسجيل في أثر بسبب مخالفة شروط الاستخدام.";
  if (m.includes("password should be")) return "كلمة المرور قصيرة. استخدم 8 أحرف على الأقل.";
  if (m.includes("token has expired") || m.includes("invalid")) return "الرمز غير صحيح أو انتهت صلاحيته.";
  if (m.includes("rate limit")) return "محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.";
  if (m.includes("email not confirmed")) return "البريد غير مؤكّد بعد. افتح رسالة التأكيد في بريدك.";
  return "حدث خطأ غير متوقع. أعد المحاولة.";
}

export default function AuthPanel({ next = "/profile", initial = "login", onClose }: { next?: string; initial?: View; onClose?: () => void }) {
  const router = useRouter();
  const sb = createClient();
  const [view, setView] = useState<View>(initial);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [sent, setSent] = useState(false);

  const nextKey = Object.keys(NEXT_LABEL).find((k) => next.startsWith(k));
  const go = () => { router.replace(next); router.refresh(); };

  async function run(fn: () => Promise<void>) {
    setErr(""); setBusy(true);
    try { await fn(); } catch (e) { setErr(arError((e as Error).message || "")); } finally { setBusy(false); }
  }

  const login = () => run(async () => {
    const { error } = await sb.auth.signInWithPassword({ email, password: pass });
    if (error) throw error;
    go();
  });

  const signup = () => run(async () => {
    if (pass.length < 8) throw new Error("password should be");
    const { data: banned } = await sb.rpc("is_email_banned", { p_email: email });
    if (banned) throw new Error("banned_email");
    const { data, error } = await sb.auth.signUp({ email, password: pass, options: { data: { full_name: name }, emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    if (error) throw error;
    if (data.session) go(); else { setSent(false); setView("verify"); }
  });

  const resetUrl = () => `${location.origin}/auth/callback?next=${encodeURIComponent("/auth?view=newpass")}`;
  const forgot = () => run(async () => {
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: resetUrl() });
    if (error) throw error;
    setSent(false); setView("otp");
  });

  const newPass = () => run(async () => {
    if (pass.length < 8) throw new Error("password should be");
    if (pass !== pass2) { setErr("كلمتا المرور غير متطابقتين."); return; }
    const { error } = await sb.auth.updateUser({ password: pass });
    if (error) throw error;
    setView("done");
  });

  const oauth = (provider: "google" | "apple") => run(async () => {
    const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    if (error) throw error;
  });

  const resend = (type: "signup" | "recovery") => run(async () => {
    if (type === "signup") { const { error } = await sb.auth.resend({ type: "signup", email }); if (error) throw error; }
    else { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: resetUrl() }); if (error) throw error; }
    setSent(true);
  });

  const demoLogin = () => run(async () => {
    const r = await fetch("/api/demo/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user: email, pass }) });
    if (!r.ok) { setErr("اسم المستخدم أو كلمة المرور غير صحيحة."); return; }
    demo.seed();
    location.href = next.startsWith("/start") ? next : "/profile";
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    ({ login, signup, verify: () => setView("login"), forgot, otp: () => setView("login"), newpass: newPass, done: go, demo: demoLogin } as Record<View, () => void>)[view]();
  };

  const head = (title: string, sub: string, back?: View) => (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
      {back && <button type="button" className="bt ib" aria-label="رجوع" onClick={() => { setErr(""); setView(back); }}><Icon name="back" size={20} /></button>}
      <div style={{ flex: 1 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{title}</h1>
        <p className="mut" style={{ margin: "6px 0 0", fontSize: 15, lineHeight: 1.7 }}>{sub}</p>
      </div>
      {onClose && <button type="button" className="bt ib" aria-label="إغلاق" onClick={onClose}><Icon name="x" size={20} /></button>}
    </div>
  );

  const emailField = (
    <label className="lb">البريد الإلكتروني
      <input className="fd ltr" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@email.com" />
    </label>
  );
  const passField = (label: string, val: string, set: (v: string) => void, ac: string) => (
    <label className="lb">{label}
      <span style={{ position: "relative", display: "block" }}>
        <input className="fd ltr" type={showPass ? "text" : "password"} required minLength={view === "login" ? 1 : 8} autoComplete={ac} value={val} onChange={(e) => set(e.target.value)} style={{ width: "100%", paddingInlineEnd: 52 }} />
        <button type="button" className="lk" onClick={() => setShowPass((s) => !s)} aria-label={showPass ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} style={{ position: "absolute", insetInlineEnd: 12, top: 0, bottom: 0, color: "var(--mut)" }}><Icon name="eye" size={20} /></button>
      </span>
    </label>
  );
  const primary = (label: string) => (
    <button className="bt b1" type="submit" disabled={busy} style={{ width: "100%" }}>{busy ? "لحظة…" : label}</button>
  );

  return (
    <form onSubmit={submit} noValidate={false} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {(view === "login" || view === "signup") && (
        <>
          {head(view === "login" ? "أهلاً بعودتك" : "أنشئ حسابك", view === "login" ? "سجّل الدخول لتكمل وتحفظ ملفاتك." : "حساب واحد يحفظ سيرتك ورسائلك ويحدّثها متى احتجت.")}
          {nextKey && <span className="chip ok" style={{ alignSelf: "flex-start" }}>بعدها تكمل إلى: {NEXT_LABEL[nextKey]}</span>}
          <div className="seg" role="tablist" aria-label="نوع الدخول">
            <button type="button" role="tab" aria-selected={view === "login"} onClick={() => { setErr(""); setView("login"); }}>تسجيل الدخول</button>
            <button type="button" role="tab" aria-selected={view === "signup"} onClick={() => { setErr(""); setView("signup"); }}>حساب جديد</button>
          </div>
          <div className="g2" style={{ gap: 10 }}>
            <button type="button" className="bt b3" onClick={() => oauth("google")} disabled={busy}>
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              Google
            </button>
            <button type="button" className="bt b3" onClick={() => oauth("apple")} disabled={busy}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9s-2-.9-3.4-.9C5.9 6.8 4 8 3 9.9c-2 3.5-.5 8.7 1.4 11.5 1 1.4 2.1 2.9 3.6 2.9 1.4-.1 2-.9 3.7-.9s2.2.9 3.7.9c1.5 0 2.5-1.4 3.4-2.8 1.1-1.6 1.5-3.1 1.5-3.2 0 0-2.9-1.1-2.9-4.7zM13.8 4.9c.8-.9 1.3-2.2 1.2-3.5-1.1 0-2.5.7-3.3 1.7-.7.8-1.4 2.1-1.2 3.4 1.3.1 2.5-.7 3.3-1.6z"/></svg>
              Apple
            </button>
          </div>
          <div className="mut" style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 13 }}><span style={{ flex: 1, height: 1, background: "var(--line)" }} />أو بالبريد<span style={{ flex: 1, height: 1, background: "var(--line)" }} /></div>
          {view === "signup" && (
            <label className="lb">الاسم
              <input className="fd" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="اسمك كما تريده في السيرة" />
            </label>
          )}
          {emailField}
          {passField("كلمة المرور", pass, setPass, view === "login" ? "current-password" : "new-password")}
          {view === "login" && <button type="button" className="lk" style={{ alignSelf: "flex-start", minHeight: 0 }} onClick={() => { setErr(""); setView("forgot"); }}>نسيت كلمة المرور؟</button>}
          {view === "signup" && <small className="mut" style={{ fontSize: 13, marginTop: -8 }}>8 أحرف على الأقل.</small>}
          {err && <p role="alert" style={{ margin: 0, color: "#E5867A", fontSize: 14 }}>{err}</p>}
          {primary(view === "login" ? "دخول" : "إنشاء الحساب")}
          {view === "signup" && <p className="mut" style={{ margin: 0, fontSize: 12.5, textAlign: "center" }}>بإنشاء الحساب توافق على <a href="/terms" target="_blank" style={{ color: "inherit" }}>الشروط</a> و<a href="/privacy" target="_blank" style={{ color: "inherit" }}>سياسة الخصوصية</a>.</p>}
          <button type="button" className="bt b3" style={{ width: "100%", borderStyle: "dashed" }} onClick={() => { setErr(""); setEmail(""); setPass(""); setView("demo"); }}>
            <Icon name="eye" size={18} />جرّب بالحساب التجريبي
          </button>
        </>
      )}

      {view === "verify" && (
        <>
          {head("أكّد بريدك", "أرسلنا لك رابط التأكيد. افتحه من بريدك، ونكمل بك تلقائياً.", "signup")}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center", padding: "8px 0" }}>
            <span className="icn" style={{ width: 64, height: 64, borderRadius: 20, color: "#4FB3F6" }}><Icon name="mail" size={30} /></span>
            <b className="ltr" style={{ fontWeight: 600 }}>{email}</b>
            <small className="mut" style={{ lineHeight: 1.7 }}>ما وصلتك؟ تحقق من مجلد الرسائل غير المرغوبة، أو أعد الإرسال بعد دقيقة.</small>
          </div>
          {err && <p role="alert" style={{ margin: 0, color: "#E5867A", fontSize: 14 }}>{err}</p>}
          {sent && !err && <p role="status" style={{ margin: 0, color: "#4FB3F6", fontSize: 14, textAlign: "center" }}>أعدنا الإرسال.</p>}
          {primary("أكّدت بريدي، سجّل الدخول")}
          <button type="button" className="lk" onClick={() => resend("signup")} disabled={busy}>إعادة إرسال الرابط</button>
        </>
      )}

      {view === "forgot" && (
        <>
          {head("استعادة كلمة المرور", "أدخل بريدك ونرسل لك رابطاً لتعيين كلمة مرور جديدة.", "login")}
          {emailField}
          {err && <p role="alert" style={{ margin: 0, color: "#E5867A", fontSize: 14 }}>{err}</p>}
          {primary("أرسل الرابط")}
        </>
      )}

      {view === "otp" && (
        <>
          {head("افتح بريدك", "أرسلنا لك رابطاً لتعيين كلمة مرور جديدة. افتحه من هذا الجهاز.", "forgot")}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center", padding: "8px 0" }}>
            <span className="icn" style={{ width: 64, height: 64, borderRadius: 20, color: "#4FB3F6" }}><Icon name="mail" size={30} /></span>
            <b className="ltr" style={{ fontWeight: 600 }}>{email}</b>
            <small className="mut" style={{ lineHeight: 1.7 }}>ما وصلتك؟ تحقق من مجلد الرسائل غير المرغوبة، أو أعد الإرسال بعد دقيقة.</small>
          </div>
          {err && <p role="alert" style={{ margin: 0, color: "#E5867A", fontSize: 14 }}>{err}</p>}
          {sent && !err && <p role="status" style={{ margin: 0, color: "#4FB3F6", fontSize: 14, textAlign: "center" }}>أعدنا الإرسال.</p>}
          {primary("رجوع لتسجيل الدخول")}
          <button type="button" className="lk" onClick={() => resend("recovery")} disabled={busy}>إعادة إرسال الرابط</button>
        </>
      )}

      {view === "newpass" && (
        <>
          {head("كلمة مرور جديدة", "اختر كلمة مرور قوية لا تستخدمها في مكان آخر.")}
          {passField("كلمة المرور الجديدة", pass, setPass, "new-password")}
          {passField("تأكيد كلمة المرور", pass2, setPass2, "new-password")}
          {err && <p role="alert" style={{ margin: 0, color: "#E5867A", fontSize: 14 }}>{err}</p>}
          {primary("حفظ")}
        </>
      )}

      {view === "done" && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center", padding: "12px 0" }}>
          <span style={{ width: 72, height: 72, borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(79,179,246,.16)", color: "#4FB3F6", animation: "pop .5s both" }}><Icon name="check" size={34} stroke={2.4} /></span>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>تم تغيير كلمة المرور</h1>
          <p className="mut" style={{ margin: 0 }}>أنت مسجّل الآن. تقدر تكمل من حيث توقفت.</p>
          {primary("متابعة")}
        </div>
      )}
      {view === "demo" && (
        <>
          {head("الحساب التجريبي", "جرّب أثر كاملاً ببيانات جاهزة. لا يُحفظ شيء، وتُحذف كل البيانات عند الخروج أو بعد 30 دقيقة.", "login")}
          <label className="lb">اسم المستخدم
            <input className="fd ltr" required autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="demo" />
          </label>
          <label className="lb">كلمة المرور
            <input className="fd ltr" type="password" required autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          </label>
          {err && <p role="alert" style={{ margin: 0, color: "#E5867A", fontSize: 14 }}>{err}</p>}
          {primary("ابدأ التجربة")}
        </>
      )}

      {(view === "login" || view === "signup") && !onClose && (
        <div style={{ display: "flex", justifyContent: "center", opacity: 0.5, marginTop: 4 }}><Mark size={22} /></div>
      )}
    </form>
  );
}
