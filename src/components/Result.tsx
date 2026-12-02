"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FlowTop, Icon, Toast } from "./ui";
import { CvDoc, LetterDoc } from "./Docs";
import Download from "./Download";
import { Empty, Loading } from "./Review";
import { debouncer, getPkg, updatePkg } from "@/lib/db";
import { ACCENTS, TEMPLATES, atsScore, matchKeywords } from "@/lib/cv";
import type { ChatMsg, Lang, Pkg } from "@/lib/types";

type Tab = "cv" | "letter";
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
  const [dl, setDl] = useState(false);
  const [ask, setAsk] = useState(false);
  const [toast, setToast] = useState("");
  const save = useRef(debouncer(500)).current;
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getPkg(id).then((p) => {
      if (!p) return setMissing(true);
      if (p.status !== "ready" || !p.docs) return router.replace(`/review/${id}`);
      setLang(p.src_lang);
      setPkg(p);
    });
  }, [id, router]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [pkg?.chats, tab]);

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
      save(() => updatePkg(id, { docs: next.docs, cv: next.cv, template: next.template, accent: next.accent, chats: next.chats }).catch(() => setToast("تعذّر الحفظ. تحقق من الاتصال.")));
      return next;
    });
  };
  const chats = pkg.chats?.[tab]?.length ? pkg.chats[tab] : [{ ai: true, t: tab === "cv" ? `سيرتك جاهزة بالعربية والإنجليزية${hasAd ? " ومفصّلة على الإعلان" : ""}. اطلب أي تعديل وأطبّقه على النسختين.` : "كتبت رسالتك للجهة والمسمى المطلوب بالنسختين. تريد نبرة أكثر رسمية أو أقصر؟" }];

  async function send(text: string) {
    const t = text.trim();
    if (!t || sending) return;
    if (/(ثيم|قالب)/.test(t) && !/(صورة|جدول|عمود|أعمدة|خلفية)/.test(t) && !TEMPLATES.some((x) => t.includes(x.name)) && !ACCENTS.some((a) => a.words.some((w) => t.includes(w)))) {
      setThemeOpen(true);
      const next = [...chats, { ai: false, t }, { ai: true, t: "اختر قالباً ولون لمسة من اللوحة تحت. كل القوالب متوافقة مع ATS." }];
      patch({ chats: { ...pkg!.chats, [tab]: next } });
      setMsg("");
      return;
    }
    setSending(true);
    setMsg("");
    const q = both || /(فقط|only)/i.test(t) ? t : `${t} (${lang === "en" ? "النسخة الإنجليزية فقط" : "النسخة العربية فقط"})`;
    const mid: ChatMsg[] = [...chats, { ai: false, t }];
    patch({ chats: { ...pkg!.chats, [tab]: mid } });
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ msg: q, tab, docs: pkg!.docs, cv: pkg!.cv, ad: pkg!.job_ad, history: chats.slice(-6) }) });
      const out = await r.json();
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
      if (out.patch?.summary) { p.docs = { ...pkg!.docs!, summary: { ...pkg!.docs!.summary, ...out.patch.summary } }; setHl("summary"); setTimeout(() => setHl(null), 1700); }
      patch({ ...p, chats: { ...pkg!.chats, [tab]: [...mid, { ai: true, t: out.reply }] } });
    } catch {
      patch({ chats: { ...pkg!.chats, [tab]: [...mid, { ai: true, t: "ما قدرت أطبّق التعديل الآن. أعد المحاولة." }] } });
    } finally { setSending(false); }
  }

  const addKeyword = (k: string) => send(`أضف «${k}» لسيرتي إن كانت تنطبق عليّ، في المكان المناسب`);
  const kwChips = kw && (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {kw.miss.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <small className="mut">ناقصة · اضغط لإضافتها إن كانت تنطبق عليك</small>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {kw.miss.map((k) => (
              <button key={k} type="button" className="kwadd" disabled={sending} onClick={() => addKeyword(k)} aria-label={`أضف ${k} لسيرتي`}>
                <Icon name="plus" size={14} stroke={2.2} />{k}
              </button>
            ))}
          </div>
        </div>
      )}
      {kw.hit.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <small className="mut">موجودة في سيرتك</small>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{kw.hit.map((k) => <span key={k} className="chip ok"><span aria-hidden="true">✓ </span>{k}</span>)}</div>
        </div>
      )}
    </div>
  );
  const kwHint = kw ? (kw.miss.length ? `ينقصك ${kw.miss.length} من ${kw.total} كلمات مفتاحية في الإعلان. أضف ما ينطبق عليك فقط.` : "سيرتك تحتوي كل الكلمات المفتاحية في الإعلان.") : "";

  const finish = () => { if (!pkg!.downloaded) setAsk(true); else goProfile(); };
  const goProfile = () => router.push(`/profile?saved=${id}`);
  const markDownloaded = () => { if (!pkg!.downloaded) { setPkg({ ...pkg!, downloaded: true }); updatePkg(id, { downloaded: true }).catch(() => {}); } };

  const actions = (
    <>
      <button className="bt b3 sg dsk" onClick={finish}>تم، احفظ في ملفي</button>
      <button className="bt b1 sg dsk" onClick={() => setDl(true)}><Icon name="dl" size={18} />تحميل</button>
    </>
  );

  return (
    <>
      <FlowTop at={3} title="النتيجة" back={`/review/${id}`} right={<div style={{ display: "flex", gap: 8 }}>{actions}</div>} />
      <main className="wrap stack" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: 28, padding: "32px 32px 120px", alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
            <div>
              <h1 style={{ margin: 0, fontSize: "clamp(24px,3.2vw,32px)", fontWeight: 600 }}>{hasAd ? "سيرتك ورسالتك جاهزتان" : "سيرتك جاهزة"}</h1>
              <p className="mut" style={{ margin: "6px 0 0" }}>اكتب أي تعديل تحت التاب، ويتحدّث الملف أمامك.</p>
            </div>
          </div>
          {kw && (
            <details className="mob vc kwm">
              <summary><b className="kwscore">{kw.score}%</b><span>توافق ATS<small className="mut">{kw.miss.length ? ` · ينقصك ${kw.miss.length} كلمات` : " · مكتملة"}</small></span><Icon name="back" size={18} /></summary>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 12 }}><small className="mut" style={{ lineHeight: 1.7 }}>{kwHint}</small>{kwChips}</div>
            </details>
          )}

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
            <>
              {/* المحادثة تحت التاب مباشرة */}
              <section className="vc cd" aria-label={tab === "cv" ? "محادثة تعديل السيرة" : "محادثة تعديل الرسالة"} style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 240, overflowY: "auto" }} aria-live="polite">
                  {chats.map((m, i) => <div key={i} className={`bubble ${m.ai ? "ai" : "me"}`}>{m.t}</div>)}
                  {sending && <div className="bubble ai mut">أطبّق التعديل…</div>}
                  <div ref={endRef} />
                </div>
                <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 2 }}>
                  {QUICK[tab].map((q) => <button key={q} type="button" className="bt sg" style={{ whiteSpace: "nowrap", background: "transparent", border: "1.5px solid var(--inb)", color: "var(--fg)" }} onClick={() => (q.startsWith("غيّر ثيم") ? setThemeOpen((o) => !o) : send(q))}>{q}</button>)}
                </div>
                {themeOpen && (
                  <div style={{ padding: 16, borderRadius: 18, background: "var(--seg)", display: "flex", flexDirection: "column", gap: 12, animation: "up .3s both" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><b style={{ fontWeight: 600 }}>قوالب متوافقة مع ATS</b><button className="lk" style={{ minHeight: 0 }} onClick={() => setThemeOpen(false)}>إغلاق</button></div>
                    <div className="g4" style={{ gap: 8 }}>
                      {TEMPLATES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={pkg.template === t.id} className="bt sg" onClick={() => patch({ template: t.id })} style={{ background: pkg.template === t.id ? "var(--on)" : "var(--in)", color: pkg.template === t.id ? "var(--onf)" : "var(--fg)" }}>{t.name}</button>)}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <small className="mut">لون اللمسة</small>
                      {ACCENTS.map((a) => <button key={a.c} type="button" aria-label={a.name} aria-pressed={pkg.accent === a.c} onClick={() => patch({ accent: a.c })} style={{ width: 34, height: 34, borderRadius: "50%", background: a.c, border: pkg.accent === a.c ? "3px solid var(--fg)" : "3px solid transparent", cursor: "pointer", outlineOffset: 2 }} />)}
                    </div>
                    <small className="mut" style={{ lineHeight: 1.7 }}>نبقي تصميم السيرة بسيطاً لتقرأها أنظمة الفرز بدقة. لإبراز شخصيتك، استخدم ملفك على أثر.</small>
                  </div>
                )}
                <form onSubmit={(e) => { e.preventDefault(); send(msg); }} style={{ display: "flex", gap: 8 }}>
                  <input className="fd" style={{ flex: 1 }} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={tab === "cv" ? "اكتب ما تريد تعديله في سيرتك…" : "اكتب ما تريد تعديله في رسالتك…"} aria-label="طلب التعديل" />
                  <button className="bt b1 ib" type="submit" aria-label="إرسال" disabled={!msg.trim() || sending} style={{ width: 52 }}><Icon name="send" size={20} /></button>
                </form>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, cursor: "pointer" }} className="mut">
                  <input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} style={{ width: 18, height: 18, accentColor: "#4FB3F6" }} />طبّق التعديل على النسختين، العربية وEnglish
                </label>
              </section>

              <div style={{ animation: "fade .4s both" }} key={`${tab}${lang}`}>
                {tab === "cv"
                  ? <CvDoc cv={pkg.cv} docs={pkg.docs} lang={lang} template={pkg.template} accent={pkg.accent} hl={hl} />
                  : <LetterDoc cv={pkg.cv} docs={pkg.docs} lang={lang} template={pkg.template} accent={pkg.accent} hl={hl} ad={pkg.job_ad} />}
              </div>
            </>
          )}
        </div>

        <aside className="dsk" style={{ display: "flex", flexDirection: "column", gap: 16, position: "sticky", top: 100 }}>
          {kw && (
            <div className="vel cd" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}><b key={kw.score} style={{ fontSize: 44, color: "#C9A24B", lineHeight: 1, animation: "pop .4s both" }}>{kw.score}%</b><span className="mut">توافق ATS</span></div>
              <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,.12)", overflow: "hidden" }}><div style={{ height: "100%", width: `${kw.score}%`, background: "#C9A24B", transition: "width .4s cubic-bezier(.2,.8,.2,1)" }} /></div>
              <small className="mut" style={{ lineHeight: 1.7 }}>{kwHint}</small>
            </div>
          )}
          {kw && (
            <div className="vc cd" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><b style={{ fontWeight: 600 }}>كلمات الإعلان</b><span className="chip">{kw.hit.length}/{kw.total}</span></div>
              {kwChips}
              <small className="mut" style={{ lineHeight: 1.7, borderTop: "1px solid var(--line)", paddingTop: 10 }}>النسبة تقدير لتطابق سيرتك مع كلمات {pkg.job_ad!.title ? `إعلان ${pkg.job_ad!.title}` : "الإعلان"}، لأن كل جهة تستخدم نظام فرز مختلفاً.</small>
            </div>
          )}
          <div className="vc cd" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 10 }}>
            <button className="bt b1" onClick={() => setDl(true)}><Icon name="dl" size={18} />تحميل الملفات</button>
            <button className="bt b3" onClick={finish}>تم، احفظ في ملفي</button>
            <small className="mut" style={{ textAlign: "center" }}>كل تعديل يُحفظ تلقائياً في ملفك على أثر.</small>
          </div>
        </aside>
      </main>

      <div className="actbar mob">
        <div className="wrap" style={{ width: "100%" }}>
          <button className="bt b3" style={{ flex: 1 }} onClick={finish}>تم</button>
          <button className="bt b1" style={{ flex: 2 }} onClick={() => setDl(true)}><Icon name="dl" size={18} />تحميل</button>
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
