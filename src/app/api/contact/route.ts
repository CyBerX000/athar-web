import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { notifyAdmin, notifySenderReceived } from "@/lib/mail";
import { rpcMessage } from "@/lib/rpc-errors";

export const runtime = "nodejs";

/** «تواصل معنا»: ينشئ محادثة، ينبّه الإدارة، ويرسل للمرسل تأكيداً برابط المحادثة */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, string>;
  // حقل مخفي: الروبوتات تعبّيه، البشر ما يشوفونه
  if (b.website) return NextResponse.json({ ok: true });
  const sb = await createClient();
  const { data, error } = await sb.rpc("contact_create", { p_name: b.name || "", p_email: b.email || "", p_kind: b.kind || "", p_body: b.body || "" });
  if (error) return NextResponse.json({ error: rpcMessage(error) }, { status: 400 });
  const r = data as { id: string; token: string; registered: boolean };
  const name = (b.name || "").trim(), email = (b.email || "").trim().toLowerCase(), body = (b.body || "").trim();
  await Promise.all([
    notifyAdmin({ id: r.id, name, email, kind: b.kind, body, isNew: true }),
    notifySenderReceived({ name, email, token: r.token, body, registered: r.registered }),
  ]);
  return NextResponse.json({ ok: true, token: r.token, registered: r.registered });
}
