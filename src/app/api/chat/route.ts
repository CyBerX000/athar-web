import { NextResponse } from "next/server";
import { guard } from "@/lib/ai/guard";
import { chat as rules } from "@/lib/ai/mock";
import { adNames, chatEdit, fixBilingual, fixDocsLang } from "@/lib/ai/tasks";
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
  const namedP = adNames(b.ad || null); // نكمل اسم الجهة والمسمى باللغتين بالتوازي (للملفات القديمة)
  const ai = await chatEdit({ msg, tab: b.tab, target: r.target, cv: b.cv, docs: b.docs, ad: b.ad || null, history: b.history || [] });
  if (!ai) return NextResponse.json({ ...r, reply: "الذكاء الاصطناعي مشغول الآن. جرّب بعد دقيقة، وأقدر حالياً أغيّر اللون والقالب وأختصر الملخص.", engine: "rules" });
  // نكمل ترجمة المهارات والخبرات التي تغيّرت (أو التي كانت ناقصة من قبل)
  const tmp: CvData = JSON.parse(JSON.stringify(b.cv));
  if (ai.skills) tmp.skills = ai.skills;
  for (const e of ai.experience || []) if (tmp.experience[e.index]) tmp.experience[e.index].details = e.details;
  const before = JSON.stringify([tmp.skills, tmp.experience.map((e) => e.details)]);
  if (await fixBilingual({ ...tmp, education: [], certificates: [], projects: [], personal: { ...tmp.personal, title: { ar: "-", en: "-" }, city: { ar: "-", en: "-" } } })) {
    // fixBilingual عدّل المصفوفات نفسها داخل tmp
  }
  if (ai.docs) await fixDocsLang(ai.docs);
  const named = await namedP;
  const changed = JSON.stringify([tmp.skills, tmp.experience.map((e) => e.details)]) !== before;
  const skills = ai.skills || (changed ? tmp.skills : undefined);
  const experience = changed ? tmp.experience.map((e, index) => ({ index, details: e.details })) : ai.experience;
  return NextResponse.json({ reply: ai.reply, docs: ai.docs, experience, skills, ad: named !== (b.ad || null) ? named : undefined, target: r.target, engine: ai.engine });
}
