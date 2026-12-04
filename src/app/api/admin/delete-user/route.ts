import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { notifyAccountDeleted } from "@/lib/mail";
import { rpcMessage } from "@/lib/rpc-errors";

export const runtime = "nodejs";

/** حذف حساب مخالف: ملفاته من المخزن، ثم الحساب وبياناته مع حظر بريده، ثم إيميل يوضح السبب */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; reason?: string };
  const reason = (b.reason || "").trim();
  if (!b.id || reason.length < 5) return NextResponse.json({ error: "اكتب سبب الحذف (5 أحرف على الأقل)." }, { status: 400 });
  const sb = await createClient();
  const { data: admin } = await sb.rpc("is_admin");
  if (!admin) return NextResponse.json({ error: rpcMessage({ message: "forbidden" }) }, { status: 403 });

  // ملفات المستخدم في المخزن: مجلد باسم معرّفه
  for (let i = 0; i < 20; i++) {
    const { data: files } = await sb.storage.from("uploads").list(b.id, { limit: 1000 });
    if (!files?.length) break;
    const { error } = await sb.storage.from("uploads").remove(files.map((f) => `${b.id}/${f.name}`));
    if (error) break;
  }

  const { data, error } = await sb.rpc("admin_delete_user", { p_id: b.id, p_reason: reason });
  if (error) return NextResponse.json({ error: rpcMessage(error) }, { status: 400 });
  const r = data as { email: string; name: string | null };
  const mailed = await notifyAccountDeleted({ name: r.name, email: r.email, reason });
  return NextResponse.json({ ok: true, mailed, email: r.email });
}
