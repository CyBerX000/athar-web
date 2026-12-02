"use client";
import { createClient } from "@/lib/supabase/client";
import type { CvData, Entry, JobAd, Pkg } from "./types";
import { emptyCv, emptyReview } from "./cv";

const sb = () => createClient();

export async function me() {
  const { data } = await sb().auth.getUser();
  return data.user;
}

export async function getProfile() {
  const u = await me();
  if (!u) return null;
  const { data } = await sb().from("profiles").select("*").eq("id", u.id).maybeSingle();
  return data as { id: string; full_name: string | null; cv: CvData | null; theme: string | null } | null;
}

export async function saveProfileCv(cv: CvData) {
  const u = await me();
  if (!u) return;
  await sb().from("profiles").update({ cv, full_name: cv.personal.name.ar || cv.personal.name.en || null }).eq("id", u.id);
}

export async function listPkgs(): Promise<Pkg[]> {
  const { data, error } = await sb().from("packages").select("*").order("updated_at", { ascending: false });
  if (error) throw error;
  return (data || []) as Pkg[];
}

export async function getPkg(id: string): Promise<Pkg | null> {
  const { data } = await sb().from("packages").select("*").eq("id", id).maybeSingle();
  return (data as Pkg) || null;
}

export async function createPkg(entry: Entry, cv: CvData | null, job_ad: JobAd | null, source_path: string | null, src_lang: "ar" | "en"): Promise<Pkg> {
  const u = await me();
  if (!u) throw new Error("not signed in");
  const { data, error } = await sb()
    .from("packages")
    .insert({ user_id: u.id, entry, job_ad, source_path, src_lang, cv: cv || emptyCv(), review: emptyReview(), status: "review" })
    .select("*")
    .single();
  if (error) throw error;
  return data as Pkg;
}

export async function updatePkg(id: string, patch: Partial<Pkg>) {
  const { error } = await sb().from("packages").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deletePkg(id: string) {
  const { error } = await sb().from("packages").delete().eq("id", id);
  if (error) throw error;
}

/** يرفع ملفاً إلى مجلد المستخدم في مخزن uploads ويعيد مساره */
export async function upload(file: File, kind: "cv" | "ad" | "proj"): Promise<string> {
  const u = await me();
  if (!u) throw new Error("not signed in");
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${u.id}/${kind}-${Date.now()}.${ext}`;
  const { error } = await sb().storage.from("uploads").upload(path, file, { upsert: false, contentType: file.type || undefined });
  if (error) throw error;
  return path;
}

export async function signedUrl(path: string) {
  const { data } = await sb().storage.from("uploads").createSignedUrl(path, 60 * 10);
  return data?.signedUrl || null;
}

/** حفظ مؤجّل: يجمع التعديلات ويرسلها بعد توقف قصير */
export function debouncer(ms = 700) {
  let t: ReturnType<typeof setTimeout> | null = null;
  return (fn: () => void) => {
    if (t) clearTimeout(t);
    t = setTimeout(fn, ms);
  };
}
