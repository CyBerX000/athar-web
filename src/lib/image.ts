"use client";
/** يقصّ الصورة مربعاً من المنتصف ويصغّرها ويضغطها داخل المتصفح قبل الرفع */
export async function squareAvatar(file: File, size = 320): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("not-image");
  if (file.size > 12 * 1024 * 1024) throw new Error("too-big");
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  bmp.close();
  const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/webp", 0.86));
  if (out && out.size > 0) return out;
  return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), "image/jpeg", 0.88));
}
