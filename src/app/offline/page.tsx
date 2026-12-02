import { Mark } from "@/components/ui";

export const metadata = { title: "لا يوجد اتصال | أثر" };
export const dynamic = "force-static";

/** تظهر عند فتح التطبيق المثبّت بدون إنترنت */
export default function Offline() {
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
      <div className="vc cd" style={{ padding: 36, maxWidth: 420, display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
        <Mark size={64} />
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>لا يوجد اتصال بالإنترنت</h1>
        <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>ملفاتك محفوظة في حسابك. تحقق من اتصالك ثم أعد المحاولة.</p>
        {/* رابط عادي لإعادة تحميل كاملة بعد عودة الاتصال */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="bt b1" href="/">إعادة المحاولة</a>
      </div>
    </main>
  );
}
