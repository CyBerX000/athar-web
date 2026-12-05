"use client";
import { createClient } from "@/lib/supabase/client";
import type { CvData, Entry, JobAd, Pkg } from "./types";
import { emptyCv, emptyReview } from "./cv";
import { squareAvatar } from "./image";
import * as demo from "./demo";

const sb = () => createClient();

export type Profile = { id: string; full_name: string | null; cv: CvData | null; theme: string | null; avatar_path: string | null };

export async function me(): Promise<{ id: string; email?: string } | null> {
  if (demo.active()) return { id: "demo", email: "demo" };
  const { data } = await sb().auth.getUser();
  return data.user;
}

export async function getProfile(): Promise<Profile | null> {
  if (demo.active()) { const p = demo.load().profile; return { id: "demo", full_name: p.full_name, cv: p.cv, theme: null, avatar_path: p.avatar }; }
  const u = await me();
  if (!u) return null;
  const { data } = await sb().from("profiles").select("*").eq("id", u.id).maybeSingle();
  return data as Profile | null;
}

export async function saveProfileCv(cv: CvData) {
  const full_name = cv.personal.name.ar || cv.personal.name.en || null;
  if (demo.active()) return demo.edit((s) => { s.profile.cv = cv; s.profile.full_name = full_name; });
  const u = await me();
  if (!u) return;
  await sb().from("profiles").update({ cv, full_name }).eq("id", u.id);
}

export async function listPkgs(): Promise<Pkg[]> {
  if (demo.active()) return [...demo.load().packages].sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  const { data, error } = await sb().from("packages").select("*").order("updated_at", { ascending: false });
  if (error) throw error;
  return (data || []) as Pkg[];
}

export async function getPkg(id: string): Promise<Pkg | null> {
  if (demo.active()) return demo.load().packages.find((p) => p.id === id) || null;
  const { data } = await sb().from("packages").select("*").eq("id", id).maybeSingle();
  return (data as Pkg) || null;
}

export async function createPkg(entry: Entry, cv: CvData | null, job_ad: JobAd | null, source_path: string | null, src_lang: "ar" | "en", flags: Record<string, string> = {}): Promise<Pkg> {
  if (demo.active()) {
    const pkg = demo.newPkg({ entry, job_ad, source_path, src_lang, cv: cv || emptyCv(), review: { ...emptyReview(), flags }, status: "review" });
    demo.edit((s) => { s.packages.push(pkg); });
    return pkg;
  }
  const u = await me();
  if (!u) throw new Error("not signed in");
  const { data, error } = await sb()
    .from("packages")
    .insert({ user_id: u.id, entry, job_ad, source_path, src_lang, cv: cv || emptyCv(), review: { ...emptyReview(), flags }, status: "review" })
    .select("*")
    .single();
  if (error) throw error;
  return data as Pkg;
}

export async function updatePkg(id: string, patch: Partial<Pkg>) {
  if (demo.active()) return demo.edit((s) => { const p = s.packages.find((x) => x.id === id); if (p) Object.assign(p, patch, { updated_at: new Date().toISOString() }); });
  const { error } = await sb().from("packages").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deletePkg(id: string) {
  if (demo.active()) return demo.edit((s) => { s.packages = s.packages.filter((x) => x.id !== id); });
  const { error } = await sb().from("packages").delete().eq("id", id);
  if (error) throw error;
}

/** يرفع ملفاً إلى مجلد المستخدم في مخزن uploads ويعيد مساره. في الحساب التجريبي لا يُرفع شيء */
export async function upload(file: File, kind: "cv" | "ad" | "proj"): Promise<string> {
  if (demo.active()) return `demo/${kind}-${Date.now()}-${file.name}`;
  const u = await me();
  if (!u) throw new Error("not signed in");
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${u.id}/${kind}-${Date.now()}.${ext}`;
  const { error } = await sb().storage.from("uploads").upload(path, file, { upsert: false, contentType: file.type || undefined });
  if (error) throw error;
  return path;
}

export async function signedUrl(path: string) {
  if (demo.active() || path.startsWith("demo/")) return null;
  const { data } = await sb().storage.from("uploads").createSignedUrl(path, 60 * 60);
  return data?.signedUrl || null;
}

/** صورة الملف الشخصي: رابط للعرض (رابط موقّع، أو صورة محفوظة في ذاكرة المتصفح للحساب التجريبي) */
export async function avatarUrl(p: Profile | null) {
  if (!p?.avatar_path) return null;
  if (p.avatar_path.startsWith("data:")) return p.avatar_path;
  return signedUrl(p.avatar_path);
}

export async function setAvatar(file: File): Promise<string> {
  const blob = await squareAvatar(file);
  if (demo.active()) {
    const url = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(blob); });
    demo.edit((s) => { s.profile.avatar = url; });
    return url;
  }
  const u = await me();
  if (!u) throw new Error("not signed in");
  const old = (await getProfile())?.avatar_path;
  const path = `${u.id}/avatar-${Date.now()}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
  const { error } = await sb().storage.from("uploads").upload(path, blob, { contentType: blob.type });
  if (error) throw error;
  await sb().from("profiles").update({ avatar_path: path }).eq("id", u.id);
  if (old && !old.startsWith("data:")) await sb().storage.from("uploads").remove([old]);
  return (await signedUrl(path)) || "";
}

export async function removeAvatar() {
  if (demo.active()) return demo.edit((s) => { s.profile.avatar = null; });
  const u = await me();
  if (!u) return;
  const old = (await getProfile())?.avatar_path;
  await sb().from("profiles").update({ avatar_path: null }).eq("id", u.id);
  if (old) await sb().storage.from("uploads").remove([old]);
}

/** حفظ مؤجّل: يجمع التعديلات ويرسلها بعد توقف قصير */
export function debouncer(ms = 700) {
  let t: ReturnType<typeof setTimeout> | null = null;
  return (fn: () => void) => {
    if (t) clearTimeout(t);
    t = setTimeout(fn, ms);
  };
}

/* ───────── صورة «فريق أثر» العامة (للإدارة فقط) ─────────
 * صور المستخدمين خاصة، فنحفظ نسخة عامة من صورة الإدارة تظهر للجميع في محادثات «تواصل معنا». */
export async function teamAvatarUrl(): Promise<string | null> {
  if (demo.active()) return null;
  const { data } = await sb().from("app_settings").select("value").eq("key", "team_avatar").maybeSingle();
  return (data as { value?: string } | null)?.value || null;
}

export async function syncTeamAvatar(src: Blob | null) {
  if (demo.active()) return;
  const s = sb();
  if (!src) { await s.rpc("admin_set_setting", { p_key: "team_avatar", p_value: "" }); return; }
  const { error } = await s.storage.from("public").upload("team/avatar.jpg", src, { upsert: true, contentType: src.type || "image/jpeg", cacheControl: "3600" });
  if (error) throw error;
  const url = s.storage.from("public").getPublicUrl("team/avatar.jpg").data.publicUrl;
  await s.rpc("admin_set_setting", { p_key: "team_avatar", p_value: `${url}?v=${Date.now()}` });
}
