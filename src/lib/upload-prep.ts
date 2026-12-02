"use client";
/** تجهيز الملفات قبل إرسالها للذكاء الاصطناعي: ترميز base64، وتصغير صورة الإعلان */
export const MAX_CV_BYTES = 3 * 1024 * 1024;

export function toBase64(file: Blob): Promise<string> {
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = () => no(r.error);
    r.readAsDataURL(file);
  });
}

export async function prepImage(file: File, max = 1800): Promise<{ mime: string; data: string }> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), "image/jpeg", 0.85));
  return { mime: "image/jpeg", data: await toBase64(blob) };
}
