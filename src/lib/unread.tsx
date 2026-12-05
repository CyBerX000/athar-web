"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as demoMode from "@/lib/demo";

/**
 * عدد الرسائل الجديدة اللي ما انقرأت (ردود فريق أثر للمستخدم، أو رسائل المستخدمين للإدارة).
 * يتحدّث مع التنبيهات الفورية (athar-msgs / athar-admin) ولما يفتح المحادثة.
 */
let cache = 0, inflight: Promise<void> | null = null;
const subs = new Set<(n: number) => void>();

async function refresh() {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      if (demoMode.active()) { cache = 0; return; }
      const sb = createClient();
      const { data: u } = await sb.auth.getUser();
      if (!u.user) { cache = 0; return; }
      const [{ data: mine }, { data: adm }] = await Promise.all([sb.rpc("my_threads"), sb.rpc("is_admin")]);
      let n = ((mine as { user_unread: boolean }[]) || []).filter((t) => t.user_unread).length;
      if (adm) {
        const { data: st } = await sb.rpc("admin_stats");
        n += (st as { threads_unread?: number } | null)?.threads_unread || 0;
      }
      cache = n;
    } catch { /* نخلي العدد السابق */ }
    finally { subs.forEach((f) => f(cache)); inflight = null; }
  })();
  return inflight;
}

export function useUnread() {
  const [n, setN] = useState(cache);
  useEffect(() => {
    subs.add(setN); refresh();
    const on = () => { setTimeout(refresh, 400); };
    addEventListener("athar-msgs", on); addEventListener("athar-admin", on); addEventListener("focus", on);
    return () => { subs.delete(setN); removeEventListener("athar-msgs", on); removeEventListener("athar-admin", on); removeEventListener("focus", on); };
  }, []);
  return n;
}

/** النقطة الذهبية فوق صورة الحساب */
export function UnreadDot({ n }: { n: number }) {
  if (!n) return null;
  return <span className="udot" aria-hidden="true" />;
}
