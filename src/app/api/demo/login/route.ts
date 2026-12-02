import { NextResponse } from "next/server";

/** دخول الحساب التجريبي: لا ينشئ مستخدماً ولا يلمس قاعدة البيانات، فقط كوكي تنتهي بعد 30 دقيقة */
const DEMO_MINUTES = 30;

export async function POST(req: Request) {
  const { user, pass } = (await req.json().catch(() => ({}))) as { user?: string; pass?: string };
  const U = process.env.DEMO_USER || "demo";
  const P = process.env.DEMO_PASS || "demo";
  if (String(user || "").trim().toLowerCase() !== U.toLowerCase() || String(pass || "") !== P) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const exp = Date.now() + DEMO_MINUTES * 60 * 1000;
  const res = NextResponse.json({ ok: true, exp });
  res.cookies.set("athar-demo", String(exp), { path: "/", maxAge: DEMO_MINUTES * 60, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  return res;
}
