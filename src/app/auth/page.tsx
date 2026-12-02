import AuthPanel, { type View } from "@/components/AuthPanel";
import { Lockup, ThemeToggle } from "@/components/ui";

export const metadata = { title: "الدخول | أثر" };

export default async function AuthPage({ searchParams }: { searchParams: Promise<{ next?: string; view?: string }> }) {
  const sp = await searchParams;
  const next = sp.next && sp.next.startsWith("/") ? sp.next : "/profile";
  const views: View[] = ["login", "signup", "forgot", "newpass", "demo"];
  const initial = (views.includes(sp.view as View) ? sp.view : "login") as View;
  return (
    <main style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <header className="top"><div className="wrap"><Lockup /><ThemeToggle /></div></header>
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", placeItems: "center", padding: "32px 16px" }}>
        <div className="vc cd" style={{ width: "100%", maxWidth: 480, padding: 32, animation: "up .4s cubic-bezier(.2,.8,.2,1) both" }}>
          <AuthPanel next={next} initial={initial} />
        </div>
      </div>
    </main>
  );
}
