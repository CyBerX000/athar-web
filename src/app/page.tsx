import Home from "@/components/Home";
import { createClient } from "@/lib/supabase/server";
import type { Pkg } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Page() {
  let loggedIn = false, firstName = "", pkgs: Pkg[] = [];
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const sb = await createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (user) {
      loggedIn = true;
      const [{ data: prof }, { data: list }] = await Promise.all([
        sb.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
        sb.from("packages").select("*").order("updated_at", { ascending: false }).limit(3),
      ]);
      firstName = (prof?.full_name || (user.user_metadata?.full_name as string) || "").split(/\s+/)[0] || "";
      pkgs = (list || []) as Pkg[];
    }
  }
  return <Home loggedIn={loggedIn} firstName={firstName} pkgs={pkgs} />;
}
