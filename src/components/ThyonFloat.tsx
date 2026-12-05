"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Thyon, { Avatar, THYON } from "./Thyon";
import { Icon } from "./ui";
import { useMedia, useTypewriter } from "@/lib/ui-hooks";
import { sfx, useThinkSound } from "@/lib/sound";
import SoundToggle from "./SoundToggle";

/* ───────── ثيون العائم ─────────
 * أول زيارة لكل صفحة: يطل من الطرف ← يطلع كامل ويقول نصيحة الصفحة ← يرجع يطل ← نقطة ذهبية تتنفس.
 * يُسحب لأي مكان ويلتصق بأقرب طرف ويتذكر مكانه. الضغط عليه يفتح المساعد (أو محادثة التعديل في صفحة النتيجة). */

type Phase = "off" | "peek" | "full" | "back" | "out" | "dot";
type Pos = { side: "left" | "right"; y: number };
type Msg = { ai: boolean; t: string; links?: { href: string; label: string }[] };

function tipFor(path: string): string {
  if (path === "/") return "هلا! أنا ثيون، مساعدك في أثر. اضغط «ابدأ سيرتي» وأنا أرتّب لك كل شي.";
  if (path.startsWith("/start/ad")) return "ألصق نص الإعلان أو صورته، وأنا أفصّل سيرتك ورسالتك عليه.";
  if (path.startsWith("/start")) return "ارفع سيرتك PDF أو Word، وأنا أقرأها وأعبّي النموذج عنك.";
  if (path.startsWith("/review")) return "تأكد من كل قسم، وأنا جاهز للخطوة الجاية.";
  if (path.startsWith("/result")) return "اكتب لي أي تعديل، وأطبّقه على سيرتك ورسالتك قدامك.";
  if (path.startsWith("/profile")) return "هنا ملفاتك. تبي سيرة لإعلان جديد؟ اضغطني وأساعدك.";
  if (path.startsWith("/contact")) return "اكتب رسالتك لفريق أثر، وإذا تبي جواب سريع اسألني أنا.";
  if (path.startsWith("/admin")) return "لوحة التحكم جاهزة. أي رسالة جديدة بتوصلك فوراً.";
  if (path.startsWith("/auth")) return "سجّل دخولك أو أنشئ حساب، وأنا بانتظارك.";
  if (path.startsWith("/m/")) return "هذي محادثتك مع فريق أثر. وأنا هنا لو احتجت شي ثاني.";
  return "أنا ثيون. اضغطني إذا احتجت مساعدة.";
}

/** إجابات فورية بدون ذكاء اصطناعي (ما تستهلك الحصة) */
const QUICK: { q: string; a: string; links?: Msg["links"] }[] = [
  { q: "كيف أبدأ سيرتي؟", a: "سهلة! ارفع سيرتك (PDF أو Word أو صورة) وأنا أقرأها وأعبّي النموذج، أو عبّه خطوة بخطوة. بعدها تراجع كل قسم، وتطلع لك سيرة جاهزة بالعربي والإنجليزي.", links: [{ href: "/start/cv", label: "ابدأ سيرتي" }] },
  { q: "عندي إعلان وظيفة", a: "ألصق نص الإعلان أو ارفع صورته، وأفصّل سيرتك ورسالة التغطية على متطلباته، مع نسبة توافق ATS والكلمات الناقصة.", links: [{ href: "/start/ad", label: "عندي إعلان" }] },
  { q: "وش يعني ATS؟", a: "ATS أنظمة تستخدمها الشركات تفرز السير تلقائياً قبل ما يشوفها إنسان. تدوّر على كلمات الإعلان وتفضّل التصميم البسيط. عشان كذا كل قوالب أثر متوافقة معها، ونوريك الكلمات الناقصة." },
  { q: "وين ملفاتي؟", a: "كل ملفاتك محفوظة في «ملفاتي»، وتقدر تفتحها وتعدّلها وتحمّلها أي وقت.", links: [{ href: "/profile", label: "ملفاتي" }] },
  { q: "كيف أحمّل ملفاتي؟", a: "من صفحة النتيجة اضغط «تحميل»، اختر السيرة أو الرسالة أو الاثنين، والصيغة PDF أو Word. إذا اخترت أكثر من ملف تنزل مع بعض في zip." },
  { q: "كيف أكتم الأصوات؟", a: "من «ملفاتي» اضغط زر الإعدادات ⚙️ جنب «تعديل الملف»، وطفّ «أصوات الموقع». أو اضغط 🔊 فوق هذي المحادثة مباشرة.", links: [{ href: "/profile?settings=1", label: "الإعدادات" }] },
  { q: "أبي أكلّم فريق أثر", a: "أكيد! اكتب رسالتك في «تواصل معنا»، والرد يوصلك على بريدك وتكمل المحادثة من الرابط.", links: [{ href: "/contact", label: "تواصل معنا" }] },
];

