import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // الصفحات العامة فقط؛ صفحات الحساب والملفات خاصة بكل مستخدم
    rules: { userAgent: "*", allow: ["/", "/privacy", "/terms"], disallow: ["/api/", "/auth", "/start/", "/review/", "/result/", "/profile"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
