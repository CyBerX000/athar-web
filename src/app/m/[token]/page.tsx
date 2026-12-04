import { Suspense } from "react";
import ThreadPage from "@/components/ThreadPage";

export const metadata = { title: "محادثتك مع أثر", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <Suspense><ThreadPage token={token} /></Suspense>;
}
