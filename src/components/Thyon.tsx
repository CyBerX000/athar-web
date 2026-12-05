"use client";

/**
 * ثيون | Thyon — شخصية الذكاء الاصطناعي في أثر، مأخوذة من الشعار نفسه:
 * قوس الابتسامة + نقاط الثاء (عيون) + النقطة الذهبية (الشرارة).
 * الحالات: idle (يطفو ويرمش) · think (نقاط الثاء تصعد) · happy (عيون مبتسمة وشرارة)
 */
export const THYON = { ar: "ثيون", en: "Thyon" };
export type ThyonMood = "idle" | "think" | "happy";

export default function Thyon({ size = 48, mood = "idle", still = false, title }: { size?: number; mood?: ThyonMood; still?: boolean; title?: string }) {
  const a = !still;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}
      className={a && mood === "idle" ? "ty-fl" : a && mood === "happy" ? "ty-hp" : undefined} style={{ flex: "none", overflow: "visible" }}>
      <circle cx="60" cy={mood === "think" ? 64 : 60} r={mood === "think" ? 46 : 52} fill="#0A1A33" />
      <circle cx="60" cy={mood === "think" ? 64 : 60} r={mood === "think" ? 46 : 52} fill="none" stroke="#2B5BA8" strokeWidth="4" opacity=".55" />
      {mood === "happy" ? (
        <>
          <path d="M37 56 Q44 47 51 56" fill="none" stroke="#F7F3E9" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M69 56 Q76 47 83 56" fill="none" stroke="#F7F3E9" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M34 68 Q60 98 86 68" fill="none" stroke="#F7F3E9" strokeWidth="7" strokeLinecap="round" />
          <circle className={a ? "ty-sp" : undefined} cx="94" cy="22" r="10" fill="#C9A24B" />
          <circle className={a ? "ty-sp" : undefined} cx="22" cy="30" r="4" fill="#4FB3F6" />
        </>
      ) : mood === "think" ? (
        <>
          <ellipse cx="49" cy="56" rx="5" ry="6" fill="#F7F3E9" />
          <ellipse cx="73" cy="56" rx="5" ry="6" fill="#F7F3E9" />
          <path d="M50 81 Q60 85 70 81" fill="none" stroke="#F7F3E9" strokeWidth="5" strokeLinecap="round" />
          <circle className={a ? "ty-d1" : undefined} cx="38" cy="15" r="5" fill="#F7F3E9" />
          <circle className={a ? "ty-d2" : undefined} cx="56" cy="11" r="6.5" fill="#F7F3E9" />
          <circle className={a ? "ty-d3" : undefined} cx="76" cy="7" r="8" fill="#C9A24B" />
        </>
      ) : (
        <>
          <ellipse className={a ? "ty-bl" : undefined} cx="44" cy="54" rx="5.5" ry="6.5" fill="#F7F3E9" />
          <ellipse className={a ? "ty-bl" : undefined} cx="74" cy="54" rx="5.5" ry="6.5" fill="#F7F3E9" />
          <path d="M38 72 Q59 90 82 72" fill="none" stroke="#F7F3E9" strokeWidth="6" strokeLinecap="round" />
          <circle className={a ? "ty-sp" : undefined} cx="92" cy="24" r="9" fill="#C9A24B" />
        </>
      )}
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
