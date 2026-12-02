import { NextResponse } from "next/server";
import { chat } from "@/lib/ai/mock";
import type { Docs } from "@/lib/types";

export async function POST(req: Request) {
  const { msg, tab, docs } = (await req.json()) as { msg: string; tab: "cv" | "letter"; docs: Docs | null };
  return NextResponse.json(chat(String(msg || "").slice(0, 1000), tab, docs));
}