const POS_KEY = "athar-thyon-pos", CHAT_KEY = "athar-thyon-chat";
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} } };
const sess = { get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch {} } };

export default function ThyonFloat() {
  const path = usePathname() || "/";
  const mobile = useMedia("(max-width: 680px)");
  const reduce = useMedia("(prefers-reduced-motion: reduce)");
  const [phase, setPhase] = useState<Phase>("off");
  const [pos, setPos] = useState<Pos>({ side: "left", y: 0.62 });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [kbd, setKbd] = useState(false);
  const [open, setOpen] = useState(false);
  const [vh, setVh] = useState(800);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  // المكان المحفوظ + ارتفاع الشاشة
  useEffect(() => {
    const p = store.get(POS_KEY);
    if (p) try { setPos(JSON.parse(p)); } catch {}
    const r = () => setVh(innerHeight);
    r(); addEventListener("resize", r); return () => removeEventListener("resize", r);
  }, []);

  // الكيبورد مفتوح على الجوال ← نخفيه عشان ما يغطي حقل الكتابة
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => setKbd(innerHeight - vv.height > 150);
    vv.addEventListener("resize", on); return () => vv.removeEventListener("resize", on);
  }, []);

  // تسلسل الظهور: أول مرة لكل صفحة في الزيارة
  useEffect(() => {
    const key = `athar-thyon-seen:${path.split("/").slice(0, 2).join("/") || "/"}`;
    const splash = path === "/" && !sess.get("athar-splash");
    // صفحة النتيجة على الكمبيوتر: ثيون موجود في الهامش ويرحّب بنفسه، فنكتفي بالنقطة
    if (sess.get(key) || reduce || (!mobile && path.startsWith("/result"))) { setPhase("dot"); return; }
    setPhase("off");
    const T: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, p: Phase) => T.push(setTimeout(() => setPhase(p), ms));
    const d = splash ? 3800 : 1200;
    at(d, "peek"); at(d + 1300, "full"); at(d + 7300, "back"); at(d + 8700, "out"); at(d + 9150, "dot");
    T.push(setTimeout(() => sess.set(key, "1"), d + 1300));
    return () => T.forEach(clearTimeout);
  }, [path, reduce, mobile]);

  // صوت الظهور والاختفاء الإلكتروني
  useEffect(() => { if (phase === "peek") sfx.appear(); else if (phase === "out") sfx.vanish(); }, [phase]);

  const openChat = useCallback(() => {
    setPhase("dot");
    // صفحة النتيجة تفتح محادثة التعديل نفسها
    const ev = new Event("thyon-open", { cancelable: true });
    if (!dispatchEvent(ev)) return;
    setOpen(true);
  }, []);

  // السحب: يلتصق بأقرب طرف ويتذكر مكانه
  const onDown = (e: React.PointerEvent) => { start.current = { x: e.clientX, y: e.clientY, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const onMove = (e: React.PointerEvent) => {
    const s = start.current; if (!s) return;
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
    s.moved = true; setDrag({ x: e.clientX, y: e.clientY });
  };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current; start.current = null;
    if (!s?.moved) { openChat(); return; }
    const maxY = mobile ? (innerHeight - 170) / innerHeight : 0.9;
    const next: Pos = { side: e.clientX < innerWidth / 2 ? "left" : "right", y: Math.min(maxY, Math.max(0.12, e.clientY / innerHeight)) };
    setPos(next); store.set(POS_KEY, JSON.stringify(next)); setDrag(null); setPhase("dot");
  };

  const maxY = mobile ? (vh - 170) / vh : 0.9;
  const y = Math.min(maxY, Math.max(0.12, pos.y));
  const hidden = kbd || open || phase === "off";
  const S = 66; // حجم ثيون
  const tip = tipFor(path);
  const L = pos.side === "left";

  return (
    <>
      {!hidden && (
        <div className="tyfloat" style={drag ? { left: drag.x - S / 2, top: drag.y - S / 2 } : { [pos.side]: 0, top: y * vh - S / 2 }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { start.current = null; setDrag(null); }}>
          {phase === "dot" && !drag ? (
            <button type="button" aria-label={`افتح ${THYON.ar}، المساعد الذكي`} title={THYON.ar} onClick={(e) => { if (e.detail === 0) openChat(); }}
              style={{ width: 44, height: 44, display: "grid", placeItems: "center", background: "none", border: 0, cursor: "pointer", margin: "11px 4px" }}>
              <span className="ty-glin" style={{ display: "grid" }}><span className="gold" /></span>
            </button>
          ) : (
            <div style={{ position: "relative" }} className={drag ? undefined : phase === "out" ? "ty-glout" : phase === "peek" ? "ty-glin" : undefined}>
              <div className="body" style={{
                width: S, height: S, margin: drag ? 0 : "0 10px",
                transform: drag ? "scale(1.05)" : phase === "full" ? "translateX(0) rotate(0)" : `translateX(${L ? "-" : ""}62%) rotate(${L ? 16 : -16}deg)`,
                opacity: phase === "back" || phase === "out" ? 0.9 : 1,
              }} role="button" tabIndex={0} aria-label={`${THYON.ar}، المساعد الذكي`} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && openChat()}>
                <Thyon size={S} mood={phase === "full" ? "happy" : "idle"} />
              </div>
              {phase === "full" && !drag && (
                <div className="tytip" role="status" style={{ [L ? "left" : "right"]: S + 22 }}>
                  <b style={{ fontWeight: 600, display: "block", marginBottom: 2 }}>{THYON.ar}</b>
                  {tip}
                  <button type="button" className="lk" style={{ display: "block", minHeight: 0, marginTop: 6, color: "#C9A24B", fontWeight: 600 }} onPointerDown={(e) => e.stopPropagation()} onClick={openChat}>تكلّم معي</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {open && <HelpPanel side={pos.side} path={path} mobile={mobile} onClose={() => setOpen(false)} />}
    </>
  );
}

/* ───────── لوحة المساعد ───────── */
function HelpPanel({ side, path, mobile, onClose }: { side: "left" | "right"; path: string; mobile: boolean; onClose: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(sess.get(CHAT_KEY) || "[]"); } catch { return []; } });
  const [t, setT] = useState("");
  const [busy, setBusy] = useState(false);
  useThinkSound(busy);
  const [focus, setFocus] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const typed = useTypewriter(["كيف أكتب ملخص قوي؟", "وش أكتب في رسالة التغطية؟", "كيف أستعد للمقابلة؟", "ما لقيت ملفاتي…"], !t && !focus);

  useEffect(() => { sess.set(CHAT_KEY, JSON.stringify(msgs.slice(-30))); end.current?.scrollIntoView({ block: "nearest" }); }, [msgs, busy]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);

  // الأجوبة السريعة: إرسال ← لحظة تفكير قصيرة ← الرد
  const quick = (i: number) => {
    if (busy) return;
    sfx.send(); setMsgs((m) => [...m, { ai: false, t: QUICK[i].q }]); setBusy(true);
    setTimeout(() => { setBusy(false); sfx.recv(); setMsgs((m) => [...m, { ai: true, t: QUICK[i].a, links: QUICK[i].links }]); }, 900);
  };

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const q = t.trim(); if (!q || busy) return;
    sfx.send(); setT(""); const next = [...msgs, { ai: false, t: q }]; setMsgs(next); setBusy(true);
    try {
      const r = await fetch("/api/thyon", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ msg: q, history: next.slice(-7, -1), path }) });
      const j = await r.json().catch(() => ({}));
      sfx.recv();
      setMsgs((m) => [...m, r.ok ? { ai: true, t: j.reply, links: j.links } : { ai: true, t: j.message || j.error || "ما قدرت أجاوب الحين. جرّب بعد شوي." }]);
    } catch { sfx.recv(); setMsgs((m) => [...m, { ai: true, t: "تحقق من الاتصال وجرّب مرة ثانية." }]); }
    setBusy(false);
  }

  return (
    <>
      {mobile && <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "var(--dim)", zIndex: 44 }} aria-hidden="true" />}
      <section className="typanel" role="dialog" aria-label={`${THYON.ar}، المساعد الذكي`} style={mobile ? undefined : { [side]: 16, bottom: 16 }}>
        <div className="tychat" style={{ height: "100%", minHeight: 0 }}>
          <div className="tyhead">
            <Thyon size={44} mood={busy ? "think" : "idle"} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <b style={{ fontWeight: 600, fontSize: 16.5 }}>{THYON.ar}</b>
              <small className="mut" style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="dot" />{busy ? "يكتب…" : "مساعدك في أثر"}</small>
            </div>
            {msgs.length > 0 && <button className="lk" style={{ minHeight: 0, fontSize: 13 }} onClick={() => setMsgs([])}>محادثة جديدة</button>}
            <SoundToggle />
            <button className="bt ib" aria-label="إغلاق" onClick={onClose}><Icon name="x" size={18} /></button>
          </div>
          <div className="tymsgs" style={{ flex: 1 }} aria-live="polite">
            <div className="tywelcome">
              <Thyon size={72} mood="happy" />
              <b style={{ fontWeight: 600, fontSize: 17 }}>هلا! أنا {THYON.ar} 👋</b>
              <p className="mut" style={{ margin: 0, lineHeight: 1.8, fontSize: 14 }}>أساعدك تستخدم أثر، وأجاوب أسئلتك عن السيرة الذاتية والمقابلات والبحث عن عمل. اختر سؤال أو اكتب لي.</p>
            </div>
            {msgs.map((m, i) => (
              <div key={i} className={`tyrow ${m.ai ? "ai" : "me"}`}>
                {m.ai ? <Thyon size={30} still /> : <Avatar name="أنت" size={30} />}
                <div className={`bubble ${m.ai ? "ai" : "me"}`} style={{ alignSelf: "auto", whiteSpace: "pre-wrap" }}>
                  {m.t}
                  {m.links && m.links.length > 0 && (
                    <span style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                      {m.links.map((l) => <Link key={l.href} href={l.href} onClick={onClose} className="bt sg b1" style={{ minHeight: 32, fontSize: 13, padding: "0 12px" }}>{l.label}</Link>)}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {busy && <div className="tyrow ai"><Thyon size={30} mood="think" /><div className="bubble ai" style={{ alignSelf: "auto" }}><span className="tydots"><i /><i /><i /></span></div></div>}
            <div ref={end} />
          </div>
          <div className="tyquick">{QUICK.map((x, i) => <button key={x.q} type="button" onClick={() => quick(i)}>{x.q}</button>)}</div>
          <form onSubmit={send} style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <div className={`tyin${!t && !focus ? " idle" : ""}`}>
              <input className="fd" value={t} maxLength={600} onChange={(e) => setT(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
                placeholder={!t && !focus ? typed || " " : "اكتب سؤالك…"} aria-label={`اسأل ${THYON.ar}`} />
            </div>
            <button className={`bt b1 ib tysend${t.trim() && !busy ? " on" : ""}`} type="submit" aria-label="إرسال" disabled={!t.trim() || busy}><Icon name="send" size={20} /></button>
          </form>
        </div>
      </section>
    </>
  );
}
