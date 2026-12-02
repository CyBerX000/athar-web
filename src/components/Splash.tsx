"use client";
import { useEffect, useState } from "react";
import { Mark } from "./ui";

/** موشن الشعار: يظهر مرة واحدة في كل جلسة */
export default function Splash() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem("athar-splash") === "1"; sessionStorage.setItem("athar-splash", "1"); } catch {}
    if (seen) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 2950);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="splash" aria-hidden="true">
      <Mark size={150} color="var(--fg)" animate />
      <div className="w" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
        <div style={{ fontSize: 64, fontWeight: 600, lineHeight: 1 }}>أثر</div>
        <div style={{ direction: "ltr", letterSpacing: ".42em", fontWeight: 500, fontSize: 15, color: "var(--mut)" }}>ATHAR</div>
        <div style={{ marginTop: 10, fontSize: 17, color: "var(--mut)" }}>اترك أثرك</div>
      </div>
    </div>
  );
}
