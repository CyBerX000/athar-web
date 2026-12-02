"use client";
/**
 * الحساب التجريبي: كل البيانات في ذاكرة هذه النافذة فقط (sessionStorage)، ولا شيء يصل لقاعدة البيانات.
 * تنتهي الجلسة بعد 30 دقيقة أو عند تسجيل الخروج، وتُحذف بياناتها كاملة.
 */
import type { CvData, Pkg } from "./types";
import { bi, emptyReview } from "./cv";
import { generate, parseAd } from "./ai/mock";

export const DEMO_COOKIE = "athar-demo";
const KEY = "athar-demo-store";

type Store = { profile: { full_name: string | null; cv: CvData | null; avatar: string | null }; packages: Pkg[] };

export function expiry(): number | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|;\s*)athar-demo=(\d+)/);
  const exp = m ? Number(m[1]) : 0;
  return exp > Date.now() ? exp : null;
}
export const active = () => expiry() !== null;

const empty = (): Store => ({ profile: { full_name: null, cv: null, avatar: null }, packages: [] });

export function load(): Store {
  try {
    if (!active()) { sessionStorage.removeItem(KEY); return empty(); }
    return JSON.parse(sessionStorage.getItem(KEY) || "null") || empty();
  } catch { return empty(); }
}
export function edit(fn: (s: Store) => void) {
  const s = load(); fn(s);
  try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}
export function wipe() { try { sessionStorage.removeItem(KEY); } catch {} }

export function newPkg(p: Partial<Pkg>): Pkg {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), user_id: "demo", entry: "cv", job_ad: null, src_lang: "ar", source_path: null, cv: SAMPLE_CV,
    review: emptyReview(), docs: null, template: "modern", accent: "#C9A24B", ats: null, chats: { cv: [], letter: [] },
    status: "draft", downloaded: false, created_at: now, updated_at: now, ...p,
  } as Pkg;
}

/** بيانات تجريبية جاهزة ليرى المستعرض النتيجة مباشرة */
const SAMPLE_CV: CvData = {
  personal: {
    name: bi("سارة العتيبي", "Sarah Alotaibi"), title: bi("محاسبة مالية", "Financial Accountant"),
    email: "sarah.demo@example.com", phone: "+966 50 000 0000", city: bi("الرياض", "Riyadh"), linkedin: "linkedin.com/in/sarah-demo",
  },
  links: [{ name: "أعمالي", url: "https://example.com/portfolio", inCv: true }],
  education: [{ degree: bi("بكالوريوس محاسبة", "B.Sc. in Accounting"), school: bi("جامعة الملك سعود", "King Saud University"), year: "2020" }],
  experience: [
    { title: bi("محاسبة", "Accountant"), org: bi("شركة الأفق التجارية", "Alofuq Trading Co."), from: "2022", to: "", current: true,
      details: bi("إعداد التقارير المالية الشهرية والربعية\nمطابقة الحسابات البنكية وتقليل الفروقات 40%\nتطبيق نظام SAP في قسم المالية", "Prepared monthly and quarterly financial reports\nReconciled bank accounts, reducing discrepancies by 40%\nImplemented SAP in the finance department") },
    { title: bi("محاسبة متدربة", "Accounting Intern"), org: bi("مكتب الريادة للمحاسبة", "Alriyadah Accounting Office"), from: "2020", to: "2021", current: false,
      details: bi("إدخال القيود اليومية ومتابعة الذمم", "Recorded daily journal entries and tracked receivables") },
  ],
  skills: [bi("Excel المتقدم", "Advanced Excel"), bi("SAP", "SAP"), bi("معايير IFRS", "IFRS standards"), bi("التحليل المالي", "Financial analysis"), bi("إعداد الميزانيات", "Budgeting")],
  certificates: [{ name: bi("SOCPA", "SOCPA"), issuer: bi("الهيئة السعودية للمراجعين والمحاسبين", "Saudi Organization for CPAs"), date: "2023", url: "" }],
  projects: [],
};

export function seed() {
  const ad = parseAd("محاسب أول\nشركة النخبة للاستثمار\n- خبرة 3 سنوات في المحاسبة المالية\n- إجادة Excel وSAP\n- معرفة بمعايير IFRS\n- إعداد التقارير المالية الشهرية", "شركة النخبة للاستثمار", "محاسب أول");
  ad.keywords = ["المحاسبة المالية", "Excel", "SAP", "IFRS", "التقارير المالية", "مطابقة الحسابات", "الميزانيات", "Power BI", "التدقيق الداخلي", "الزكاة والضريبة"];
  const { docs, ats } = generate(SAMPLE_CV, ad);
  const ok = { personal: true, edu: true, exp: true, skills: true, certs: true, proj: false };
  const pkg = newPkg({ entry: "ad", job_ad: ad, cv: SAMPLE_CV, docs, ats, status: "ready", review: { ...emptyReview(), ok, skipped: { proj: true }, trOk: true } });
  const s: Store = { profile: { full_name: "سارة العتيبي", cv: SAMPLE_CV, avatar: null }, packages: [pkg] };
  try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

/** ينهي الجلسة التجريبية ويحذف كل بياناتها */
export async function end(reason: "logout" | "expired" = "logout") {
  wipe();
  try { await fetch("/api/demo/logout", { method: "POST" }); } catch {}
  document.cookie = `${DEMO_COOKIE}=; Max-Age=0; path=/`;
  location.href = reason === "expired" ? "/?demo=ended" : "/";
}
