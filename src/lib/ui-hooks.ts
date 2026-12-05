"use client";
import { useEffect, useState } from "react";

/** يطابق استعلام شاشة (مثل الجوال) ويتحدث مع تغيّر الحجم */
export function useMedia(q: string) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setM(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

/** نص يكتب نفسه حرفاً حرفاً ويتنقل بين الأمثلة (للـplaceholder) */
export function useTypewriter(list: string[], active: boolean) {
  const [txt, setTxt] = useState("");
  const key = list.join("|");
  useEffect(() => {
    if (!active || !list.length) { setTxt(""); return; }
    if (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches) { setTxt(list[0]); return; }
    let i = 0, n = 0, dir = 1, t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const s = list[i % list.length];
      n += dir;
      setTxt(s.slice(0, n));
      if (dir === 1 && n >= s.length) { dir = -1; t = setTimeout(tick, 1700); return; }
      if (dir === -1 && n <= 0) { dir = 1; i++; t = setTimeout(tick, 350); return; }
      t = setTimeout(tick, dir === 1 ? 55 : 22);
    };
    t = setTimeout(tick, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, active]);
  return txt;
}
