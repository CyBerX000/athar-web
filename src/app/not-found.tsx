import Link from "next/link";
import { Lockup, Mark, ThemeToggle } from "@/components/ui";

export const metadata = { title: "الصفحة غير موجودة | أثر", robots: { index: false } };

/** صفحة 404 بهوية أثر */
export default function NotFound() {
  return (
    <>
      <header className="top"><div className="wrap"><Lockup /><ThemeToggle /></div></header>
      <main style={{ minHeight: "calc(100dvh - 80px)", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
        <div className="vc cd" style={{ padding: "40px 36px", maxWidth: 440, display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          <Mark size={72} />
          <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: ".2em", color: "#C9A24B", direction: "ltr" }}>404</span>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>ما لقينا أثراً لهذي الصفحة</h1>
          <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>يمكن الرابط تغيّر أو انكتب بشكل غير صحيح. ملفاتك بأمان في حسابك.</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 6 }}>
            <Link className="bt b1" href="/">الرئيسية</Link>
            <Link className="bt b3" href="/profile">ملفاتي</Link>
          </div>
        </div>
      </main>
    </>
  );
}
