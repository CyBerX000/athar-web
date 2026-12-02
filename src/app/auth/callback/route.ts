import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** يستقبل رجوع Google/Apple ورابط تأكيد البريد واستعادة كلمة المرور */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const raw = searchParams.get("next") || "/profile";
  const next = raw.startsWith("/") ? raw : "/profile";
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/auth?error=callback`);
}
