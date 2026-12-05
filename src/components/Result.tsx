"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FlowTop, Icon, Toast } from "./ui";
import Thyon, { Avatar, THYON } from "./Thyon";
import { useMedia, useTypewriter } from "@/lib/ui-hooks";
import { sfx, useThinkSound } from "@/lib/sound";
import SoundToggle from "./SoundToggle";
import { CvDoc, LetterDoc } from "./Docs";
import Download from "./Download";
import { Empty, Loading } from "./Review";
import { avatarUrl, debouncer, getProfile, updatePkg, getPkg } from "@/lib/db";
import { ACCENTS, TEMPLATES, atsScore, matchKeywords } from "@/lib/cv";
import type { ChatMsg, Lang, Pkg, Version } from "@/lib/types";

type Tab = "cv" | "letter";
const EXAMPLES: Record<Tab, string[]> = {
  cv: ["اجعل الملخص أقصر وأقوى…", "أبرز خبرتي في الإدارة…", "أضف مهارة Excel المتقدم…", "صِغ إنجازاتي بأرقام…"],
  letter: ["اجعل الرسالة أقصر…", "أضف سبب اهتمامي بالجهة…", "نبرة أكثر رسمية…"],
};
const QUICK: Record<Tab, string[]> = {
  cv: ["غيّر ثيم السيرة", "اجعل الملخص أقصر", "أبرز خبرتي في الإدارة", "رتّب المهارات حسب الإعلان", "صياغة أقوى للإنجازات"],
  letter: ["غيّر ثيم الرسالة", "اجعلها أقصر", "نبرة أكثر رسمية", "أضف سبب اهتمامي بالجهة"],
};

