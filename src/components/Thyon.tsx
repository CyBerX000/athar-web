"use client";
import { useId } from "react";

/**
 * ثيون | Thyon: شخصية الذكاء الاصطناعي في أثر.
 * هولوغرام شبه شفاف بإحساس ثلاثي الأبعاد وحدود نيون، ويحافظ على هوية الشعار:
 * ابتسامة أثر + عينان (نقاط الثاء) + النقطة الذهبية تتنفس جنب رأسه.
 * الحالات: idle (يطفو ويرمش) · think (نقاط الثاء تصعد) · happy (عيون مبتسمة)
 */
export const THYON = { ar: "ثيون", en: "Thyon" };
export type ThyonMood = "idle" | "think" | "happy";

const NEON = "#6FD8FF";
const CREAM = "#F2FBFF";
const GOLD = "#C9A24B";

export default function Thyon({ size = 48, mood = "idle", still = false, title }: { size?: number; mood?: ThyonMood; still?: boolean; title?: string }) {
  const a = !still;
  const id = useId().replace(/:/g, "");
  const g = (n: string) => `${n}${id}`;
  const small = size < 40; // الأحجام الصغيرة: تفاصيل أقل عشان يبقى واضح
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}
      className={a && mood === "idle" ? "ty-fl" : a && mood === "happy" ? "ty-hp" : undefined} style={{ flex: "none", overflow: "visible" }}>
      <defs>
        <radialGradient id={g("hd")} cx="38%" cy="30%" r="78%">
          <stop offset="0" stopColor="#9FE6FF" stopOpacity=".55" />
          <stop offset=".45" stopColor="#2A7FD4" stopOpacity=".42" />
          <stop offset="1" stopColor="#0A2350" stopOpacity=".78" />
        </radialGradient>
        <linearGradient id={g("vs")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#020B1E" stopOpacity=".92" />
          <stop offset="1" stopColor="#0B2A5C" stopOpacity=".88" />
        </linearGradient>
        <linearGradient id={g("ear")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1C5FA8" stopOpacity=".75" />
          <stop offset="1" stopColor="#7FD9FF" stopOpacity=".45" />
        </linearGradient>
        <radialGradient id={g("base")} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor={NEON} stopOpacity=".55" />
          <stop offset="1" stopColor={NEON} stopOpacity="0" />
        </radialGradient>
        <filter id={g("gl")} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation={small ? 1.4 : 2.4} result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <clipPath id={g("cl")}><ellipse cx="60" cy="58" rx="44" ry="40" /></clipPath>
      </defs>

      {/* إسقاط الهولوغرام */}
      {!small && <ellipse cx="60" cy="110" rx="30" ry="5" fill={`url(#${g("base")})`} />}

      {/* السماعات الجانبية */}
      <rect x="7" y="44" width="14" height="28" rx="7" fill={`url(#${g("ear")})`} stroke={NEON} strokeWidth="1.6" opacity=".9" />
      <rect x="99" y="44" width="14" height="28" rx="7" fill={`url(#${g("ear")})`} stroke={NEON} strokeWidth="1.6" opacity=".9" />

      {/* الرأس الشفاف */}
      <ellipse cx="60" cy="58" rx="44" ry="40" fill={`url(#${g("hd")})`} />
      {!small && (
        <g clipPath={`url(#${g("cl")})`} stroke="#A8EBFF" strokeWidth=".8" fill="none" opacity=".22">
          <path d="M16 50 L40 22 L60 30 L82 20 L104 48 M40 22 L46 40 L60 30 L74 40 L82 20 M16 70 L30 90 L60 98 L90 90 L104 70 M30 90 L44 82 M90 90 L76 82" />
        </g>
      )}
      {a && !small && (
        <g clipPath={`url(#${g("cl")})`}><rect className="ty-scan" x="14" y="14" width="92" height="7" fill="#BFF1FF" opacity=".16" /></g>
      )}
      <ellipse cx="60" cy="58" rx="44" ry="40" fill="none" stroke={NEON} strokeWidth="2.2" filter={`url(#${g("gl")})`} />
      {/* لمعة زجاجية */}
      <ellipse cx="40" cy="30" rx="14" ry="6.5" fill="#fff" opacity=".28" transform="rotate(-24 40 30)" />

      {/* الشاشة (الوجه) */}
      <rect x="25" y="38" width="70" height="44" rx="22" fill={`url(#${g("vs")})`} stroke={NEON} strokeWidth="1.3" strokeOpacity=".6" />

      <g filter={`url(#${g("gl")})`}>
        {mood === "happy" ? (
          <>
            <path d="M38 55 Q44 47 50 55" fill="none" stroke={CREAM} strokeWidth="4.5" strokeLinecap="round" />
            <path d="M70 55 Q76 47 82 55" fill="none" stroke={CREAM} strokeWidth="4.5" strokeLinecap="round" />
            <path d="M42 64 Q60 82 78 64" fill="none" stroke={CREAM} strokeWidth="5" strokeLinecap="round" />
          </>
        ) : mood === "think" ? (
          <>
            <ellipse cx="48" cy="54" rx="4.2" ry="5.2" fill={CREAM} />
            <ellipse cx="72" cy="54" rx="4.2" ry="5.2" fill={CREAM} />
            <path d="M51 70 Q60 74 69 70" fill="none" stroke={CREAM} strokeWidth="4" strokeLinecap="round" />
          </>
        ) : (
          <>
            <ellipse className={a ? "ty-bl" : undefined} cx="46" cy="54" rx="5" ry="6" fill={CREAM} />
            <ellipse className={a ? "ty-bl" : undefined} cx="74" cy="54" rx="5" ry="6" fill={CREAM} />
            <path d="M43 65 Q60 80 77 65" fill="none" stroke={CREAM} strokeWidth="4.6" strokeLinecap="round" />
          </>
        )}
      </g>

      {/* التفكير: نقاط الثاء تصعد */}
      {mood === "think" && (
        <g filter={`url(#${g("gl")})`}>
          <circle className={a ? "ty-d1" : undefined} cx="44" cy="8" r="4" fill={CREAM} />
          <circle className={a ? "ty-d2" : undefined} cx="58" cy="4" r="5" fill={CREAM} />
          <circle className={a ? "ty-d3" : undefined} cx="73" cy="1" r="5.5" fill={NEON} />
        </g>
      )}

      {/* النقطة الذهبية تتنفس جنب الرأس */}
      <circle className={a ? "ty-sp" : undefined} cx="106" cy="20" r={small ? 10 : 8.5} fill={GOLD} style={{ filter: "drop-shadow(0 0 4px rgba(201,162,75,.85))" }} />
    </svg>
  );
}

/** صورة صغيرة دائرية: صورة الملف، أو أول حرف من الاسم */
export function Avatar({ src, name, size = 32 }: { src?: string | null; name?: string | null; size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", flex: "none", overflow: "hidden", display: "grid", placeItems: "center", background: "var(--seg)", color: "var(--fg)", fontWeight: 600, fontSize: size * 0.42, border: "1.5px solid var(--line)" }}>
      {src ? <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : (name || "؟").trim().slice(0, 1)}
    </span>
  );
}
