import { NextResponse } from "next/server";
import { guard } from "@/lib/ai/guard";
import { extract } from "@/lib/ai/tasks";
import { fileToText } from "@/lib/ai/files";
import type { CvData } from "@/lib/types";

export const maxDuration = 60;

type Body = { cv: CvData; adText?: string; org?: string; title?: string; file?: { name: string; mime: string; data: string }; adImage?: { mime: string; data: string } };

/** يقرأ ملف السيرة وصورة الإعلان، ويرتب البيانات بالعربية والإنجليزية */
export async function POST(req: Request) {
  const g = await guard("extract");
  if (!g.ok) return g.res;
  const b = (await req.json()) as Body;
  let fileText: string | undefined, file: { mime: string; data: string } | undefined;
  if (b.file?.data) {
    const r = await fileToText(b.file);
    if (r.kind === "other") return NextResponse.json({ error: "format", message: "صيغة الملف غير مدعومة. احفظ سيرتك بصيغة PDF أو DOCX ثم ارفعها." }, { status: 415 });
    if (r.text) fileText = r.text;
    else if (r.kind === "pdf") file = { mime: "application/pdf", data: b.file.data };
  }
  const out = await extract({ cv: b.cv, fileText, file, adText: b.adText, adImage: b.adImage, org: b.org, title: b.title });
  // لم نستطع قراءة ملف مرفوع بدون ذكاء اصطناعي: نخبر الواجهة لتطلب من المستخدم التعبئة
  const unread = !!b.file?.data && out.engine === "local";
  return NextResponse.json({ ...out, unread });
}
