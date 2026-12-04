import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Admin from "@/components/Admin";

export const metadata = { title: "لوحة التحكم | أثر", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** لوحة التحكم: للإدارة فقط. أي حساب ثاني يشوف صفحة 404 وكأنها غير موجودة */
export default async function Page() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/auth?next=/admin");
  const { data: ok } = await sb.rpc("is_admin");
  if (!ok) notFound();
  return <Suspense><Admin email={user.email || ""} /></Suspense>;
}
