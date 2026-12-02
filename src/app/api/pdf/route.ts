import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { htmlToPdf, pageHtml } from "@/lib/pdf";
import { paperOf } from "@/lib/cv";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type Body = { html: string; lang: "ar" | "en"; accent: string };

/** يحوّل السيرة أو الرسالة كما تظهر في الموقع إلى PDF حقيقي بنص قابل للتحديد والبحث (تقرؤه أنظمة ATS) */
export async function POST(req: Request) {
  const demo = Number((await cookies()).get("athar-demo")?.value || 0) > Date.now();
  if (!demo && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const { data: { user } } = await (await createClient()).auth.getUser();
    if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  }
  const { html, lang, accent } = (await req.json()) as Body;
  if (typeof html !== "string" || html.length > 400_000 || !html.includes('class="paper"')) return NextResponse.json({ error: "bad" }, { status: 400 });
  // نزيل أي سكربت أو إطار احتياطاً (السكربتات معطلة أصلاً في المتصفح الخادم)
  const clean = html.replace(/<(script|iframe|object|embed|link|meta|img)[\s\S]*?(<\/\1>|\/?>)/gi, "");
  try {
    const l = lang === "en" ? "en" : "ar";
    const pdf = await htmlToPdf(await pageHtml(clean, l, paperOf(accent).paper));
    return new NextResponse(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[pdf]", e);
    return NextResponse.json({ error: "pdf" }, { status: 500 });
  }
}

/** فحص سريع لمحرك PDF على الخادم: /api/pdf?check=1 */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("check") !== "1") return NextResponse.json({ error: "bad" }, { status: 400 });
  const t = Date.now();
  try {
    const pdf = await htmlToPdf(await pageHtml('<article class="paper" dir="rtl"><h4>فحص</h4><p>أثر ATHAR</p></article>', "ar", "#FAF6EC"));
    return NextResponse.json({ ok: true, ms: Date.now() - t, bytes: pdf.length }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ ok: false, ms: Date.now() - t, error: String(e).slice(0, 300) }, { status: 500 });
  }
}
