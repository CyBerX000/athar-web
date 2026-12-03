/**
 * رابط الموقع الأساسي (لصورة المشاركة وخريطة الموقع).
 * عند ربط دومين خاص: أضف NEXT_PUBLIC_SITE_URL=https://الدومين في Vercel.
 * وإلا يُستخدم رابط الإنتاج في Vercel تلقائياً.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
  "http://localhost:3000"
).replace(/\/$/, "");
