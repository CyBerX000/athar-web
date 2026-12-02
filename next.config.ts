import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // متصفح Chromium لتحويل PDF يعمل من node_modules مباشرة
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  outputFileTracingIncludes: {
    "/api/pdf": [
      "./node_modules/@sparticuz/chromium/bin/**",
      "./node_modules/@fontsource/ibm-plex-sans-arabic/{arabic,latin}-{400,500,600,700}.css",
      "./node_modules/@fontsource/ibm-plex-sans-arabic/files/*-{arabic,latin}-{400,500,600,700}-normal.woff2",
    ],
  },
};

export default nextConfig;
