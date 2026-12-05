import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type Kind = "extract" | "gen" | "chat" | "help";
const LIMITS: Record<Kind, number> = {
  extract: Number(process.env.AI_LIMIT_EXTRACT || 8),
  gen: Number(process.env.AI_LIMIT_GEN || 6),
  chat: Number(process.env.AI_LIMIT_CHAT || 60),
  help: Number(process.env.AI_LIMIT_HELP || 10),
};
const KIND_AR: Record<Kind, string> = { extract: "قراءة الملفات", gen: "إنشاء الملفات", chat: "التعديل بالمحادثة", help: "أسئلة ثيون" };

// عدّادات الحساب التجريبي: في ذاكرة الخادم لكل جلسة (تقريبية، ويكفي ذلك للتجربة)
const demoUse = new Map<string, number>();

/** يتأكد أن الطلب من مستخدم مسجّل أو جلسة تجريبية سارية، ويحسب الاستخدام اليومي */
export async function guard(kind: Kind): Promise<{ ok: true; demo: boolean } | { ok: false; res: NextResponse }> {
  const jar = await cookies();
  const demoExp = Number(jar.get("athar-demo")?.value || 0);
  if (demoExp > Date.now()) {
    const k = `${demoExp}:${kind}`, n = (demoUse.get(k) || 0) + 1;
    if (n > LIMITS[kind]) return { ok: false, res: limitRes(kind) };
    demoUse.set(k, n);
    if (demoUse.size > 5000) demoUse.clear();
    return { ok: true, demo: true };
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return { ok: true, demo: false };
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { ok: false, res: NextResponse.json({ error: "auth" }, { status: 401 }) };
  const { data, error } = await sb.rpc("ai_bump", { p_kind: kind, p_limit: LIMITS[kind] });
  if (error) { console.error("[ai] usage counter", error.message); return { ok: true, demo: false }; }
  if (data === null) return { ok: false, res: limitRes(kind) };
  return { ok: true, demo: false };
}

function limitRes(kind: Kind) {
  return NextResponse.json({ error: "limit", message: `وصلت للحد اليومي في ${KIND_AR[kind]} (${LIMITS[kind]} مرات). يتجدد الحد غداً.` }, { status: 429 });
}
