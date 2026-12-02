import { NextResponse } from "next/server";
import { parseAd, bilingual } from "@/lib/ai/mock";
import type { CvData } from "@/lib/types";

/** يحلل الإعلان ويرتب بيانات السيرة. المرحلة 2: Claude يقرأ الملف المرفوع وصورة الإعلان. */
export async function POST(req: Request) {
  const { cv, adText, org, title } = (await req.json()) as { cv: CvData; adText?: string; org?: string; title?: string };
  const ad = adText && adText.trim() ? parseAd(adText, org, title) : org || title ? { ...parseAd("", org, title) } : null;
  return NextResponse.json({ cv: bilingual(cv), ad, engine: process.env.ANTHROPIC_API_KEY ? "claude-pending" : "mock" });
}
