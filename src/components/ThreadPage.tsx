"use client";
import { sfx } from "@/lib/sound";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon, Lockup, Mark, ThemeToggle } from "./ui";
import { Avatar } from "./Thyon";
import { teamAvatarUrl } from "@/lib/db";
import { createClient } from "@/lib/supabase/client";
import { ADMIN_CH, ping, threadCh, useLive, whenVisible } from "@/lib/live";
import { rpcMessage } from "@/lib/rpc-errors";
import { KIND_LABEL, REACTIONS, STATUS_LABEL, onDay, when, type Msg, type Thread } from "@/lib/threads";

/* ───────── فقاعات المحادثة: التفاعلات وإشعار القراءة ─────────
 * me: الطرف اللي يشوف الصفحة. readAt: متى قرأ الطرف الثاني آخر مرة. */
export function Bubbles({ messages, me, adminName = "فريق أثر", userName, readAt, onReact, userAvatar, teamAvatar }: {
  messages: Msg[]; me: "user" | "admin"; adminName?: string; userName?: string; readAt?: string | null;
  onReact?: (id: number, emoji: string) => void; userAvatar?: string | null; teamAvatar?: string | null;
}) {
  const end = useRef<HTMLDivElement>(null);
  const [pick, setPickId] = useState<number | null>(null);
  const [up, setUp] = useState(false);
  // نفتح شريط الإيموجي فوق الرسالة إذا ما فيه مساحة تحتها داخل صندوق المحادثة
  const setPick = (id: number | null, el?: Element | null) => {
    if (id !== null && el) {
      const box = el.closest("[data-scroll]")?.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      setUp((box ? box.bottom : innerHeight) - r.bottom < 200 && r.top - (box ? box.top : 0) > 200);
    }
    setPickId(id);
  };
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [messages.length]);
  useEffect(() => {
    if (pick === null) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setPick(null);
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [pick]);

  const lastMine = [...messages].reverse().find((m) => m.sender === me);
  const mineKey = me === "user" ? "react_user" : "react_admin";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {pick !== null && <div onClick={() => setPick(null)} style={{ position: "fixed", inset: 0, zIndex: 4 }} aria-hidden="true" />}
      {messages.map((m) => {
        const mine = m.sender === me;
        const reacts = [m.react_user && { e: m.react_user, own: me === "user", who: me === "user" ? "أنت" : userName || "المستخدم" },
                        m.react_admin && { e: m.react_admin, own: me === "admin", who: me === "admin" ? "أنت" : adminName }].filter(Boolean) as { e: string; own: boolean; who: string }[];
        return (
          <div key={m.id} style={{ display: "flex", flexDirection: "column", alignItems: mine ? "flex-start" : "flex-end", gap: 3 }}>
            <small className="mut" style={{ fontSize: 11.5, padding: "0 6px" }}>{m.sender === "admin" ? adminName : userName || "أنت"} · {when(m.at)}</small>
            <div className="bwrap" style={{ flexDirection: mine ? "row" : "row-reverse", alignItems: "flex-end" }}>
              {m.sender === "admin"
                ? (teamAvatar ? <Avatar src={teamAvatar} size={32} /> : <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: "50%", background: "#0A1A33", display: "grid", placeItems: "center", flex: "none", color: "#F7F3E9" }}><Mark size={22} /></span>)
                : <Avatar src={userAvatar} name={userName || "أنت"} size={32} />}
              <div className={`bubble ${mine ? "me" : "ai"}`} style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", alignSelf: "auto", maxWidth: "100%", WebkitUserSelect: onReact ? "none" : undefined }}
                onPointerDown={(e) => { if (!onReact || e.pointerType === "mouse") return; const el = e.currentTarget; press.current = setTimeout(() => setPick(m.id, el), 450); }}
                onPointerUp={() => press.current && clearTimeout(press.current)} onPointerLeave={() => press.current && clearTimeout(press.current)}
                onContextMenu={(e) => { if (onReact) { e.preventDefault(); setPick(m.id, e.currentTarget); } }}>
                {m.body}
              </div>
              {onReact && <button type="button" className="rbtn" aria-label="تفاعل بإيموجي" onClick={(e) => setPick(pick === m.id ? null : m.id, e.currentTarget)}><Icon name="smile" size={17} /></button>}
              {pick === m.id && onReact && (
                <div className="rpick" role="menu" aria-label="اختر إيموجي" style={{ [mine ? "insetInlineStart" : "insetInlineEnd"]: 0, ...(up ? { top: "auto", bottom: "calc(100% + 6px)" } : {}) }}>
                  {REACTIONS.map((r) => (
                    <button key={r} type="button" role="menuitemradio" aria-checked={m[mineKey] === r} onClick={() => { onReact(m.id, r); setPick(null); }}>{r}</button>
                  ))}
                </div>
              )}
            </div>
            {reacts.length > 0 && (
              <div style={{ display: "flex", gap: 4, marginTop: -2, padding: "0 6px" }}>
                {reacts.map((r) => (
                  <button key={r.who} type="button" className="rchip" title={r.own ? "تفاعلك (اضغط للإزالة)" : `تفاعل ${r.who}`} disabled={!r.own || !onReact}
                    onClick={() => r.own && onReact?.(m.id, r.e)}>{r.e}</button>
                ))}
              </div>
            )}
            {lastMine && m.id === lastMine.id && (
              <small style={{ fontSize: 11.5, padding: "0 6px", color: readAt && readAt >= m.at ? "#C9A24B" : "var(--mut)", fontWeight: 600 }}>
                {readAt && readAt >= m.at ? `✓✓ قُرئت · ${when(readAt)}` : "✓ أُرسلت"}
              </small>
            )}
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

type Peek = { email: string; name: string; owner: boolean; locked: boolean };

export default function ThreadPage({ token }: { token: string }) {
  const router = useRouter();
  const sb = useRef(createClient()).current;
  const [peek, setPeek] = useState<null | false | Peek>(null);
  const [th, setTh] = useState<Thread | null>(null);
  const [email, setEmail] = useState("");
  const [typed, setTyped] = useState("");
  const [gateErr, setGateErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const verified = useRef<string | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [uAv, setUAv] = useState<string | null>(null);
  useEffect(() => { teamAvatarUrl().then(setTeam).catch(() => {}); }, []);
  useEffect(() => {
    if (!th?.user_avatar || uAv) return;
    sb.storage.from("uploads").createSignedUrl(th.user_avatar, 3600).then(({ data }) => setUAv(data?.signedUrl || null));
  }, [sb, th?.user_avatar, uAv]);

  /** فتح/تحديث المحادثة. لو صار فيه رد جديد تمت قراءته الحين، نبلّغ الإدارة («قُرئت») */
  const load = useCallback(async (mail: string | null) => {
    const { data } = await sb.rpc("thread_open", { p_token: token, p_email: mail });
    const d = data as (Thread & { error?: string; tries_left?: number }) | null;
    if (!d) { setPeek(false); return null; }
    if (d.error) return d;
    setTh(d);
    if (d.changed) ping([ADMIN_CH], { kind: "read", id: d.id });
    window.dispatchEvent(new Event("athar-msgs"));
    return d;
  }, [sb, token]);

  useEffect(() => {
    if (!/^[a-f0-9]{48}$/.test(token)) { setPeek(false); return; }
    sb.rpc("thread_peek", { p_token: token }).then(({ data }) => {
      const p = data as Peek | null;
      setPeek(p || false);
      if (p?.owner) load(null);
    });
  }, [sb, token, load]);

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setGateErr("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(typed.trim())) return setGateErr("اكتب بريدك الإلكتروني كامل.");
    setBusy(true);
    const r = await load(typed.trim());
    setBusy(false);
    if (r && "error" in r && r.error) {
      if (r.error === "locked") setPeek((p) => (p ? { ...p, locked: true } : p));
      setGateErr(rpcMessage({ message: r.error }) + (r.error === "wrong_email" && r.tries_left ? ` (باقي ${r.tries_left} محاولات)` : ""));
      return;
    }
    verified.current = typed.trim(); setEmail(typed.trim());
  }

  // تحديث فوري: رد أو تفاعل من الإدارة، أو قراءتها لرسالتك
  useLive(th ? [threadCh(token)] : [], (_t, p) => { if (p.kind === "reply") sfx.recv(); whenVisible(() => load(verified.current)); });

  async function reply(text: string) {
    setErr("");
    const r = await fetch("/api/thread/reply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, body: text, email: email || null }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error || "تعذّر الإرسال."); return false; }
    setTh(j.thread);
    sfx.send();
    ping([ADMIN_CH], { kind: "reply", id: j.id });
    return true;
  }

  async function react(id: number, emoji: string) {
    const { data } = await sb.rpc("thread_user_react", { p_token: token, p_msg: id, p_emoji: emoji, p_email: email || null });
    const d = data as Thread & { error?: string };
    if (d?.error) return setErr(rpcMessage({ message: d.error }));
    setTh(d);
    ping([ADMIN_CH], { kind: "react", id: d.id });
  }

  const close = () => router.push(th?.registered && peek && peek.owner ? "/profile?tab=msgs" : "/");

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

      {/* تأكيد البريد قبل الفتح (لصاحب الحساب المسجّل تفتح مباشرة) */}
      {peek && !peek.owner && !th && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="تأكيد البريد لفتح المحادثة">
          <form className="modal" onSubmit={confirm} style={{ alignItems: "center", textAlign: "center" }}>
            <Mark size={56} />
            <h2 style={{ margin: 0, fontSize: 21, fontWeight: 600 }}>محادثتك مع فريق أثر</h2>
            <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>هذي المحادثة مرتبطة بالبريد</p>
            <bdi dir="ltr" style={{ fontWeight: 600, fontSize: 17, padding: "8px 16px", borderRadius: 12, background: "var(--seg)" }}>{peek.email}</bdi>
            {peek.locked ? (
              <p role="alert" style={{ margin: 0, color: "#E5867A", lineHeight: 1.8 }}>{rpcMessage({ message: "locked" })}</p>
            ) : (
              <label className="lb" style={{ width: "100%", textAlign: "start" }}>
                اكتب بريدك كامل للتأكيد
                <input className="fd ltr" type="email" autoComplete="email" autoFocus value={typed} onChange={(e) => { setTyped(e.target.value); setGateErr(""); }} placeholder="name@example.com" />
              </label>
            )}
            {gateErr && !peek.locked && <p role="alert" style={{ margin: 0, color: "#E5867A", fontSize: 14 }}>{gateErr}</p>}
            <div style={{ display: "flex", gap: 10, width: "100%" }}>
              {!peek.locked && <button className="bt b1" style={{ flex: 1 }} disabled={busy}>{busy ? "يتحقق…" : "افتح المحادثة"}</button>}
              <button type="button" className="bt b3" style={{ flex: 1 }} onClick={() => router.push("/")}>{peek.locked ? "الرئيسية" : "لا"}</button>
            </div>
          </form>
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
              <button className="bt ib" aria-label="إغلاق" onClick={close}><Icon name="x" size={20} /></button>
            </div>
            <div data-scroll style={{ flex: 1, overflowY: "auto", padding: "18px 22px" }}>
              <Bubbles messages={th.messages} me="user" userName={th.name} readAt={th.admin_read_at} onReact={react} userAvatar={uAv} teamAvatar={team} />
              {!th.messages.some((m) => m.sender === "admin") && (
                <p className="mut" style={{ textAlign: "center", fontSize: 13.5, margin: "18px 0 0" }}>وصلتنا رسالتك. بيوصلك تنبيه أول ما نرد، هنا مباشرة وعلى بريدك.</p>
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
