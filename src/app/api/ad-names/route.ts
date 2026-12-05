import { NextResponse } from "next/server";
import { guard } from "@/lib/ai/guard";
import { adNames } from "@/lib/ai/tasks";
import type { JobAd } from "@/lib/types";

export const maxDuration = 30;

/** يكمل اسم الجهة والمسمى باللغتين لملف قديم (مرة وحدة لكل ملف) */
export async function POST(req: Request) {
  const g = await guard("chat");
  if (!g.ok) return g.res;
  const { ad } = (await req.json().catch(() => ({}))) as { ad?: JobAd };
  if (!ad || typeof ad.org !== "string" || typeof ad.title !== "string") return NextResponse.json({ error: "bad" }, { status: 400 });
  const out = await adNames({ ...ad, org: ad.org.slice(0, 160), title: ad.title.slice(0, 160) });
  return NextResponse.json({ ad: out });
}
