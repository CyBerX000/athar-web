import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import type { Browser } from "puppeteer-core";

/** خط IBM Plex Sans Arabic مضمّن داخل ملف PDF (العربي واللاتيني، 4 أوزان) */
let fontCss: string | null = null;
async function fonts(): Promise<string> {
  if (fontCss) return fontCss;
  const dir = path.join(process.cwd(), "node_modules/@fontsource/ibm-plex-sans-arabic");
  const parts: string[] = [];
  for (const w of [400, 500, 600, 700]) for (const sub of ["arabic", "latin"]) {
    const css = await fs.readFile(path.join(dir, `${sub}-${w}.css`), "utf8");
    const file = css.match(/url\(\.\/files\/([^)]+\.woff2)\)/)?.[1];
    const range = css.match(/unicode-range:([^;]+);/)?.[1];
    if (!file) continue;
    const b64 = (await fs.readFile(path.join(dir, "files", file))).toString("base64");
    parts.push(`@font-face{font-family:'IBM Plex Sans Arabic';font-weight:${w};font-style:normal;src:url(data:font/woff2;base64,${b64}) format('woff2');${range ? `unicode-range:${range};` : ""}}`);
  }
  fontCss = parts.join("\n");
  return fontCss;
}

export async function pageHtml(body: string, lang: "ar" | "en", paper: string) {
  return `<!DOCTYPE html><html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><style>
${await fonts()}
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; background: ${paper}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'IBM Plex Sans Arabic', Arial, sans-serif; color: #0a1a33; }
.paper { --pv: 15mm; --ph: 17mm; padding: var(--pv) var(--ph); max-width: none; min-height: 297mm; font-size: 13.5px; line-height: 1.8;
  -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.paper h4 { font-size: 13.5px; font-weight: 700; margin: 0 0 6px; padding-bottom: 4px; break-after: avoid; }
.paper section > div, .paper li { break-inside: avoid; }
.paper p { orphans: 3; widows: 3; }
</style></head><body>${body}</body></html>`;
}

// المتصفح يبقى مفتوحاً بين الطلبات في نفس نسخة الخادم لتسريع التحويل
let browserP: Promise<Browser> | null = null;
async function browser(): Promise<Browser> {
  if (browserP) {
    const b = await browserP.catch(() => null);
    if (b?.connected) return b;
  }
  browserP = (async () => {
    const puppeteer = await import("puppeteer-core");
    if (process.env.CHROME_PATH) {
      return puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: true, args: ["--no-sandbox", "--font-render-hinting=none"] });
    }
    const chromium = (await import("@sparticuz/chromium")).default;
    return puppeteer.launch({ executablePath: await chromium.executablePath(), headless: true, args: [...chromium.args, "--font-render-hinting=none"] });
  })();
  return browserP;
}

export async function htmlToPdf(html: string): Promise<Uint8Array> {
  const b = await browser();
  const page = await b.newPage();
  try {
    // HTML يأتي من المتصفح: نوقف السكربتات ونمنع أي طلب شبكة ما عدا الخطوط المضمّنة
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on("request", (r) => (r.url().startsWith("data:") || r.url() === "about:blank" ? r.continue() : r.abort()));
    await page.setContent(html, { waitUntil: "load" });
    await new Promise((r) => setTimeout(r, 150)); // انتظار رسم الخطوط المضمّنة
    return await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
  } finally {
    await page.close().catch(() => {});
  }
}
