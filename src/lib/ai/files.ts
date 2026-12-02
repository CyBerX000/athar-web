import "server-only";

/** يستخرج النص من ملف السيرة. يعيد null للملفات الممسوحة ضوئياً (صور داخل PDF) ليقرأها Gemini مباشرة */
export async function fileToText(f: { name: string; mime: string; data: string }): Promise<{ text: string | null; kind: "pdf" | "docx" | "other" }> {
  const buf = Buffer.from(f.data, "base64");
  const name = f.name.toLowerCase();
  if (f.mime === "application/pdf" || name.endsWith(".pdf")) {
    try {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const { text } = await extractText(pdf, { mergePages: true });
      const t = (Array.isArray(text) ? text.join("\n") : text).replace(/[ \t]+/g, " ").trim();
      return { text: t.length > 150 ? t : null, kind: "pdf" };
    } catch { return { text: null, kind: "pdf" }; }
  }
  if (name.endsWith(".docx") || f.mime.includes("officedocument.wordprocessingml")) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: buf });
    return { text: value.trim(), kind: "docx" };
  }
  return { text: null, kind: "other" };
}
