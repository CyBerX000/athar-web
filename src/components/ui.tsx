"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { UnreadDot, useUnread } from "@/lib/unread";

export function Mark({ size = 34, color = "currentColor", animate = false }: { size?: number; color?: string; animate?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className={animate ? "mark-anim" : undefined} style={{ color }}>
      <path className="bw" d="M18 68Q50 98 82 68" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" />
      <circle className="d d1" cx="30" cy="51" r="5.5" fill="currentColor" />
      <circle className="d d2" cx="50" cy="39" r="7.5" fill="currentColor" />
      <circle className="d d3" cx="72" cy="21" r="9.5" fill="#C9A24B" />
    </svg>
  );
}

export function Lockup({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} aria-label="أثر، الرئيسية" style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--fg)", textDecoration: "none" }}>
      <Mark size={34} />
      <span style={{ fontSize: 23, fontWeight: 600, lineHeight: 1 }}>أثر</span>
      <span className="dsk" style={{ width: 1.5, height: 22, background: "currentColor", opacity: 0.3 }} />
      <span className="dsk" style={{ direction: "ltr", letterSpacing: ".32em", fontSize: 12, fontWeight: 500 }}>ATHAR</span>
    </Link>
  );
}

const PATHS: Record<string, string> = {
  doc: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  chat: "M5 5h14v10H10l-4 4v-4H5z",
  ats: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4",
  dl: "M12 4v11M7 11l5 5 5-5M5 20h14",
  up: "M12 15V4M7 9l5-5 5 5M5 20h14",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  folder: "M3 7h6l2 2h10v10H3z",
  x: "M6 6l12 12M18 6L6 18",
  back: "M9 6l6 6-6 6",
  fwd: "M15 6l-6 6 6 6",
  plus: "M12 5v14M5 12h14",
  check: "M5 12l4 4 10-10",
  send: "M19 12H5M11 6l-6 6 6 6",
  edu: "M3 9l9-5 9 5-9 5-9-5zM7 11v5c3 2 7 2 10 0v-5",
  work: "M4 8h16v11H4zM9 8V5h6v3",
  star: "M12 3l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z",
  cert: "M12 15a5 5 0 100-10 5 5 0 000 10zM9 14l-1 7 4-2 4 2-1-7",
  ext: "M10 14L20 4M14 4h6v6M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
  img: "M3 5h18v14H3zM9 10h.01M21 16l-5-5-8 8",
  lock: "M5 11h14v10H5zM8 11V8a4 4 0 018 0v3",
  info: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8h.01",
  smile: "M12 21a9 9 0 100-18 9 9 0 000 18zM8.5 14.5c1.8 2 5.2 2 7 0M9 9.5h.01M15 9.5h.01",
  bell: "M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5h4",
  shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z",
  vol: "M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12",
  gear: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
  undo: "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11",
  mute: "M4 9h4l5-4v14l-5-4H4zM17 9.5l5 5M22 9.5l-5 5",
};

export function Icon({ name, size = 22, stroke = 1.75, color }: { name: keyof typeof PATHS | string; size?: number; stroke?: number; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color || "currentColor"} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] || ""} />
    </svg>
  );
}

type Theme = "dark" | "light";
export function useTheme(): [Theme, () => void] {
  const [t, setT] = useState<Theme>("dark");
  useEffect(() => {
    setT((document.documentElement.dataset.theme as Theme) || "dark");
  }, []);
  const toggle = () => {
    const n: Theme = t === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = n;
    try { localStorage.setItem("athar-theme", n); } catch {}
    setT(n);
  };
  return [t, toggle];
}

export function ThemeToggle() {
  const [t, toggle] = useTheme();
  return (
    <button className="bt ib" type="button" onClick={toggle} aria-label={t === "light" ? "التبديل إلى الوضع الداكن" : "التبديل إلى الوضع الفاتح"}>
      {t === "light" ? (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      )}
    </button>
  );
}

