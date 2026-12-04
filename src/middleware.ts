import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/start", "/review", "/result", "/profile", "/admin"];

export async function middleware(request: NextRequest) {
  // الحساب التجريبي: يتجاوز Supabase تماماً ما دامت الجلسة لم تنتهِ
  const demoExp = Number(request.cookies.get("athar-demo")?.value || 0);
  if (demoExp) {
    if (demoExp > Date.now()) {
      if (request.nextUrl.pathname === "/auth") return NextResponse.redirect(new URL("/profile", request.url));
      return NextResponse.next();
    }
    const res = NextResponse.redirect(new URL("/?demo=ended", request.url));
    res.cookies.set("athar-demo", "", { path: "/", maxAge: 0 });
    return res;
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  if (!user && PROTECTED.some((p) => path.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  if (user && path === "/auth" && !request.nextUrl.searchParams.get("view")) {
    const url = request.nextUrl.clone();
    const next = request.nextUrl.searchParams.get("next");
    url.pathname = next && next.startsWith("/") ? next.split("?")[0] : "/profile";
    url.search = next && next.includes("?") ? next.slice(next.indexOf("?")) : "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icons|manifest.webmanifest|sw.js|favicon.ico|og.jpg|robots.txt|sitemap.xml|api).*)"],
};
