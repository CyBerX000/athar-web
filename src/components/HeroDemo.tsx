"use client";
import { useEffect, useRef, useState } from "react";
import Thyon from "./Thyon";

/**
 * عرض توضيحي متكرر في الصفحة الرئيسية (مو نموذج حقيقي):
 * ١ إدخال البيانات ← ٢ ثيون يكتب السيرة بصيغة ATS ← ٣ مطابقة الإعلان وحساب التوافق ← ٤ التعديل بالمحادثة
 */
const STEPS = [
  { at: 0, end: 3200, cap: "اكتب بياناتك أو ارفع سيرتك" },
  { at: 3200, end: 6400, cap: "ثيون يرتّبها بصيغة ATS" },
  { at: 6400, end: 9800, cap: "يطابقها مع الإعلان ويحسب التوافق" },
  { at: 9800, end: 14000, cap: "وعدّل أي شي بالمحادثة" },
];
const CYCLE = 14800;
const NAME = "سارة العتيبي", TITLE = "مديرة مشاريع";
const BARS = [90, 76, 84, 60, 72, 50];
const KW = ["إدارة المشاريع", "PMP", "Agile", "Jira"];
const ASK = "اجعل الملخص أقصر وأبرز خبرتي في الإدارة";
const STATIC = 13200; // الحالة الثابتة لمن يفضّل تقليل الحركة

const typed = (s: string, t: number, from: number, speed = 95) => s.slice(0, Math.max(0, Math.min(s.length, Math.floor((t - from) / speed))));
const clamp = (x: number) => Math.max(0, Math.min(1, x));