/** مؤشر المراحل: بياناتك ← المراجعة ← النتيجة */
export function Steps({ at }: { at: 1 | 2 | 3 }) {
  const items = ["بياناتك", "المراجعة", "النتيجة"];
  return (
    <ol aria-label="مراحل التجهيز" className="dsk" style={{ display: "flex", gap: 10, listStyle: "none", margin: 0, padding: 0, fontSize: 14 }}>
      {items.map((label, i) => {
        const n = i + 1, done = n < at, cur = n === at;
        return (
          <li key={label} aria-current={cur ? "step" : undefined} style={{ display: "flex", alignItems: "center", gap: 8, color: cur ? "var(--fg)" : "var(--mut)", fontWeight: cur ? 600 : 400 }}>
            {i > 0 && <span aria-hidden="true" style={{ width: 36, height: 1.5, background: n <= at ? "#4FB3F6" : "var(--line)", marginInlineEnd: 8 }} />}
            <span style={{ width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 13, background: cur ? "var(--p)" : done ? "rgba(79,179,246,.18)" : "var(--seg)", color: cur ? "var(--pf)" : done ? "#4FB3F6" : "inherit" }}>
              {done ? <Icon name="check" size={14} stroke={2.6} /> : n}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}

/** الشريط العلوي لصفحات المسار (النموذج، المراجعة، النتيجة) */
export function FlowTop({ at, title, back, right }: { at: 1 | 2 | 3; title: string; back: string; right?: React.ReactNode }) {
  return (
    <header className="top">
      <div className="wrap">
        <div className="dsk"><Lockup /></div>
        <div className="mob" style={{ alignItems: "center", gap: 10, flex: 1 }}>
          <Link className="bt ib" href={back} aria-label="رجوع"><Icon name="back" size={20} stroke={1.9} /></Link>
          <div style={{ flex: 1, fontSize: 17, fontWeight: 600 }}>{title}</div>
          <span className="mut" style={{ fontSize: 13 }}>{at} من 3</span>
        </div>
        <Steps at={at} />
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <ThemeToggle />
          {right ?? <AccountBtn />}
        </div>
      </div>
    </header>
  );
}

function AccountBtn() {
  const unread = useUnread();
  return <span className="avwrap dsk"><Link className="bt ib" href={unread ? "/profile?tab=msgs" : "/profile"} aria-label={unread ? "حسابي، فيه رسائل جديدة" : "حسابي"} style={{ borderRadius: "50%" }}><Icon name="user" /></Link><UnreadDot n={unread} /></span>;
}

/** شريط التنقل السفلي في الجوال */
export function TabBar({ active, loggedIn, onGuest }: { active: "home" | "cv" | "files" | "me"; loggedIn: boolean; onGuest?: () => void }) {
  const tabs: [typeof active, string, string, string][] = [
    ["home", "الرئيسية", "home", "/"],
    ["cv", "سيرتي", "doc", "/start/cv"],
    ["files", "ملفاتي", "folder", "/profile"],
    ["me", "حسابي", "user", "/profile?tab=data"],
  ];
  const ref = useRef<HTMLElement>(null);
  const unread = useUnread();
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const set = () => document.documentElement.style.setProperty("--tabh", `${el.getBoundingClientRect().height}px`);
    set(); const ro = new ResizeObserver(set); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <nav ref={ref} aria-label="التنقل" className="tabbar">
      {tabs.map(([id, label, icon, href]) => {
        const on = id === active;
        const st: React.CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center", gap: 3, padding: "6px 0", minHeight: 52, color: on ? "var(--fg)" : "var(--mut)", fontSize: 11.5, fontWeight: on ? 600 : 500, textDecoration: "none", background: "none", border: 0, font: "inherit", cursor: "pointer" };
        const inner = (
          <>
            <span style={{ position: "relative", width: 52, height: 30, borderRadius: 99, display: "grid", placeItems: "center", background: on ? "var(--seg)" : "transparent" }}><Icon name={icon} />{id === "me" && unread > 0 && <span className="udot" style={{ top: 1, insetInlineEnd: 12 }} />}</span>
            {label}
          </>
        );
        if (!loggedIn && id !== "home") return <button key={id} type="button" onClick={onGuest} style={st}>{inner}</button>;
        return <Link key={id} href={id === "me" && unread ? "/profile?tab=msgs" : href} aria-label={id === "me" && unread ? "حسابي، فيه رسائل جديدة" : undefined} aria-current={on ? "page" : undefined} style={st}>{inner}</Link>;
      })}
    </nav>
  );
}

export function Toast({ msg, onDone }: { msg: string; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 3200); return () => clearTimeout(t); }, [onDone]);
  return <div role="status" className="toast">{msg}</div>;
}
