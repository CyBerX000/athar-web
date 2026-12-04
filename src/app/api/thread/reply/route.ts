import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { notifyAdmin } from "@/lib/mail";
import { rpcMessage } from "@/lib/rpc-errors";

export const runtime = "nodejs";

/** رد المستخدم أو الزائر داخل المحادثة (بالرابط السري) */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { token?: string; body?: string };
  if (!b.token || !/^[a-f0-9]{48}$/.test(b.token)) return NextResponse.json({ error: rpcMessage({ message: "not_found" }) }, { status: 404 });
  const sb = await createClient();
  const { data, error } = await sb.rpc("thread_user_reply", { p_token: b.token, p_body: b.body || "" });
  if (error) return NextResponse.json({ error: rpcMessage(error) }, { status: 400 });
  const r = data as { id: string; name: string; email: string; kind: string; thread: unknown };
  await notifyAdmin({ id: r.id, name: r.name, email: r.email, kind: r.kind, body: (b.body || "").trim(), isNew: false });
  return NextResponse.json({ ok: true, thread: r.thread });
}
