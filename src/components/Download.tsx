"use client";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Icon, Mark } from "./ui";
import { CvDoc, LetterDoc } from "./Docs";
import { useInstall } from "@/lib/pwa";
import type { Lang, Pkg } from "@/lib/types";

type Kind = "cv" | "letter";
const fname = (p: Pkg, k: Kind, l: Lang) => {
  const n = (p.cv.personal.name[l] || p.cv.personal.name.ar || p.cv.personal.name.en || "athar").trim().replace(/\s+/g, "-");
  return l === "ar" ? `${k === "cv" ? "سيرة" : "رسالة"}-${n}-عربي` : `${k === "cv" ? "CV" : "Cover-Letter"}-${n}-EN`;
};

/** Word في المرحلة الأولى: مستند HTML يفتحه Word مباشرة (.doc). المرحلة 3: ملف docx حقيقي */
function wordBlob(html: string, lang: Lang) {
  const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>body{font-family:'IBM Plex Sans Arabic',Arial,sans-serif;color:#0A1A33;font-size:11pt;line-height:1.6;direction:${lang === "ar" ? "rtl" : "ltr"}}h4{font-size:12pt;margin:12pt 0 4pt;border-bottom:1px solid #ddd5c2}ul{margin:2pt 0}</style></head><body>${html}</body></html>`;
  return new Blob(["﻿", doc], { type: "application/msword" });
}

export default function Download({ pkg, onClose, onDone, goProfile }: { pkg: Pkg; onClose: () => void; onDone: () => void; goProfile: () => void }) {
  const hasLetter = !!pkg.job_ad;
  const [files, setFiles] = useState<Record<Kind, boolean>>({ cv: true, letter: hasLetter });
  const [langs, setLangs] = useState<Record<Lang, boolean>>({ ar: pkg.src_lang === "ar", en: pkg.src_lang === "en" });
  const [fmt, setFmt] = useState<"pdf" | "word">("pdf");
  const [done, setDone] = useState(false);
  const [printSet, setPrintSet] = useState<[Kind, Lang][]>([]);
  const inst = useInstall();
  const [iosHelp, setIosHelp] = useState(false);
  const firstTime = !pkg.downloaded;

  const sel: [Kind, Lang][] = (["cv", "letter"] as Kind[]).filter((k) => files[k]).flatMap((k) => (["ar", "en"] as Lang[]).filter((l) => langs[l]).map((l) => [k, l] as [Kind, Lang]));
  const err = !files.cv && !files.letter ? "اختر ملفاً واحداً على الأقل." : !langs.ar && !langs.en ? "اختر لغة واحدة على الأقل." : "";
  const countLabel = ["لا ملفات محددة", "ملف واحد", "ملفان", "3 ملفات", "4 ملفات"][sel.length];

  function run() {
    if (err) return;
    if (fmt === "word") {
      sel.forEach(([k, l], i) => {
        const el = document.getElementById(`dl-${k}-${l}`);
        if (!el) return;
        const url = URL.createObjectURL(wordBlob(el.innerHTML, l));
        setTimeout(() => { const a = document.createElement("a"); a.href = url; a.download = `${fname(pkg, k, l)}.doc`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000); }, i * 350);
      });
    } else {
      flushSync(() => setPrintSet(sel));
      const t = document.title;
      document.title = sel.length === 1 ? fname(pkg, sel[0][0], sel[0][1]) : `أثر-${fname(pkg, "cv", sel[0][1])}`;
      window.print();
      document.title = t;
    }
    setDone(true);
    onDone();
  }

  const Opt = ({ on, toggle, label, hint, disabled, radio }: { on: boolean; toggle: () => void; label: string; hint: string; disabled?: boolean; radio?: boolean }) => (
    <button type="button" role={radio ? "radio" : "checkbox"} aria-checked={on} disabled={disabled} onClick={toggle} className="vc"
      style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 18, border: `1.5px solid ${on ? "#4FB3F6" : "transparent"}`, background: on ? "var(--seg)" : "var(--in)", boxShadow: "var(--insh)", color: "var(--fg)", font: "inherit", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1, textAlign: "start", width: "100%" }}>
      <span style={{ width: 22, height: 22, borderRadius: radio ? "50%" : 7, border: `2px solid ${on ? "#4FB3F6" : "var(--inb)"}`, background: on ? "#4FB3F6" : "transparent", display: "grid", placeItems: "center", color: "#0A1A33", flex: "none" }}>{on && <Icon name="check" size={13} stroke={3} />}</span>
      <span style={{ flex: 1 }}><b style={{ fontWeight: 600, display: "block" }}>{label}</b><small className="mut">{hint}</small></span>
    </button>
  );

  return (
    <>
      <div className="overlay" role="dialog" aria-modal="true" aria-label="تحميل ملفاتك" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="modal" style={{ width: 560 }}>
          {!done ? (
            <>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1 }}><h2 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>تحميل ملفاتك</h2><p className="mut" style={{ margin: "4px 0 0" }}>اختر ما تريد تحميله، وباللغة والصيغة المناسبة.</p></div>
                <button className="bt ib" aria-label="إغلاق" onClick={onClose}><Icon name="x" size={20} /></button>
              </div>
              <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}><legend className="lb" style={{ marginBottom: 8 }}>الملفات</legend>
                <Opt on={files.cv} toggle={() => setFiles((f) => ({ ...f, cv: !f.cv }))} label="السيرة الذاتية" hint="متوافقة مع ATS" />
                <Opt on={files.letter} disabled={!hasLetter} toggle={() => setFiles((f) => ({ ...f, letter: !f.letter }))} label="رسالة التغطية" hint={hasLetter ? "للجهة والمسمى المطلوب" : "تحتاج إعلان وظيفة"} />
              </fieldset>
              <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="lb" style={{ marginBottom: 8 }}>اللغة</legend>
                <div className="g2" style={{ gap: 8 }}>
                  <Opt on={langs.ar} toggle={() => setLangs((l) => ({ ...l, ar: !l.ar }))} label="العربية" hint="من اليمين لليسار" />
                  <Opt on={langs.en} toggle={() => setLangs((l) => ({ ...l, en: !l.en }))} label="English" hint="Left to right" />
                </div>
              </fieldset>
              <fieldset role="radiogroup" style={{ border: 0, padding: 0, margin: 0 }}><legend className="lb" style={{ marginBottom: 8 }}>الصيغة</legend>
                <div className="g2" style={{ gap: 8 }}>
                  <Opt radio on={fmt === "pdf"} toggle={() => setFmt("pdf")} label="PDF" hint="الأنسب للتقديم والإرسال" />
                  <Opt radio on={fmt === "word"} toggle={() => setFmt("word")} label="Word" hint="إن أردت التعديل عليه بنفسك" />
                </div>
              </fieldset>
              <div className="mut" style={{ fontSize: 13.5, lineHeight: 1.8 }}>
                {err ? <span role="alert" style={{ color: "#E5867A" }}>{err}</span> : <>سيُحمَّل {countLabel}: {sel.map(([k, l]) => fname(pkg, k, l)).join("، ")}</>}
                {fmt === "pdf" && !err && <div>يفتح المتصفح نافذة الطباعة: اختر «حفظ كـ PDF».</div>}
              </div>
              <button className="bt b1" onClick={run} disabled={!!err} style={{ width: "100%" }}>{sel.length > 1 ? `تحميل ${countLabel}` : "تحميل"}</button>
            </>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16, alignItems: "center", textAlign: "center" }}>
              <span style={{ width: 72, height: 72, borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(201,162,75,.18)", color: "#C9A24B", animation: "pop .5s both" }}><Icon name="check" size={34} stroke={2.4} /></span>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>تم تحميل ملفاتك</h2>
              <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>{sel.length === 1 ? `نزل ملفك بصيغة ${fmt === "pdf" ? "PDF" : "Word"}،` : `نزلت ملفاتك بصيغة ${fmt === "pdf" ? "PDF" : "Word"}،`} وتبقى محفوظة في ملفك على أثر لتعود إليها متى شئت.</p>
              {firstTime && inst.available && (
                <div className="vel" style={{ width: "100%", padding: 18, borderRadius: 22, display: "flex", alignItems: "center", gap: 14, textAlign: "start", animation: "up .4s .2s both" }}>
                  <span style={{ width: 52, height: 52, borderRadius: 14, background: "#0A1A33", display: "grid", placeItems: "center", color: "#F7F3E9", flex: "none" }}><Mark size={34} /></span>
                  <span style={{ flex: 1 }}><b style={{ fontWeight: 600, display: "block" }}>ثبّت أثر على شاشتك</b><small className="mut">{iosHelp ? "اضغط زر المشاركة في Safari، ثم «إضافة إلى الشاشة الرئيسية»." : "افتحه من أيقونته، بدون متجر وبدون تحميل"}</small></span>
                  <button className="bt b1 sg" onClick={async () => { if (inst.canPrompt) await inst.prompt(); else setIosHelp(true); }}>تثبيت</button>
                </div>
              )}
              <div style={{ display: "flex", gap: 10, width: "100%", flexWrap: "wrap" }}>
                <button className="bt b1" style={{ flex: 1 }} onClick={goProfile}>تم، انتقل إلى ملفي</button>
                <button className="bt b3" style={{ flex: 1 }} onClick={onClose}>العودة للتعديل</button>
              </div>
              <small className="mut">لم يبدأ التحميل؟ <button className="lk" style={{ minHeight: 0 }} onClick={run}>حمّل مرة أخرى</button></small>
            </div>
          )}
        </div>
      </div>

      {/* نسخ مخفية للتصدير */}
      <div aria-hidden="true" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
        {(["cv", "letter"] as Kind[]).flatMap((k) => (["ar", "en"] as Lang[]).map((l) => (
          <div key={`${k}${l}`} id={`dl-${k}-${l}`}>
            {k === "cv" ? <CvDoc cv={pkg.cv} docs={pkg.docs} lang={l} template={pkg.template} accent={pkg.accent} /> : <LetterDoc cv={pkg.cv} docs={pkg.docs} lang={l} template={pkg.template} accent={pkg.accent} ad={pkg.job_ad} />}
          </div>
        )))}
      </div>
      <div className="print-area">
        {printSet.map(([k, l], i) => (
          <div key={`${k}${l}`} className={i < printSet.length - 1 ? "print-break" : undefined}>
            {k === "cv" ? <CvDoc cv={pkg.cv} docs={pkg.docs} lang={l} template={pkg.template} accent={pkg.accent} /> : <LetterDoc cv={pkg.cv} docs={pkg.docs} lang={l} template={pkg.template} accent={pkg.accent} ad={pkg.job_ad} />}
          </div>
        ))}
      </div>
    </>
  );
}
