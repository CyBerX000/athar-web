import { NextResponse } from "next/server";
import { guard } from "@/lib/ai/guard";
import { chat as rules } from "@/lib/ai/mock";
import { chatEdit } from "@/lib/ai/tasks";
import type { ChatMsg, CvData, Docs, JobAd } from "@/lib/types";

export const maxDuration = 60;

type Body = { msg: string; tab: "cv" | "letter"; docs: Docs | null; cv?: CvData; ad?: JobAd | null; history?: ChatMsg[] };

/**
 * أوامر التصميم (اللون، القالب، التحذير من التعقيد) تُنفَّذ بالقواعد فوراً وبدون استهلاك حصة.
 * أي طلب آخر يذهب للذكاء الاصطناعي، وإن لم يتوفر نرجع لرد القواعد.
 */
export async function POST(req: Request) {
  const b = (await req.json()) as Body;
  const msg = String(b.msg || "").slice(0, 1000);
  const r = rules(msg, b.tab, b.docs);
  const handled = !!(r.patch.accent || r.patch.template) || /ما نضيف هذا/.test(r.reply);
  if (handled || !b.docs || !b.cv) return NextResponse.json({ ...r, engine: "rules" });
  const g = await guard("chat");
  if (!g.ok) return g.res;
  const ai = await chatEdit({ msg, tab: b.tab, target: r.target, cv: b.cv, docs: b.docs, ad: b.ad || null, history: b.history || [] });
  if (!ai) return NextResponse.json({ ...r, reply: "الذكاء الاصطناعي مشغول الآن. جرّب بعد دقيقة، وأقدر حالياً أغيّر اللون والقالب وأختصر الملخص.", engine: "rules" });
  return NextResponse.json({ reply: ai.reply, docs: ai.docs, experience: ai.experience, skills: ai.skills, target: r.target, engine: ai.engine });
}
