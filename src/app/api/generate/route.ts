import { NextResponse } from "next/server";
import { guard } from "@/lib/ai/guard";
import { fixBilingual, generate } from "@/lib/ai/tasks";
import { bilingual } from "@/lib/ai/mock";
import type { CvData, JobAd } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  const g = await guard("gen");
  if (!g.ok) return g.res;
  const { cv, ad } = (await req.json()) as { cv: CvData; ad: JobAd | null };
  const full = bilingual(cv);
  await fixBilingual(full);
  const out = await generate(full, ad);
  return NextResponse.json({ cv: full, ...out });
}
