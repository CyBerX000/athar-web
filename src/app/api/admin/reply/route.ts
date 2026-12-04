import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { notifyUserReply } from "@/lib/mail";
import { rpcMessage } from "@/lib/rpc-errors";

export const runtime = "nodejs";

/** رد الإدارة: يُحفظ في المحادثة ويوصل للمستخدم على بريده (الصلاحية تتحقق منها قاعدة البيانات) */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; body?: string };
  const sb = await createClient();
  const { data, error } = await sb.rpc("admin_reply", { p_id: b.id, p_body: b.body || "" });
  if (error) return NextResponse.json({ error: rpcMessage(error) }, { status: error.message.includes("forbidden") ? 403 : 400 });
  const r = data as { email: string; name: string; token: string; registered: boolean; thread: unknown };
  const mailed = await notifyUserReply({ name: r.name, email: r.email, token: r.token, body: (b.body || "").trim(), registered: r.registered });
  return NextResponse.json({ ok: true, mailed, thread: r.thread });
}
