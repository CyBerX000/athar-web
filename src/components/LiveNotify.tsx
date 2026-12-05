"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./ui";
import { createClient } from "@/lib/supabase/client";
import * as demoMode from "@/lib/demo";
import { sfx } from "@/lib/sound";
import { ADMIN_CH, threadCh, useLive, type Ping } from "@/lib/live";

type Mine = { token: string; user_unread: boolean; last_sender: "user" | "admin" };

/**
 * تنبيه فوري داخل أثر في أي صفحة:
 * - للمستخدم المسجّل: «وصلك رد من فريق أثر» لما ترد الإدارة على وحدة من محادثاته.
 * - للإدارة: «رسالة جديدة» أو «رد جديد» خارج لوحة التحكم.
 * (داخل صفحة المحادثة أو لوحة التحكم تتحدّث الصفحة نفسها بدون شريط)
 */
export default function LiveNotify() {
  const path = usePathname();
  const [tokens, setTokens] = useState<string[]>([]);
  const [admin, setAdmin] = useState(false);
  const [bar, setBar] = useState<null | { text: string; href: string }>(null);

  const refresh = useCallback(async () => {
    if (demoMode.active()) return;
    const sb = createClient();
    const { data: u } = await sb.auth.getUser();
    if (!u.user) { setTokens([]); setAdmin(false); return; }
    const [{ data: mine }, { data: isAdm }] = await Promise.all([sb.rpc("my_threads"), sb.rpc("is_admin")]);
    setTokens(((mine as Mine[]) || []).map((t) => t.token));
    setAdmin(!!isAdm);
  }, []);

  useEffect(() => { refresh(); }, [refresh, path]);
  useEffect(() => {
    const on = () => refresh();
    addEventListener("athar-msgs-new", on); return () => removeEventListener("athar-msgs-new", on);
  }, [refresh]);

  useLive(tokens.map(threadCh), (topic, p: Ping) => {
    window.dispatchEvent(new Event("athar-msgs")); // تحديث «رسائلي» والشارات
    const token = topic.slice(2);
    if (p.kind !== "reply" || path === `/m/${token}`) return;
    setBar({ text: "وصلك رد من فريق أثر", href: `/m/${token}?open=1` });
  });

  useLive(admin ? [ADMIN_CH] : [], (_t, p: Ping) => {
    window.dispatchEvent(new Event("athar-admin"));
    if (path.startsWith("/admin") || (p.kind !== "new" && p.kind !== "reply")) return;
    setBar({ text: p.kind === "new" ? "رسالة جديدة في لوحة التحكم" : "رد جديد على محادثة", href: `/admin?tab=msgs${p.id ? `&t=${p.id}` : ""}` });
  });

  useEffect(() => { if (bar) sfx.notify(); }, [bar]);
  useEffect(() => { if (!bar) return; const t = setTimeout(() => setBar(null), 9000); return () => clearTimeout(t); }, [bar]);

  if (!bar) return null;
  return (
    <div className="livebar" role="status" aria-live="polite">
      <span className="icn" style={{ width: 36, height: 36, borderRadius: 12, background: "rgba(201,162,75,.18)", color: "#C9A24B" }}><Icon name="bell" size={18} /></span>
      <b>{bar.text}</b>
      <Link className="bt b1 sg" href={bar.href} onClick={() => setBar(null)} style={{ minHeight: 36 }}>فتح</Link>
      <button className="bt ib" aria-label="إغلاق التنبيه" onClick={() => setBar(null)} style={{ width: 36, height: 36 }}><Icon name="x" size={16} /></button>
    </div>
  );
}
