"use client";
import { useEffect, useRef } from "react";
import { createClient } from "./supabase/client";

/**
 * التنبيهات الفورية عبر Supabase Realtime (Broadcast).
 * الإشارة ما تحمل أي نص رسالة: مجرد «حدّث» على قناة سرية مربوطة برابط المحادثة.
 * المحتوى نفسه يُجلب بعدها عبر الدوال المحمية. فلو التقط أحد الإشارة ما يستفيد شي.
 *   t:<token>    ← تنبيهات المحادثة لصاحبها
 *   athar-admin  ← تنبيهات الإدارة (فيها معرّف المحادثة ونوع الحدث فقط)
 */
export type Ping = { kind: "reply" | "new" | "read" | "react"; id?: string };
export const ADMIN_CH = "athar-admin";
export const threadCh = (token: string) => `t:${token}`;

/** إرسال إشارة عبر واجهة Broadcast (بدون فتح اتصال) */
export async function ping(topics: string[], payload: Ping) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !topics.length) return;
  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: key, authorization: `Bearer ${key}` },
      body: JSON.stringify({ messages: topics.map((topic) => ({ topic, event: "ping", payload, private: false })) }),
      keepalive: true,
    });
  } catch { /* التنبيه الفوري تحسين، مو شرط: الإيميل يوصل على كل حال */ }
}

/** الاستماع لقنوات؛ cb يُستدعى مع اسم القناة والإشارة */
export function useLive(topics: string[], cb: (topic: string, p: Ping) => void) {
  const fn = useRef(cb);
  useEffect(() => { fn.current = cb; });
  const key = topics.join("|");
  useEffect(() => {
    if (!key) return;
    const sb = createClient();
    const chans = key.split("|").map((t) =>
      sb.channel(t, { config: { broadcast: { self: false } } })
        .on("broadcast", { event: "ping" }, (m) => fn.current(t, (m.payload || {}) as Ping))
        .subscribe(),
    );
    return () => { chans.forEach((c) => sb.removeChannel(c)); };
  }, [key]);
}

/** ينفّذ fn الحين إذا الصفحة ظاهرة، أو أول ما ترجع ظاهرة (عشان «قُرئت» ما تنحسب والتبويب مخفي) */
export function whenVisible(fn: () => void) {
  if (typeof document === "undefined" || document.visibilityState === "visible") return fn();
  const on = () => { if (document.visibilityState === "visible") { document.removeEventListener("visibilitychange", on); fn(); } };
  document.addEventListener("visibilitychange", on);
}
