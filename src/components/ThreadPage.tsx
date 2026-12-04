"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon, Lockup, Mark, ThemeToggle } from "./ui";
import { createClient } from "@/lib/supabase/client";
import { KIND_LABEL, STATUS_LABEL, onDay, when, type Msg, type Thread } from "@/lib/threads";

/** فقاعات المحادثة: «me» هو الطرف اللي يشوف الصفحة */
export function Bubbles({ messages, me, adminName = "فريق أثر", userName }: { messages: Msg[]; me: "user" | "admin"; adminName?: string; userName?: string }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [messages.length]);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {messages.map((m, i) => {
        const mine = m.sender === me;
        return (
          <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: mine ? "flex-start" : "flex-end", gap: 3 }}>
            <small className="mut" style={{ fontSize: 11.5, padding: "0 6px" }}>{m.sender === "admin" ? adminName : userName || "أنت"} · {when(m.at)}</small>
            <div className={`bubble ${mine ? "me" : "ai"}`} style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", alignSelf: "auto" }}>{m.body}</div>
          </div>
        );
      })}
      <div ref={end} />
    </div>
  );
}

/** صندوق الرد: Enter للسطر الجديد، Ctrl/⌘+Enter للإرسال */
export function ReplyBox({ onSend, disabled, placeholder = "اكتب ردك…" }: { onSend: (t: string) => Promise<boolean>; disabled?: boolean; placeholder?: string }) {
  const [t, setT] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    if (!t.trim() || busy) return;
    setBusy(true);
    if (await onSend(t.trim())) setT("");
    setBusy(false);
  }
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
      <textarea className="fd" rows={2} value={t} disabled={disabled || busy} maxLength={4000} placeholder={placeholder} aria-label="الرد"
        onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } }}
        style={{ flex: 1, resize: "vertical", minHeight: 52, maxHeight: 220, paddingTop: 12, lineHeight: 1.7 }} />
      <button className="bt b1" style={{ minWidth: 52, padding: "0 16px" }} onClick={go} disabled={disabled || busy || !t.trim()} aria-label="إرسال">
        {busy ? "…" : <Icon name="send" size={19} />}
      </button>
    </div>
  );
}

export default function ThreadPage({ token }: { token: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [peek, setPeek] = useState<null | false | { email: string; name: string }>(null);
  const [th, setTh] = useState<Thread | null>(null);
  const [err, setErr] = useState("");
  const sb = createClient();

  useEffect(() => {
    if (!/^[a-f0-9]{48}$/.test(token)) { setPeek(false); return; }
    sb.rpc("thread_peek", { p_token: token }).then(({ data }) => {
      setPeek(data || false);
      if (data && sp.get("open") === "1") open();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function open() {
    const { data } = await sb.rpc("thread_open", { p_token: token });
    if (data) setTh(data as Thread); else setPeek(false);
  }

  async function reply(text: string) {
    setErr("");
    const r = await fetch("/api/thread/reply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, body: text }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error || "تعذّر الإرسال."); return false; }
    setTh(j.thread);
    return true;
  }

  return (
    <>
      <header className="top"><div className="wrap"><Lockup /><ThemeToggle /></div></header>
      <main className="wrap" style={{ minHeight: "calc(100dvh - 80px)", display: "grid", placeItems: "center", padding: 24 }}>
        {peek === false && (
          <div className="vc cd" style={{ padding: 36, maxWidth: 440, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <Mark size={60} />
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>المحادثة غير موجودة</h1>
            <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>يمكن انتهت مدتها وانحذفت تلقائياً، أو الرابط ناقص. تقدر تبدأ محادثة جديدة.</p>
            <Link className="bt b1" href="/contact">تواصل معنا</Link>
          </div>
        )}
        {peek === null && <p className="mut">جارٍ التحميل…</p>}
      </main>

      {/* تأكيد قبل الفتح */}
      {peek && !th && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="فتح المحادثة">
          <div className="modal" style={{ alignItems: "center", textAlign: "center" }}>
            <Mark size={56} />
            <h2 style={{ margin: 0, fontSize: 21, fontWeight: 600 }}>محادثتك مع فريق أثر</h2>
            <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>هذي المحادثة مرتبطة بالبريد</p>
            <bdi dir="ltr" style={{ fontWeight: 600, fontSize: 17, padding: "8px 16px", borderRadius: 12, background: "var(--seg)" }}>{peek.email}</bdi>
            <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>هل تبي تدخل المحادثة؟</p>
            <div style={{ display: "flex", gap: 10, width: "100%" }}>
              <button className="bt b1" style={{ flex: 1 }} onClick={open} autoFocus>نعم، افتحها</button>
              <button className="bt b3" style={{ flex: 1 }} onClick={() => router.push("/")}>لا</button>
            </div>
          </div>
        </div>
      )}

      {/* المحادثة */}
      {th && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="المحادثة">
          <div className="modal" style={{ width: 620, height: "min(760px, 100%)", padding: 0, gap: 0, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "18px 22px", borderBottom: "1px solid var(--line)" }}>
              <Mark size={34} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>فريق أثر</h2>
                <small className="mut">{KIND_LABEL[th.kind]} · بدأت {onDay(th.created_at)}</small>
              </div>
              <span className="chip">{STATUS_LABEL[th.status]}</span>
              <button className="bt ib" aria-label="إغلاق" onClick={() => router.push(th.registered ? "/profile?tab=msgs" : "/")}><Icon name="x" size={20} /></button>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "18px 22px" }}>
              <Bubbles messages={th.messages} me="user" />
              {!th.messages.some((m) => m.sender === "admin") && (
                <p className="mut" style={{ textAlign: "center", fontSize: 13.5, margin: "18px 0 0" }}>وصلتنا رسالتك. بيوصلك تنبيه على بريدك أول ما نرد.</p>
              )}
            </div>
            <div style={{ padding: "14px 22px 18px", borderTop: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 8 }}>
              {th.status === "closed"
                ? <p className="mut" style={{ margin: 0, textAlign: "center" }}>أُغلقت هذي المحادثة. لأي شي جديد، <Link href="/contact" style={{ color: "inherit" }}>تواصل معنا</Link>.</p>
                : <ReplyBox onSend={reply} />}
              {err && <small role="alert" style={{ color: "#E5867A" }}>{err}</small>}
              <small className="mut" style={{ display: "flex", gap: 6, alignItems: "center", lineHeight: 1.6 }}>
                <Icon name="info" size={15} />
                {th.expires_at
                  ? <>ستُحذف هذه المحادثة تلقائياً بعد 30 يوماً من آخر رسالة (في {onDay(th.expires_at)}).</>
                  : <>المحادثة محفوظة في حسابك ← «رسائلي».</>}
              </small>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
