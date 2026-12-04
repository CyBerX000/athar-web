/** رسائل الأخطاء القادمة من دوال قاعدة البيانات، بصياغة للمستخدم */
const MAP: Record<string, string> = {
  bad_name: "اكتب اسمك (حرفين على الأقل).",
  bad_email: "تأكد من البريد الإلكتروني.",
  bad_kind: "اختر نوع الرسالة.",
  bad_body: "اكتب رسالتك (5 أحرف على الأقل، و4000 بالكثير).",
  rate_limited: "وصلت للحد اليومي للرسائل. حاول مرة ثانية بكرة.",
  busy: "فيه ضغط على الرسائل حالياً. حاول بعد شوي.",
  closed: "هذي المحادثة مغلقة. تقدر تبدأ محادثة جديدة من «تواصل معنا».",
  not_found: "المحادثة غير موجودة، يمكن انحذفت.",
  forbidden: "ما عندك صلاحية.",
  need_email: "اكتب بريدك الإلكتروني كامل للتأكيد.",
  wrong_email: "البريد غير مطابق لصاحب المحادثة.",
  locked: "محاولات كثيرة غير صحيحة، فانقفلت المحادثة مؤقتاً. حاول بعد ساعة.",
  bad_emoji: "هذا الإيموجي غير متاح.",
  cannot_delete_admin: "ما تقدر تحذف حساب الإدارة.",
  cannot_ban_admin: "ما تقدر تحظر بريد الإدارة.",
};
export function rpcMessage(e: { message?: string } | null | undefined, fallback = "صار خطأ، حاول مرة ثانية.") {
  const m = e?.message || "";
  for (const k of Object.keys(MAP)) if (m.includes(k)) return MAP[k];
  return fallback;
}
