"use client";
import { useEffect, useState } from "react";
import * as demo from "@/lib/demo";

/** شريط الحساب التجريبي: الوقت المتبقي وزر الإنهاء، وينهي الجلسة تلقائياً عند انتهاء الوقت */
export default function DemoBar() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const exp = demo.expiry();
      if (exp === null) {
        if (left !== null) demo.end("expired");
        else demo.wipe();
        return;
      }
      setLeft(exp - Date.now());
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [left]);
  if (left === null) return null;
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  const low = left < 3 * 60000;
  return (
    <div role="status" className="demobar" data-low={low || undefined}>
      <span className="dot" aria-hidden="true" />
      <span><b>حساب تجريبي</b><span className="dsk-i"> · لا يُحفظ شيء، وتُحذف البيانات عند الخروج</span></span>
      <span style={{ marginInlineStart: "auto", direction: "ltr", fontVariantNumeric: "tabular-nums", fontWeight: 600 }} aria-label={`باقي ${m} دقيقة`}>
        {String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}
      </span>
      <button type="button" onClick={() => demo.end("logout")}>إنهاء التجربة</button>
    </div>
  );
}
