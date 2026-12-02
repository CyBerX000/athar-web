import { notFound } from "next/navigation";
import StartForm from "@/components/StartForm";

export const metadata = { title: "بياناتك | أثر" };

export default async function Page({ params }: { params: Promise<{ path: string }> }) {
  const { path } = await params;
  if (path !== "ad" && path !== "cv") notFound();
  return <StartForm entry={path} />;
}
