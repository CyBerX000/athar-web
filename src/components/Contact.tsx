"use client";
import { sfx } from "@/lib/sound";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon, Lockup, Mark, ThemeToggle } from "./ui";
import { getProfile, me } from "@/lib/db";
import * as demoMode from "@/lib/demo";
import { KIND_LABEL, type Kind } from "@/lib/threads";

export default function Contact() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [kind, setKind] = useState<Kind | "">("");
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState(""); // فخ الروبوتات
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<null | { token?: string; registered?: boolean }>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (demoMode.active()) return;
    me().then(async (u) => {
      if (!u?.email) return;
      setSignedIn(true);
      setEmail((e) => e || u.email || "");
      const p = await getProfile().catch(() => null);
      const n = p?.cv?.personal?.name?.ar || p?.cv?.personal?.name?.en || p?.full_name || "";
      setName((x) => x || n);
    }).catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (name.trim().length < 2) return setErr("اكتب اسمك.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setErr("تأكد من البريد الإلكتروني، عليه بيوصلك الرد.");
    if (!kind) return setErr("اختر نوع الرسالة.");
    if (body.trim().length < 5) return setErr("اكتب رسالتك.");
    setBusy(true);
    try {
      const r = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, email, kind, body, website }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "تعذّر الإرسال.");
      setDone(j); sfx.send();
      window.dispatchEvent(new Event("athar-msgs-new"));
    } catch (x) {
      setErr((x as Error).message || "تعذّر الإرسال، حاول مرة ثانية.");
    } finally { setBusy(false); }
  }

  return (
    <>
      <header className="top"><div className="wrap"><Lockup /><ThemeToggle /></div></header>
      <main className="wrap" style={{ maxWidth: 680, padding: "40px 24px 80px" }}>
        {done ? (
          <div className="vc cd fadein" style={{ padding: "40px 32px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 14 }}>
            <Mark size={64} />
            <h1 style={{ margin: 0, fontSize: 25, fontWeight: 600 }}>وصلتنا رسالتك</h1>
            <p className="mut" style={{ margin: 0, lineHeight: 1.9, maxWidth: 440 }}>
              أرسلنا لك تأكيداً على <bdi dir="ltr">{email.trim()}</bdi> فيه رابط المحادثة، وبيوصلك تنبيه على نفس البريد أول ما نرد.
              {!done.registered && " المحادثة تُحذف تلقائياً بعد 30 يوماً من آخر رسالة."}
            </p>
            <small className="mut">ما وصلك التأكيد؟ تحقق من مجلد الرسائل غير المرغوبة.</small>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 6 }}>
              {done.token && <Link className="bt b1" href={`/m/${done.token}?open=1`}>فتح المحادثة</Link>}
              {done.registered ? <Link className="bt b3" href="/profile?tab=msgs">رسائلي</Link> : <Link className="bt b3" href="/">الرئيسية</Link>}
            </div>
          </div>
        ) : (
          <form className="vc cd" onSubmit={submit} noValidate style={{ padding: 32, display: "flex", flexDirection: "column", gap: 18 }}>
            <div>
              <h1 style={{ margin: 0, fontSize: 28, fontWeight: 600 }}>تواصل معنا</h1>
              <p className="mut" style={{ margin: "6px 0 0", lineHeight: 1.8 }}>استفسار، مشكلة، أو اقتراح يطوّر أثر؟ اكتب لنا، وبيوصلك الرد على بريدك مع رابط تكمل منه المحادثة.</p>
            </div>
            <div className="g2">
              <label className="lb">الاسم<input className="fd" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} /></label>
              <label className="lb">البريد الإلكتروني <small className="mut">عليه يوصلك الرد</small><input className="fd ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={200} /></label>
            </div>
            <div className="lb" role="radiogroup" aria-label="نوع الرسالة">
              نوع الرسالة
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} className={`bt sg ${kind === k ? "b1" : "b3"}`} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>
                ))}
              </div>
            </div>
            <label className="lb">
              رسالتك
              <textarea className="fd" rows={7} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} placeholder="اكتب رسالتك بالتفصيل…" style={{ resize: "vertical", minHeight: 160, paddingTop: 12, lineHeight: 1.8 }} />
              <small className="mut" style={{ alignSelf: "flex-end" }}>{body.length} / 4000</small>
            </label>
            <label className="sr" aria-hidden="true">الموقع<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
            {err && <p role="alert" style={{ margin: 0, color: "#E5867A", fontWeight: 500 }}>{err}</p>}
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <button className="bt b1" disabled={busy} style={{ minWidth: 150 }}>{busy ? "يرسل…" : <><Icon name="send" size={18} />إرسال</>}</button>
              <small className="mut" style={{ lineHeight: 1.7, flex: 1, minWidth: 200 }}>
                {signedIn ? "المحادثة تنحفظ في حسابك ← «رسائلي»." : "المحادثة تُحذف تلقائياً بعد 30 يوماً من آخر رسالة."} بإرسالك توافق على <Link href="/terms" style={{ color: "inherit" }}>الشروط</Link>.
              </small>
            </div>
          </form>
        )}
      </main>
    </>
  );
}
