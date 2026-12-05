import { NextResponse } from "next/server";
import { guard } from "@/lib/ai/guard";
import { adNames, fixBilingual, fixDocsLang, generate } from "@/lib/ai/tasks";
import { bilingual } from "@/lib/ai/mock";
import type { CvData, JobAd } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  const g = await guard("gen");
  if (!g.ok) return g.res;
  const { cv, ad } = (await req.json()) as { cv: CvData; ad: JobAd | null };
  const full = bilingual(cv);
  const [, named] = await Promise.all([fixBilingual(full), adNames(ad)]);
  const out = await generate(full, named);
  await fixDocsLang(out.docs); // آخر فحص: ما في عربي بالإنجليزي ولا عبارات إنجليزية بالعربي
  return NextResponse.json({ cv: full, ad: named, ...out });
}