export default function Result({ id }: { id: string }) {
  const router = useRouter();
  const [pkg, setPkg] = useState<Pkg | null>(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<Tab>("cv");
  const [lang, setLang] = useState<Lang>("ar");
  const [msg, setMsg] = useState("");
  const [both, setBoth] = useState(true);
  const [themeOpen, setThemeOpen] = useState(false);
  const [hl, setHl] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  useThinkSound(sending);
  const [dl, setDl] = useState(false);
  const [ask, setAsk] = useState(false);
  const [toast, setToast] = useState("");
  const [me, setMe] = useState<{ name: string; avatar: string | null }>({ name: "", avatar: null });
  const [chatOpen, setChatOpen] = useState(false);
  const [focus, setFocus] = useState(false);
  const [showHits, setShowHits] = useState(false);
  const mobile = useMedia("(max-width: 680px)");
  const save = useRef(debouncer(500)).current;
  const endRef = useRef<HTMLDivElement>(null);
  const inRef = useRef<HTMLInputElement>(null);
  const typed = useTypewriter(EXAMPLES[tab], !msg && !focus);

  // صورة المستخدم واسمه الأول لمحادثة ثيون
  useEffect(() => {
    getProfile().then(async (p) => setMe({ name: (p?.cv?.personal?.name?.ar || p?.full_name || "").trim().split(/\s+/)[0] || "", avatar: await avatarUrl(p).catch(() => null) })).catch(() => {});
  }, []);
  // ثيون العائم: الضغط عليه في هذي الصفحة يفتح محادثة التعديل بدل المساعد العام
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); if (mobile) setChatOpen(true); else inRef.current?.focus(); };
    addEventListener("thyon-open", on);
    return () => removeEventListener("thyon-open", on);
  }, [mobile]);

  useEffect(() => {
    getPkg(id).then((p) => {
      if (!p) return setMissing(true);
      if (p.status !== "ready" || !p.docs) return router.replace(`/review/${id}`);
      setLang(p.src_lang);
      setPkg(p);
      // الملفات القديمة: اسم الجهة والمسمى باللغتين (عشان ما يطلع عربي في الرسالة الإنجليزية)
      if (p.job_ad && (p.job_ad.org || p.job_ad.title) && !p.job_ad.names) {
        fetch("/api/ad-names", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ad: p.job_ad }) })
          .then((r) => (r.ok ? r.json() : null)).then((j) => {
            if (!j?.ad?.names) return;
            setPkg((cur) => (cur ? { ...cur, job_ad: j.ad } : cur));
            updatePkg(id, { job_ad: j.ad }).catch(() => {});
          }).catch(() => {});
      }
    });
  }, [id, router]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [pkg?.chats, tab, sending, chatOpen]);

  // نسبة ATS تُحسب مباشرة من السيرة والملخص الحاليين، فتتحدث مع كل تعديل
  const kw = useMemo(() => {
    const keys = pkg?.job_ad?.keywords || [];
    if (!pkg || !keys.length) return null;
    const m = matchKeywords(pkg.cv, keys, pkg.docs);
    return { ...m, total: keys.length, score: atsScore(pkg.cv, keys, pkg.docs) as number };
  }, [pkg]);
  useEffect(() => {
    if (pkg && kw && kw.score !== pkg.ats) {
      setPkg({ ...pkg, ats: kw.score });
      updatePkg(id, { ats: kw.score }).catch(() => {});
    }
  }, [kw, pkg, id]);

  if (missing) return <Empty />;
  if (!pkg || !pkg.docs) return <Loading />;

  const hasAd = !!pkg.job_ad;
  const patch = (p: Partial<Pkg>) => {
    setPkg((cur) => {
      const next = { ...cur!, ...p };
      save(() => updatePkg(id, { docs: next.docs, cv: next.cv, template: next.template, accent: next.accent, chats: next.chats, versions: next.versions || [], job_ad: next.job_ad }).catch(() => setToast("تعذّر الحفظ. تحقق من الاتصال.")));
      return next;
    });
  };
  /* ───── التراجع: نحفظ نسخة قبل كل تعديل (آخر 15) ───── */
  const versions = pkg.versions || [];
  const snap = (label: string): Version[] => {
    const last = versions[versions.length - 1];
    // تغيير الثيم المتتالي (ضغطات ورا بعض) يُحسب نسخة وحدة
    if (label === "تغيير الثيم" && last?.label === label && Date.now() - Date.parse(last.at) < 90_000) return versions;
    return [...versions, { at: new Date().toISOString(), label: label.slice(0, 80), cv: pkg.cv, docs: pkg.docs, template: pkg.template, accent: pkg.accent, ats: pkg.ats }].slice(-15);
  };
  const setTheme = (p: Partial<Pkg>) => patch({ ...p, versions: snap("تغيير الثيم") });
  function undo(userText = "↩︎ تراجع") {
    const v = versions[versions.length - 1];
    const cur = pkg!.chats?.[tab] || [];
    if (!v) {
      sfx.send(); setTimeout(sfx.recv, 300);
      patch({ chats: { ...pkg!.chats, [tab]: [...cur, { ai: false, t: userText }, { ai: true, t: "ما فيه نسخة سابقة أرجع لها. هذي أول نسخة من ملفاتك." }] } });
      return;
    }
    sfx.send(); setTimeout(sfx.recv, 300);
    setHl("summary"); setTimeout(() => setHl(null), 1700);
    // رسالة واضحة في المحادثة عشان ثيون يعرف إن التعديل الأخير انلغى
    patch({
      cv: v.cv, docs: v.docs, template: v.template, accent: v.accent, ats: v.ats, versions: versions.slice(0, -1),
      chats: { ...pkg!.chats, [tab]: [...cur, { ai: false, t: userText }, { ai: true, t: `[تراجع] رجّعت ملفاتك للنسخة اللي قبل «${v.label}». هذي الحين النسخة المعتمدة.` }] },
    });
  }

  const chats: ChatMsg[] = pkg.chats?.[tab] || [];

  async function send(text: string) {
    const t = text.trim();
    if (!t || sending) return;
    // «رجّع النسخة اللي قبل» = تراجع مباشر بدون ذكاء اصطناعي
    if (/^(تراجع|undo)\b|^تراجع|رج(ّ)?ع(لي|ني)?\s.{0,25}(النسخة|اللي قبل|الي قبل|السابق|قبلها)|ارجع.{0,20}(النسخة|السابق|قبلها|اللي قبل|الي قبل)|الغ(ي)?\s?(التعديل|آخر|اخر)/i.test(t)) { setMsg(""); undo(t); return; }
    if (/(ثيم|قالب)/.test(t) && !/(صورة|جدول|عمود|أعمدة|خلفية)/.test(t) && !TEMPLATES.some((x) => t.includes(x.name)) && !ACCENTS.some((a) => a.words.some((w) => t.includes(w)))) {
      setThemeOpen(true);
      sfx.send(); setTimeout(sfx.recv, 380);
      const next = [...chats, { ai: false, t }, { ai: true, t: "اختر قالباً ولون لمسة من اللوحة تحت. كل القوالب متوافقة مع ATS." }];
      patch({ chats: { ...pkg!.chats, [tab]: next } });
      setMsg("");
      return;
    }
    sfx.send();
    setSending(true);
    setMsg("");
    const q = both || /(فقط|only)/i.test(t) ? t : `${t} (${lang === "en" ? "النسخة الإنجليزية فقط" : "النسخة العربية فقط"})`;
    const mid: ChatMsg[] = [...chats, { ai: false, t }];
    patch({ chats: { ...pkg!.chats, [tab]: mid } });
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ msg: q, tab, docs: pkg!.docs, cv: pkg!.cv, ad: pkg!.job_ad, history: chats.slice(-6) }) });
      const out = await r.json();
      sfx.recv();
      if (!r.ok) { patch({ chats: { ...pkg!.chats, [tab]: [...mid, { ai: true, t: out.message || "ما قدرت أطبّق التعديل الآن. أعد المحاولة." }] } }); return; }
      const p: Partial<Pkg> = {};
      // تعديلات الذكاء الاصطناعي: الملخص والرسالة، ونقاط الخبرات، والمهارات
      if (out.docs) {
        p.docs = out.docs;
        const changed = JSON.stringify(out.docs.summary) !== JSON.stringify(pkg!.docs!.summary) ? "summary" : tab === "letter" ? "opening" : null;
        if (changed) { setHl(changed); setTimeout(() => setHl(null), 1700); }
      }
      if (out.experience?.length || out.skills?.length) {
        const cv = { ...pkg!.cv, experience: [...pkg!.cv.experience], skills: out.skills?.length ? out.skills : pkg!.cv.skills };
        for (const e of out.experience || []) if (cv.experience[e.index]) cv.experience[e.index] = { ...cv.experience[e.index], details: e.details };
        p.cv = cv;
        if (out.experience?.length) { setHl("exp"); setTimeout(() => setHl(null), 1700); }
      }
      if (out.patch?.accent) p.accent = out.patch.accent;
      if (out.patch?.template) p.template = out.patch.template;
      if (out.ad) p.job_ad = out.ad;
      if (p.docs || p.cv || p.accent || p.template) p.versions = snap(t);
      if (out.patch?.summary) { p.docs = { ...pkg!.docs!, summary: { ...pkg!.docs!.summary, ...out.patch.summary } }; setHl("summary"); setTimeout(() => setHl(null), 1700); }
      patch({ ...p, chats: { ...pkg!.chats, [tab]: [...mid, { ai: true, t: out.reply }] } });
    } catch {
      sfx.recv();
      patch({ chats: { ...pkg!.chats, [tab]: [...mid, { ai: true, t: "ما قدرت أطبّق التعديل الآن. أعد المحاولة." }] } });
    } finally { setSending(false); }
  }

  const addKeyword = (k: string) => send(`أضف «${k}» لسيرتي إن كانت تنطبق عليّ، في المكان المناسب`);
  const kwHint = kw ? (kw.miss.length ? `ينقصك ${kw.miss.length} من ${kw.total} كلمات مفتاحية في الإعلان. أضف ما ينطبق عليك فقط.` : "سيرتك تحتوي كل الكلمات المفتاحية في الإعلان.") : "";

  const finish = () => { if (!pkg!.downloaded) setAsk(true); else goProfile(); };
  const goProfile = () => router.push(`/profile?saved=${id}`);
  const markDownloaded = () => { if (!pkg!.downloaded) { setPkg({ ...pkg!, downloaded: true }); updatePkg(id, { downloaded: true }).catch(() => {}); } };

  const greet = me.name ? `هلا ${me.name}! ` : "هلا! ";
  const chatPanel = (
    <div className="tychat" style={{ height: "100%", minHeight: 0 }}>
      <div className="tyhead">
        <Thyon size={44} mood={sending ? "think" : "idle"} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ fontWeight: 600, fontSize: 16.5 }}>{THYON.ar}</b>
          <small className="mut" style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="dot" />{sending ? "يكتب…" : "متصل · جاهز يحسّن ملفاتك"}</small>
        </div>
        <button type="button" className="bt ib" onClick={() => undo()} disabled={!versions.length || sending} aria-label={versions.length ? `تراجع عن «${versions[versions.length - 1].label}»` : "ما فيه تعديل للتراجع عنه"} title={versions.length ? `تراجع عن «${versions[versions.length - 1].label}»` : "ما فيه تعديل للتراجع عنه"} style={{ opacity: versions.length ? 1 : 0.4 }}>
          <Icon name="undo" size={18} />
        </button>
        <SoundToggle />
        {mobile && <button className="bt ib" aria-label="إغلاق المحادثة" onClick={() => setChatOpen(false)}><Icon name="x" size={18} /></button>}
      </div>
      {tab === "letter" && !hasAd ? (
        <div className="tywelcome" style={{ flex: 1, justifyContent: "center" }}><Thyon size={72} mood="idle" /><p className="mut" style={{ margin: 0 }}>أضف إعلان وظيفة، وأكتب لك رسالة تغطية على مقاسه.</p></div>
      ) : (
        <>
          <div className="tymsgs" style={{ flex: 1 }} aria-live="polite">
            <div className="tywelcome">
              <Thyon size={76} mood="happy" />
              <b style={{ fontWeight: 600, fontSize: 17 }}>{greet}أنا {THYON.ar} 👋</b>
              <p className="mut" style={{ margin: 0, lineHeight: 1.8, fontSize: 14 }}>
                {tab === "cv"
                  ? `كنت بانتظارك! جهّزت ${hasAd ? "سيرتك مفصّلة على الإعلان" : "سيرتك"} بالعربي والإنجليزي. قل لي وش تبي نحسّن، وأطبّقه قدامك على طول.`
                  : "كتبت رسالتك للجهة والمسمى المطلوب بالنسختين. تبيها أقصر؟ أو بنبرة أكثر رسمية؟"}
              </p>
            </div>
            {chats.map((m, i) => (
              <div key={i} className={`tyrow ${m.ai ? "ai" : "me"}`}>
                {m.ai ? <Thyon size={32} still mood="idle" /> : <Avatar src={me.avatar} name={me.name || "أنت"} />}
                <div className={`bubble ${m.ai ? "ai" : "me"}`} style={{ alignSelf: "auto" }}>{m.ai ? m.t.replace(/^\[تراجع\]\s*/, "↩︎ ") : m.t}</div>
              </div>
            ))}
            {sending && (
              <div className="tyrow ai">
                <Thyon size={32} mood="think" />
                <div className="bubble ai" style={{ alignSelf: "auto" }} aria-label={`${THYON.ar} يكتب`}><span className="tydots"><i /><i /><i /></span></div>
              </div>
            )}
            <div ref={endRef} />
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {QUICK[tab].map((q) => <button key={q} type="button" className="bt sg" style={{ whiteSpace: "nowrap", background: "transparent", border: "1.5px solid var(--inb)", color: "var(--fg)", minHeight: 34, fontSize: 13, padding: "0 12px" }} onClick={() => (q.startsWith("غيّر ثيم") ? setThemeOpen((o) => !o) : send(q))}>{q}</button>)}
          </div>
          {themeOpen && (
            <div style={{ padding: 14, borderRadius: 18, background: "var(--seg)", display: "flex", flexDirection: "column", gap: 10, animation: "up .3s both" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><b style={{ fontWeight: 600 }}>قوالب متوافقة مع ATS</b><button className="lk" style={{ minHeight: 0 }} onClick={() => setThemeOpen(false)}>إغلاق</button></div>
              <div className="g2" style={{ gap: 8 }}>
                {TEMPLATES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={pkg.template === t.id} className="bt sg" onClick={() => setTheme({ template: t.id })} style={{ background: pkg.template === t.id ? "var(--on)" : "var(--in)", color: pkg.template === t.id ? "var(--onf)" : "var(--fg)" }}>{t.name}</button>)}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <small className="mut">لون اللمسة</small>
                {ACCENTS.map((a) => <button key={a.c} type="button" aria-label={a.name} aria-pressed={pkg.accent === a.c} onClick={() => setTheme({ accent: a.c })} style={{ width: 30, height: 30, borderRadius: "50%", background: a.c, border: pkg.accent === a.c ? "3px solid var(--fg)" : "3px solid transparent", cursor: "pointer", outlineOffset: 2 }} />)}
              </div>
              <small className="mut" style={{ lineHeight: 1.7 }}>نبقي تصميم السيرة بسيطاً لتقرأها أنظمة الفرز بدقة. لإبراز شخصيتك، استخدم ملفك على أثر.</small>
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); send(msg); }} style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <div className={`tyin${!msg && !focus ? " idle" : ""}`}>
              <input ref={inRef} className="fd" value={msg} onChange={(e) => setMsg(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
                placeholder={!msg && !focus ? typed || " " : tab === "cv" ? "اكتب ما تريد تعديله في سيرتك…" : "اكتب ما تريد تعديله في رسالتك…"} aria-label={`اكتب لـ${THYON.ar} ما تريد تعديله`} />
            </div>
            <button className={`bt b1 ib tysend${msg.trim() && !sending ? " on" : ""}`} type="submit" aria-label="إرسال" disabled={!msg.trim() || sending}><Icon name="send" size={20} /></button>
          </form>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }} className="mut">
            <input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} style={{ width: 17, height: 17, accentColor: "#4FB3F6" }} />طبّق التعديل على النسختين، العربية وEnglish
          </label>
        </>
      )}
    </div>
  );

  const actions = (
    <>
      <button className="bt b3 sg dsk" onClick={finish}>تم، احفظ في ملفي</button>
      <button className="bt b1 sg dsk" onClick={() => setDl(true)}><Icon name="dl" size={18} />تحميل</button>
    </>
  );

  return (
    <>
      <FlowTop at={3} title="النتيجة" back={`/review/${id}`} right={<div style={{ display: "flex", gap: 8 }}>{actions}</div>} />
      <main className="wrap" style={{ padding: "28px 32px 120px", display: "flex", flexDirection: "column", gap: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "clamp(24px,3.2vw,32px)", fontWeight: 600 }}>{hasAd ? "سيرتك ورسالتك جاهزتان" : "سيرتك جاهزة"}</h1>
          <p className="mut" style={{ margin: "6px 0 0" }}>{mobile ? `اضغط ${THYON.ar} واكتب أي تعديل، ويتحدّث الملف أمامك.` : `اكتب لـ${THYON.ar} أي تعديل، ويتحدّث الملف أمامك.`}</p>
        </div>

        {/* الكلمات المفتاحية: شريط عريض فوق التابات */}
        {kw && (
          <section className="vel cd kwstrip" aria-label="توافق ATS وكلمات الإعلان">
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}><b key={kw.score} style={{ fontSize: 40, color: "#C9A24B", lineHeight: 1, animation: "pop .4s both" }}>{kw.score}%</b><span style={{ opacity: .8 }}>توافق ATS</span></div>
              <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,.14)", overflow: "hidden" }}><div style={{ height: "100%", width: `${kw.score}%`, background: "#C9A24B", transition: "width .4s cubic-bezier(.2,.8,.2,1)" }} /></div>
              <small style={{ lineHeight: 1.7, opacity: .78 }}>{kwHint}</small>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <b style={{ fontWeight: 600 }}>كلمات الإعلان</b><span className="chip" style={{ background: "rgba(255,255,255,.12)", color: "inherit" }}>{kw.hit.length}/{kw.total}</span>
                <span style={{ flex: 1 }} />
                {kw.hit.length > 0 && <button type="button" className="lk" style={{ minHeight: 0, color: "inherit", opacity: .85 }} onClick={() => setShowHits((v) => !v)} aria-expanded={showHits}>{showHits ? "إخفاء الموجودة" : `عرض الموجودة (${kw.hit.length})`}</button>}
              </div>
              {kw.miss.length > 0 ? (
                <div className="kwchips">
                  {kw.miss.map((k) => (
                    <button key={k} type="button" className="kwadd" disabled={sending} onClick={() => { addKeyword(k); if (mobile) setChatOpen(true); }} aria-label={`أضف ${k} لسيرتي`}>
                      <Icon name="plus" size={14} stroke={2.2} />{k}
                    </button>
                  ))}
                </div>
              ) : <small style={{ opacity: .8 }}>ممتاز! سيرتك فيها كل كلمات الإعلان.</small>}
              {showHits && <div className="kwchips" style={{ animation: "fade .25s both" }}>{kw.hit.map((k) => <span key={k} className="chip ok"><span aria-hidden="true">✓ </span>{k}</span>)}</div>}
              <small style={{ lineHeight: 1.6, opacity: .65 }}>الكلمات الناقصة: اضغطها وأضيفها إن كانت تنطبق عليك. النسبة تقديرية لأن كل جهة تستخدم نظام فرز مختلفاً.</small>
            </div>
          </section>
        )}

        <div style={{ display: "grid", gridTemplateColumns: mobile ? "minmax(0,1fr)" : "minmax(0,1fr) 380px", gap: 24, alignItems: "start" }}>
          {/* المستندات تحت التابات مباشرة */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
              <div className="seg" role="tablist" aria-label="الملف" style={{ minWidth: 240 }}>
                <button role="tab" aria-selected={tab === "cv"} onClick={() => setTab("cv")}>السيرة</button>
                <button role="tab" aria-selected={tab === "letter"} onClick={() => setTab("letter")}>الرسالة</button>
              </div>
              <div className="seg" role="radiogroup" aria-label="لغة النسخة المعروضة" style={{ minWidth: 170 }}>
                <button role="radio" aria-checked={lang === "ar"} onClick={() => setLang("ar")}>العربية</button>
                <button role="radio" aria-checked={lang === "en"} onClick={() => setLang("en")}>English</button>
              </div>
            </div>
            {tab === "letter" && !hasAd ? (
              <div className="vel cd" style={{ padding: 36, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
                <span className="icn" style={{ background: "rgba(255,255,255,.12)" }}><Icon name="mail" /></span>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>الرسالة تُكتب لوظيفة محددة</h2>
                <p className="mut" style={{ margin: 0 }}>أضف إعلان الوظيفة، ونكتب لك رسالة تغطية ونفصّل سيرتك عليه.</p>
                <Link className="bt b1" href="/start/ad">أضف إعلان وظيفة</Link>
              </div>
            ) : (
              <div style={{ animation: "fade .4s both" }} key={`${tab}${lang}`}>
                {tab === "cv"
                  ? <CvDoc cv={pkg.cv} docs={pkg.docs} lang={lang} template={pkg.template} accent={pkg.accent} hl={hl} />
                  : <LetterDoc cv={pkg.cv} docs={pkg.docs} lang={lang} template={pkg.template} accent={pkg.accent} hl={hl} ad={pkg.job_ad} />}
              </div>
            )}
          </div>

          {/* محادثة ثيون: في الهامش (كمبيوتر)، أو لوحة سفلية (جوال) */}
          {!mobile && (
            <aside style={{ position: "sticky", top: 92, display: "flex", flexDirection: "column", gap: 12 }}>
              <section className="vc cd" aria-label={`محادثة ${THYON.ar}`} style={{ height: "calc(100dvh - 150px)", minHeight: 460, display: "flex", flexDirection: "column" }}>{chatPanel}</section>
              <small className="mut" style={{ textAlign: "center" }}>كل تعديل يُحفظ تلقائياً في ملفك على أثر.</small>
            </aside>
          )}
        </div>
      </main>

      {mobile && chatOpen && (
        <>
          <div onClick={() => setChatOpen(false)} style={{ position: "fixed", inset: 0, background: "var(--dim)", zIndex: 44 }} aria-hidden="true" />
          <section className="typanel" role="dialog" aria-modal="true" aria-label={`محادثة ${THYON.ar}`}>{chatPanel}</section>
        </>
      )}

      <div className="actbar mob">
        <div className="wrap" style={{ width: "100%" }}>
          <button className="bt b3" style={{ flex: 1.4, gap: 6 }} onClick={() => setChatOpen(true)} aria-label={`افتح محادثة ${THYON.ar}`}><Thyon size={26} still mood="idle" />{THYON.ar}</button>
          <button className="bt b3" style={{ flex: 1 }} onClick={finish}>تم</button>
          <button className="bt b1" style={{ flex: 1.4 }} onClick={() => setDl(true)}><Icon name="dl" size={18} />تحميل</button>
        </div>
      </div>

      {dl && <Download pkg={pkg} onClose={() => setDl(false)} onDone={markDownloaded} goProfile={goProfile} />}
      {ask && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="لم تحمّل ملفاتك بعد" onClick={(e) => e.target === e.currentTarget && setAsk(false)}>
          <div className="modal" style={{ textAlign: "center", alignItems: "center" }}>
            <span className="icn"><Icon name="dl" /></span>
            <h2 style={{ margin: 0, fontSize: 21, fontWeight: 600 }}>لم تحمّل ملفاتك بعد</h2>
            <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>{hasAd ? "سيرتك ورسالتك محفوظتان" : "سيرتك محفوظة"} في ملفك على أثر، وتقدر تحمّلها منه في أي وقت.</p>
            <button className="bt b1" style={{ width: "100%" }} onClick={() => { setAsk(false); setDl(true); }}>حمّل الآن</button>
            <button className="bt b3" style={{ width: "100%" }} onClick={goProfile}>لاحقاً، انتقل إلى ملفي</button>
          </div>
        </div>
      )}
      {toast && <Toast msg={toast} onDone={() => setToast("")} />}
    </>
  );
}