export default function HeroDemo() {
  const [t, setT] = useState(0);
  const [reduce, setReduce] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduce(rm);
    if (rm) { setT(STATIC); return; }
    let vis = true, cur = 0, last = performance.now(), id = 0;
    const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; });
    if (box.current) io.observe(box.current);
    const loop = () => {
      // نوقف الحساب لما يكون خارج الشاشة أو التبويب مخفي
      const now = performance.now();
      if (vis && !document.hidden) { cur = (cur + Math.min(now - last, 200)) % CYCLE; setT(cur); }
      last = now;
      id = window.setTimeout(loop, 70);
    };
    loop();
    return () => { clearTimeout(id); io.disconnect(); };
  }, []);

  const step = STEPS.findIndex((s) => t >= s.at && t < s.end);
  const fading = t > 14000;

  // ١: الاسم والمسمى
  const name = typed(NAME, t, 300), title = typed(TITLE, t, 1700);
  const typingName = t < 1700 && name.length < NAME.length, typingTitle = t >= 1700 && t < 3200;
  // ٢: الأسطر
  const thinking = t >= 3200 && t < 5300;
  // ٣: الكلمات والنسبة
  const kwShown = KW.filter((_, i) => t >= 6600 + i * 420).length;
  const kwOk = KW.filter((_, i) => t >= 7300 + i * 420).length;
  const score = Math.round(92 * clamp((t - 7200) / 2000));
  // ٤: المحادثة
  const ask = typed(ASK, t, 10000, 45);
  const think2 = t >= 12000 && t < 12800;
  const done = t >= 12800;

  return (
    <div ref={box} aria-hidden="true" className="hd-fade hd-root" style={{ position: "relative", minHeight: 470, animation: "up .7s .25s both", opacity: fading ? 0 : 1, pointerEvents: "none", userSelect: "none" }}>
      {/* شريط الخطوات: يوضح إنه عرض مو نموذج */}
      <div className="hd-cap" style={{ marginBottom: 12 }}>
        <span className="pill"><i />عرض توضيحي</span>
        <div className="hd-steps">
          {STEPS.map((s, i) => <span key={i} className={reduce ? "done" : i < step ? "done" : i === step ? "on" : ""} style={{ ["--d" as string]: `${s.end - s.at}ms` }} />)}
        </div>
        <span className="mut" style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          <b style={{ color: "var(--fg)", fontWeight: 600 }}>{(reduce ? 4 : step + 1).toLocaleString("ar-EG")}.</b> {STEPS[reduce ? 3 : Math.max(0, step)].cap}
        </span>
      </div>

      <div className="hd-wrap" style={{ position: "relative", minHeight: 430 }}>
        <div className="vel hd-card" style={{ position: "absolute", borderRadius: 30, padding: 22, display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="hd-tabs" style={{ width: 220, display: "grid", gridTemplateColumns: "1fr 1fr", background: "rgba(255,255,255,.08)", borderRadius: 14, padding: 4, fontSize: 14, fontWeight: 600, textAlign: "center" }}>
            <span style={{ background: "#F7F3E9", color: "#0A1A33", borderRadius: 11, padding: "9px 0" }}>السيرة</span><span style={{ padding: "9px 0", opacity: 0.7 }}>الرسالة</span>
          </div>

          <div style={{ background: "#F7F3E9", color: "#0A1A33", borderRadius: 8, padding: 20, flex: 1, display: "flex", flexDirection: "column", gap: 9, position: "relative" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 28 }}>
              <b style={{ fontSize: 18 }}>{name}{typingName && <span className="hd-caret" />}</b>
              {t >= 5300 && <span className="chip gold" style={{ animation: "up .35s both" }}>✓ متوافقة مع ATS</span>}
              {thinking && <Thyon size={30} mood="think" />}
            </div>
            <span style={{ fontSize: 13, opacity: 0.7, minHeight: 18 }}>{title}{typingTitle && <span className="hd-caret" />}</span>
            {BARS.map((w, i) => {
              const p = clamp((t - 3400 - i * 300) / 400);
              const hl = i === 0 && t >= 12800;
              return <span key={i} className="hd-bar" style={{ width: `${(hl ? w * 0.7 : w) * p}%`, background: hl ? "#C9A24B" : i % 3 === 0 ? "#143266" : "#d9d2c2", opacity: i % 3 === 0 && !hl ? 0.85 : 1, boxShadow: hl ? "0 0 0 4px rgba(201,162,75,.25)" : "none" }} />;
            })}
            {kwShown > 0 && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: "auto", alignItems: "center" }}>
                <span style={{ fontSize: 12, opacity: 0.7 }}>الإعلان يطلب:</span>
                {KW.slice(0, kwShown).map((k, i) => <span key={k} className={`hd-kw${i < kwOk ? " ok" : ""}`} style={{ borderColor: i < kwOk ? undefined : "rgba(10,26,51,.25)" }}>{i < kwOk ? "✓ " : ""}{k}</span>)}
              </div>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8, minHeight: 50 }} className="hd-chat">
            {t >= 9800 && (
              <div style={{ alignSelf: "flex-start", background: "rgba(255,255,255,.12)", borderRadius: 16, padding: "10px 14px", fontSize: 14, animation: "up .3s both" }}>
                {ask || " "}{t < 11800 && <span className="hd-caret" />}
              </div>
            )}
            {think2 && <Thyon size={30} mood="think" />}
            {done && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, animation: "up .3s both" }}>
                <Thyon size={30} mood="happy" still />
                <span style={{ background: "#F7F3E9", color: "#0A1A33", borderRadius: 16, padding: "8px 12px", fontSize: 13.5 }}>تم! قصّرت الملخص وأبرزت الإدارة ✨</span>
              </div>
            )}
          </div>
        </div>

        <div className="vc hd-score" style={{ position: "absolute", padding: "14px 18px", borderRadius: 20, display: "flex", alignItems: "center", gap: 12 }}>
          <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true" style={{ transform: "rotate(-90deg)" }}>
            <circle cx="23" cy="23" r="19" fill="none" stroke="var(--line)" strokeWidth="5" />
            <circle cx="23" cy="23" r="19" fill="none" stroke="#C9A24B" strokeWidth="5" strokeLinecap="round" strokeDasharray={119.4} strokeDashoffset={119.4 * (1 - score / 100)} style={{ transition: "stroke-dashoffset .1s linear" }} />
          </svg>
          <div>
            <b style={{ fontSize: 24, color: "#C9A24B", fontVariantNumeric: "tabular-nums" }}>{score > 0 ? `${score}%` : "—"}</b>
            <div className="mut" style={{ fontSize: 12.5 }}>توافق ATS مع الإعلان</div>
          </div>
        </div>
      </div>
    </div>
  );
}
