import { NextResponse } from "next/server";
import { bilingual, generate } from "@/lib/ai/mock";
import type { CvData, JobAd } from "@/lib/types";

export async function POST(req: Request) {
  const { cv, ad } = (await req.json()) as { cv: CvData; ad: JobAd | null };
  const full = bilingual(cv);
  return NextResponse.json({ cv: full, ...generate(full, ad) });
}
