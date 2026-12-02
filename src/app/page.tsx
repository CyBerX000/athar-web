import { cookies } from "next/headers";
import Home from "@/components/Home";
import { createClient } from "@/lib/supabase/server";
import type { Pkg } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Page() {
  let loggedIn = false, firstName = "", pkgs: Pkg[] = [], avatar: string | null = null;
  const demoExp = Number((await cookies()).get("athar-demo")?.value || 0);
  if (demoExp > Date.now()) return <Home loggedIn demo firstName="" pkgs={[]} avatar={null} />;
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const sb = await createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (user) {
      loggedIn = true;
      const [{ data: prof }, { data: list }] = await Promise.all([
        sb.from("profiles").select("full_name, avatar_path").eq("id", user.id).maybeSingle(),
        sb.from("packages").select("*").order("updated_at", { ascending: false }).limit(3),
      ]);
      firstName = (prof?.full_name || (user.user_metadata?.full_name as string) || "").split(/\s+/)[0] || "";
      pkgs = (list || []) as Pkg[];
      if (prof?.avatar_path) avatar = (await sb.storage.from("uploads").createSignedUrl(prof.avatar_path, 3600)).data?.signedUrl || null;
    }
  }
  return <Home loggedIn={loggedIn} demo={false} firstName={firstName} pkgs={pkgs} avatar={avatar} />;
}
