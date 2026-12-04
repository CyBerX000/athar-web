import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { SITE_URL } from "./site";

/**
 * إرسال الإيميلات من الخادم عبر Gmail (studionoreplay00).
 * SMTP_PASS: كلمة مرور التطبيقات «Athar server» في Vercel.
 * ADMIN_NOTIFY_EMAIL: بريد تنبيهات الإدارة (الافتراضي نفس بريد الإرسال).
 */
const USER = process.env.SMTP_USER || "studionoreplay00@gmail.com";
export const ADMIN_EMAIL = process.env.ADMIN_NOTIFY_EMAIL || USER;
export const mailReady = () => !!process.env.SMTP_PASS;

let tx: Transporter | null = null;
function transport() {
  if (!tx) tx = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: USER, pass: process.env.SMTP_PASS } });
  return tx;
}

export async function send(o: { to: string; subject: string; html: string; text: string; replyTo?: string }) {
  if (!mailReady()) { console.warn("[mail] SMTP_PASS missing; skipped:", o.subject); return false; }
  try {
    await transport().sendMail({ from: { name: "أثر | ATHAR", address: USER }, to: o.to, subject: o.subject, html: o.html, text: o.text, replyTo: o.replyTo });
    return true;
  } catch (e) {
    console.error("[mail] send failed:", (e as Error).message);
    return false;
  }
}

export const KINDS: Record<string, string> = { question: "استفسار", problem: "مشكلة تقنية", suggestion: "اقتراح", other: "أخرى" };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const para = (s: string) => esc(s).replace(/\n/g, "<br>");

/** قالب بهوية أثر: نفس تصميم إيميلات Supabase */
function layout(o: { title: string; intro: string; quote?: { who: string; body: string }; btn?: { label: string; href: string }; note?: string }) {
  const q = o.quote
    ? `<div style="margin:0 0 22px;padding:16px 18px;background:#F7F3E9;border-radius:14px;border-right:4px solid #C9A24B;">
<div style="font-size:12px;color:#8796A8;margin-bottom:6px;">${esc(o.quote.who)}</div>
<div style="font-size:14.5px;line-height:1.9;color:#0A1A33;">${para(o.quote.body)}</div></div>`
    : "";
  const b = o.btn
    ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#143266;border-radius:12px;">
<a href="${o.btn.href}" style="display:inline-block;padding:14px 28px;font-family:Tahoma,Arial,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">${esc(o.btn.label)}</a></td></tr></table>
<p style="margin:14px 0 0;font-size:12px;line-height:1.8;color:#8796A8;">إذا ما اشتغل الزر، انسخ هذا الرابط:<br><a href="${o.btn.href}" style="color:#143266;word-break:break-all;">${o.btn.href}</a></p>`
    : "";
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F7F3E9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F3E9;padding:32px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #E8E0CF;">
<tr><td style="background:#0A1A33;padding:26px 32px;" align="center">
<img src="${SITE_URL}/icons/icon-192.png" width="56" height="56" alt="" style="display:block;border-radius:14px;border:0;">
<div style="font-family:Tahoma,Arial,sans-serif;color:#F7F3E9;font-size:20px;font-weight:bold;margin-top:10px;">أثر <span style="color:#C9A24B;">|</span> <span style="letter-spacing:3px;font-size:13px;">ATHAR</span></div>
</td></tr>
<tr><td dir="rtl" style="padding:32px 32px 28px;font-family:Tahoma,Arial,sans-serif;color:#0A1A33;text-align:right;">
<h1 style="margin:0 0 14px;font-size:21px;line-height:1.5;">${esc(o.title)}</h1>
<p style="margin:0 0 22px;font-size:15px;line-height:1.9;color:#415A77;">${o.intro}</p>
${q}${b}
${o.note ? `<p style="margin:20px 0 0;font-size:13px;line-height:1.8;color:#415A77;">${o.note}</p>` : ""}
</td></tr>
<tr><td style="background:#F7F3E9;padding:18px 32px;font-family:Tahoma,Arial,sans-serif;font-size:12px;line-height:1.8;color:#8796A8;" align="center">
أثر · منصة السير الذاتية الذكية<br>رسالة تلقائية، الرجاء عدم الرد عليها. للرد استخدم الرابط داخل الرسالة.
</td></tr></table></td></tr></table></body></html>`;
}

