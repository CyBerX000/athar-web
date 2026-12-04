import Link from "next/link";
import { Lockup, ThemeToggle } from "@/components/ui";

export const metadata = { title: "شروط الاستخدام | أثر" };

const S = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
    <h2 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>{t}</h2>
    <div className="mut" style={{ lineHeight: 1.9, fontSize: 15.5 }}>{children}</div>
  </section>
);

const ul = { margin: "4px 0 0", paddingInlineStart: 22, display: "flex", flexDirection: "column" as const, gap: 4 };

export default function Terms() {
  return (
    <>
      <header className="top"><div className="wrap"><Lockup /><ThemeToggle /></div></header>
      <main className="wrap" style={{ maxWidth: 780, padding: "40px 24px 80px" }}>
        <div className="vc cd" style={{ padding: 32, display: "flex", flexDirection: "column", gap: 24 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 600 }}>شروط الاستخدام</h1>
            <p className="mut" style={{ margin: "6px 0 0" }}>آخر تحديث: ديسمبر 2026</p>
          </div>

          <S t="الموافقة على الشروط">
            باستخدامك أثر أو إنشائك حساباً فيه، فأنت توافق على هذي الشروط وعلى <Link href="/privacy" style={{ color: "inherit" }}>سياسة الخصوصية</Link>. إذا ما توافق عليها، الرجاء عدم استخدام الموقع.
          </S>

          <S t="الغرض من أثر">
            أثر منصة مهنية لبناء السير الذاتية ورسائل التغطية وتطوير الملف المهني. استخدامه يكون لأهداف محترمة ورسمية تخدم مسيرتك المهنية فقط.
          </S>

          <S t="المحتوى الممنوع">
            يُمنع منعاً باتاً إدخال أو رفع أو إنشاء أي محتوى:
            <ul style={ul}>
              <li>خادش للحياء أو غير لائق، نصاً كان أو صورة.</li>
              <li>مسيء أو يحرّض على الكراهية أو يتعدى على الآخرين.</li>
              <li>ينتحل شخصية غيرك، أو يستخدم بيانات شخص آخر بدون إذنه.</li>
              <li>يتضمن معلومات مزوّرة بقصد الاحتيال أو التضليل، مثل شهادات أو خبرات وهمية.</li>
              <li>مخالف للأنظمة والقوانين، أو يحاول إساءة استخدام الموقع أو تعطيله.</li>
            </ul>
          </S>

          <S t="الإجراء عند المخالفة">
            أي مخالفة للبند السابق، وخصوصاً المحتوى الخادش للحياء، تتعامل معها إدارة أثر بحزم وبدون تردد:
            <ul style={ul}>
              <li><b>حذف الحساب</b> وكل ملفاته وبياناته نهائياً.</li>
              <li><b>إعلام صاحب الحساب عبر بريده الإلكتروني</b> بسبب الحذف، حتى يكون على علم بالمخالفة.</li>
              <li><b>حظر البريد الإلكتروني</b>، فلا يمكن إنشاء حساب جديد بنفس البريد مرة ثانية.</li>
            </ul>
          </S>

          <S t="مسؤوليتك عن المعلومات">
            أنت المسؤول عن صحة المعلومات اللي تدخلها في سيرتك. الذكاء الاصطناعي يساعدك في الصياغة والترتيب والترجمة، لكنه قد يخطئ أحياناً، فراجع ملفاتك جيداً قبل إرسالها لأي جهة.
          </S>

          <S t="ملكية ملفاتك">
            سيرتك ورسائلك وبياناتك ملكك أنت. تقدر تنزّلها أو تحذفها نهائياً في أي وقت من «حسابي».
          </S>

          <S t="الخدمة وحدودها">
            أثر مجاني حالياً، وفيه حدود يومية للاستخدام عشان تبقى الخدمة متاحة للجميع. قد نطوّر الموقع أو نغيّر ميزاته مع الوقت، ونبذل جهدنا ليبقى متاحاً بدون انقطاع، لكن ما نضمن خلوه التام من الأعطال.
          </S>

          <S t="تعديل الشروط">
            قد نحدّث هذي الشروط عند الحاجة، ويظهر تاريخ آخر تحديث أعلى الصفحة. استمرارك في استخدام أثر بعد التحديث يعني موافقتك على الشروط الجديدة.
          </S>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link className="bt b3" href="/">الرجوع للرئيسية</Link>
            <Link className="bt b3" href="/privacy">سياسة الخصوصية</Link>
          </div>
        </div>
      </main>
    </>
  );
}
