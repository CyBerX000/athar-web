/** أنواع وأدوات مشتركة للمحادثات (تواصل معنا، رسائلي، لوحة التحكم) */
export type Msg = { id: number; sender: "user" | "admin"; body: string; at: string; react_user: string | null; react_admin: string | null };
export type Thread = {
  id: string; token: string; name: string; email: string; kind: Kind; status: "open" | "closed" | "archived";
  registered: boolean; created_at: string; last_message_at: string; expires_at: string | null;
  admin_unread: boolean; user_unread: boolean; messages: Msg[]; user_id?: string | null;
  user_read_at: string | null; admin_read_at: string | null; changed?: boolean; user_avatar?: string | null;
};

/** الإيموجي المتاحة للتفاعل (نفس القائمة في قاعدة البيانات) */
export const REACTIONS = ["❤️", "😂", "😮", "🙃", "🙂", "🥺", "😔", "😐", "☹️", "💀", "😍", "👍🏻", "👎🏻", "👌🏻", "🤲🏻", "👇🏻", "👆🏻", "👉🏻", "👈🏻", "💪🏻", "🌷", "🌸"];
export type Kind = "question" | "problem" | "suggestion" | "other";
export const KIND_LABEL: Record<Kind, string> = { question: "استفسار", problem: "مشكلة تقنية", suggestion: "اقتراح", other: "أخرى" };
export const STATUS_LABEL = { open: "مفتوحة", closed: "مغلقة", archived: "مؤرشفة" } as const;

const fmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { day: "numeric", month: "long", year: "numeric" });
export const when = (iso: string) => fmt.format(new Date(iso));
export const onDay = (iso: string) => day.format(new Date(iso));
