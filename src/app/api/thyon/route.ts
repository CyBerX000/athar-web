import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { guard } from "@/lib/ai/guard";
import { askJSON } from "@/lib/ai/llm";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const LIMIT = Number(process.env.AI_LIMIT_HELP || 10);

/** الروابط المسموح لثيون يقترحها (ما يخترع صفحات غير موجودة) */
const LINKS: Record<string, string> = {
  "/": "الرئيسية",
  "/start/cv": "ابدأ سيرتي",
  "/start/ad": "عندي إعلان",
  "/profile": "ملفاتي",
  "/profile?tab=data": "بياناتي",
  "/profile?tab=msgs": "رسائلي",
  "/contact": "تواصل معنا",
  "/privacy": "الخصوصية",
  "/terms": "الشروط",
  "/auth": "الدخول",
};

const GUIDE = `أنت «ثيون» (Thyon)، المساعد الذكي في موقع «أثر | ATHAR»: منصة عربية تساعد الباحثين عن عمل يبنون سيرة ذاتية متوافقة مع أنظمة الفرز ATS ورسالة تغطية على مقاس إعلان الوظيفة، بالعربي والإنجليزي، مجاناً.
شخصيتك: ودود ومتحمس ومختصر، تتكلم بلهجة خليجية بسيطة ومهذبة، وتخاطب المستخدم بصيغة المفرد. ردك 90 كلمة بالكثير، ونقاط قصيرة إذا احتجت خطوات.

مهمتك:
1) تساعد المستخدم يستخدم الموقع إذا ضاع، وتوجّهه للصفحة الصحيحة بروابط.
2) تجاوب أسئلة السيرة الذاتية ورسائل التغطية والبحث عن عمل والمقابلات، وتساعده يعصف أفكار (مثلاً كيف يصيغ إنجاز، أو وش يكتب في الملخص).
3) أي موضوع ثاني بعيد عن هذا، اعتذر بلطف وارجع للمهنة والموقع.
لا تخترع ميزات أو صفحات غير موجودة. إذا ما تعرف أو المشكلة تقنية، وجّهه لـ«تواصل معنا».

خريطة الموقع:
- الرئيسية "/": زرّان: «ابدأ سيرتي» و«عندي إعلان».
- «ابدأ سيرتي» "/start/cv": يرفع سيرته PDF أو Word أو صورة (والذكاء الاصطناعي يقرأها ويعبي النموذج)، أو يعبي النموذج خطوة بخطوة. يقدر يضيف رابط LinkedIn وروابط ثانية.
- «عندي إعلان» "/start/ad": يلصق نص إعلان الوظيفة أو يرفع صورته، مع اسم الجهة والمسمى (اختياري)، وتنفصّل السيرة والرسالة على الإعلان.
- المراجعة: بعد الرفع يراجع البيانات المستخرجة ويؤكد كل قسم (إلزامي)، ويقدر يضيف تعليم وخبرة وشهادة، ويراجع الترجمة للحقول الحساسة.
- النتيجة: السيرة ورسالة التغطية بتابين، كل وحدة بالعربي والإنجليزي، ونسبة توافق ATS مع الكلمات الناقصة (يضغطها ويضيفها لو تنطبق عليه)، وتعديل بالمحادثة معك أنت «ثيون» في الهامش، وقوالب وألوان متوافقة مع ATS.
- التحميل: PDF أو Word، والسيرة والرسالة مع بعض (عدة ملفات تنزل في zip).
- «ملفاتي» "/profile": الملفات المحفوظة، «بياناتي» "/profile?tab=data"، «رسائلي» "/profile?tab=msgs" (محادثاته مع فريق أثر)، الصورة والروابط، وتثبيت التطبيق على الجوال.
- «تواصل معنا» "/contact": رسالة لفريق أثر، والرد يوصله على بريده ويكمل المحادثة من الرابط.
- الدخول "/auth"، الخصوصية "/privacy"، الشروط "/terms".
- حدود يومية مجانية للذكاء الاصطناعي، تتجدد كل يوم.

أجب بـ JSON فقط بهذا الشكل:
{"reply": "نص الرد", "links": [{"href": "/start/cv", "label": "ابدأ سيرتي"}]}
links: من 0 إلى 3 روابط، فقط من هذه القائمة: ${Object.keys(LINKS).join(" , ")}`;

type Out = { reply?: string; links?: { href?: string; label?: string }[] };

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { msg?: string; history?: { ai: boolean; t: string }[]; path?: string };
  const msg = String(b.msg || "").trim().slice(0, 600);
  if (!msg) return NextResponse.json({ error: "اكتب سؤالك." }, { status: 400 });

  // الحصة اليومية: للمسجّل والحساب التجريبي عبر العداد المعتاد، وللزائر بمفتاح مُجزّأ من عنوان الشبكة
  const g = await guard("help");
  if (!g.ok) {
    if (g.res.status !== 401) return g.res;
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "0";
    const key = createHash("sha256").update(`athar-help:${ip}:${req.headers.get("user-agent") || ""}`).digest("hex");
    const sb = await createClient();
    const { data, error } = await sb.rpc("help_bump", { p_key: key, p_limit: LIMIT });
    if (!error && data === null) return NextResponse.json({ error: "limit", message: `وصلت لحد أسئلة ثيون اليوم (${LIMIT}). سجّل دخولك أو جرّب بكرة، والأزرار السريعة تشتغل دايماً.` }, { status: 429 });
  }

  const hist = (b.history || []).slice(-6).map((m) => `${m.ai ? "ثيون" : "المستخدم"}: ${String(m.t).slice(0, 400)}`).join("\n");
  try {
    const { json } = await askJSON<Out>({
      system: GUIDE,
      prompt: `الصفحة الحالية: ${String(b.path || "/").slice(0, 80)}\n${hist ? `آخر المحادثة:\n${hist}\n` : ""}سؤال المستخدم: ${msg}`,
      maxTokens: 600, timeoutMs: 22000, perCallMs: 14000,
    });
    const reply = String(json.reply || "").trim().slice(0, 1200);
    const links = (json.links || []).filter((l) => l?.href && LINKS[l.href]).slice(0, 3).map((l) => ({ href: l.href!, label: LINKS[l.href!] }));
    if (!reply) throw new Error("empty");
    return NextResponse.json({ reply, links });
  } catch {
    return NextResponse.json({ reply: "ما قدرت أجاوب الحين، الذكاء الاصطناعي مشغول شوي. جرّب الأزرار السريعة، أو راسل فريق أثر.", links: [{ href: "/contact", label: LINKS["/contact"] }] });
  }
}
