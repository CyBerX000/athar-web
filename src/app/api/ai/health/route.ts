import { NextResponse } from "next/server";
import { askJSON, cooldowns, health } from "@/lib/ai/llm";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** فحص المزودين: /api/ai/health ، وتجربة توليد قصيرة: /api/ai/health?gen=1 */
export async function GET(req: Request) {
  const out: Record<string, unknown> = { providers: await health(), order: process.env.AI_ORDER || "gemini,groq", renewal: cooldowns() };
  const gen = new URL(req.url).searchParams.get("gen");
  if (gen) {
    try {
      const only = gen === "gemini" || gen === "groq" ? gen : undefined;
      const r = await askJSON<{ ok: string }>({ system: "Return JSON only.", prompt: 'Return {"ok":"تم"}', maxTokens: 1024, timeoutMs: 24000, perCallMs: 9000, only });
      out.gen = { provider: r.provider, model: r.model, json: r.json };
    } catch (e) { out.gen = { error: (e as Error).message, details: (e as Error & { details?: string[] }).details }; }
  }
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