const threadLink = (token: string) => `${SITE_URL}/m/${token}`;
const expiryNote = (registered: boolean) =>
  registered ? "تقدر تتابع المحادثة كذلك من حسابك في أثر ← «رسائلي»." : "المحادثة تُحذف تلقائياً بعد 30 يوماً من آخر رسالة.";

/** تنبيه الإدارة برسالة جديدة أو رد جديد */
export function notifyAdmin(t: { id: string; name: string; email: string; kind: string; body: string; isNew: boolean }) {
  const link = `${SITE_URL}/admin?t=${t.id}`;
  const kind = KINDS[t.kind] || t.kind;
  return send({
    to: ADMIN_EMAIL,
    replyTo: t.email,
    subject: `${t.isNew ? "رسالة جديدة" : "رد جديد"} · ${kind} · ${t.name}`,
    html: layout({
      title: t.isNew ? "وصلتك رسالة جديدة" : "رد جديد على محادثة",
      intro: `من <b>${esc(t.name)}</b> &lrm;(${esc(t.email)})&lrm; · النوع: <b>${esc(kind)}</b>`,
      quote: { who: t.name, body: t.body },
      btn: { label: "افتح المحادثة في لوحة التحكم", href: link },
    }),
    text: `${t.isNew ? "رسالة جديدة" : "رد جديد"} من ${t.name} (${t.email}) · ${kind}\n\n${t.body}\n\n${link}`,
  });
}

/** تأكيد للمرسل أن رسالته وصلت، مع رابط المحادثة */
export function notifySenderReceived(t: { name: string; email: string; token: string; body: string; registered: boolean }) {
  const link = threadLink(t.token);
  return send({
    to: t.email,
    subject: "وصلت رسالتك إلى أثر",
    html: layout({
      title: `شكراً ${t.name}، وصلتنا رسالتك`,
      intro: "استلمنا رسالتك وبنرد عليك في أقرب وقت. بيوصلك تنبيه على بريدك أول ما نرد، وتقدر تفتح المحادثة من الزر تحت.",
      quote: { who: "رسالتك", body: t.body },
      btn: { label: "فتح المحادثة", href: link },
      note: expiryNote(t.registered),
    }),
    text: `شكراً ${t.name}، وصلتنا رسالتك وبنرد عليك قريباً.\n\nرسالتك:\n${t.body}\n\nالمحادثة: ${link}`,
  });
}

/** رد الإدارة على المستخدم */
export function notifyUserReply(t: { name: string; email: string; token: string; body: string; registered: boolean }) {
  const link = threadLink(t.token);
  return send({
    to: t.email,
    subject: "وصلك رد من فريق أثر",
    html: layout({
      title: `أهلاً ${t.name}، وصلك رد`,
      intro: "رد فريق أثر على رسالتك. تقدر تكمل المحادثة وترد من الزر تحت.",
      quote: { who: "فريق أثر", body: t.body },
      btn: { label: "فتح المحادثة والرد", href: link },
      note: expiryNote(t.registered),
    }),
    text: `أهلاً ${t.name}، رد فريق أثر على رسالتك:\n\n${t.body}\n\nللرد: ${link}`,
  });
}

/** إشعار حذف الحساب بسبب مخالفة */
export function notifyAccountDeleted(t: { name?: string | null; email: string; reason: string }) {
  return send({
    to: t.email,
    subject: "تم حذف حسابك في أثر",
    html: layout({
      title: "تم حذف حسابك في أثر",
      intro: `${t.name ? `أهلاً ${esc(t.name)}، ` : ""}نعلمك أن إدارة أثر حذفت حسابك وكل ملفاته نهائياً، بسبب مخالفة <a href="${SITE_URL}/terms" style="color:#143266;">شروط الاستخدام</a>.`,
      quote: { who: "سبب الحذف", body: t.reason },
      note: "وبحسب الشروط، تم حظر هذا البريد من إنشاء حساب جديد في أثر.",
    }),
    text: `تم حذف حسابك في أثر وكل ملفاته بسبب مخالفة شروط الاستخدام.\n\nالسبب: ${t.reason}\n\nوتم حظر هذا البريد من إنشاء حساب جديد.\n${SITE_URL}/terms`,
  });
}
