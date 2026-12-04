import Link from "next/link";
import { Lockup, ThemeToggle } from "@/components/ui";

export const metadata = { title: "الخصوصية | أثر" };

const S = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
    <h2 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>{t}</h2>
    <div className="mut" style={{ lineHeight: 1.9, fontSize: 15.5 }}>{children}</div>
  </section>
);

export default function Privacy() {
  return (
    <>
      <header className="top"><div className="wrap"><Lockup /><ThemeToggle /></div></header>
      <main className="wrap" style={{ maxWidth: 780, padding: "40px 24px 80px" }}>
        <div className="vc cd" style={{ padding: 32, display: "flex", flexDirection: "column", gap: 24 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 600 }}>سياسة الخصوصية</h1>
            <p className="mut" style={{ margin: "6px 0 0" }}>آخر تحديث: ديسمبر 2026</p>
          </div>
          <S t="ما الذي نحفظه">بياناتك التي تدخلها أو ترفعها (سيرتك، إعلانات الوظائف، صورة ملفك، روابطك)، والملفات التي ننشئها لك. تُحفظ في حسابك فقط، ولا يراها مستخدم آخر.</S>
          <S t="الذكاء الاصطناعي">
            لقراءة سيرتك وكتابة الملخص والرسالة والترجمة، نرسل محتوى سيرتك والإعلان إلى مزودي ذكاء اصطناعي: <b>Google Gemini</b> و<b>Groq</b>.
            في الوقت الحالي نستخدم الخطط المجانية لهذه الخدمات، وقد تستخدم Google محتوى الطلبات في الخطة المجانية لتحسين منتجاتها.
            لا ترفع معلومات حساسة لا تحتاجها السيرة، مثل رقم الهوية أو بيانات بنكية.
          </S>
          <S t="الحساب التجريبي">لا يُحفظ فيه شيء في قاعدة البيانات. كل البيانات تبقى في نافذة المتصفح، وتُحذف عند إنهاء التجربة أو بعد 30 دقيقة.</S>
          <S t="حذف بياناتك">من «حسابي» ثم «الخصوصية والبيانات» تقدر تنزّل نسخة من بياناتك، أو تحذفها كلها نهائياً في أي وقت.</S>
          <S t="رسائل «تواصل معنا»">تُحفظ رسالتك والردود عليها عشان نتابع معك. محادثات الزوار (بدون حساب) تُحذف تلقائياً بعد 30 يوماً من آخر رسالة، ومحادثات أصحاب الحسابات تبقى في «رسائلي» ما دام الحساب موجوداً.</S>
          <S t="مراجعة الإدارة">لا تطّلع إدارة أثر على ملفاتك في الاستخدام العادي. لكن عند الاشتباه بمخالفة <Link href="/terms" style={{ color: "inherit" }}>شروط الاستخدام</Link> أو وصول بلاغ، يحق للإدارة مراجعة محتوى الحساب (الملف الشخصي والملفات) لاتخاذ الإجراء المناسب.</S>
          <S t="تواصل معنا">لأي سؤال عن خصوصيتك: <Link href="/contact" style={{ color: "inherit" }}>صفحة تواصل معنا</Link>.</S>
          <Link className="bt b3" href="/" style={{ alignSelf: "flex-start" }}>الرجوع للرئيسية</Link>
        </div>
      </main>
    </>
  );
}
