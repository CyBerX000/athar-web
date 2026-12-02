import Result from "@/components/Result";

export const metadata = { title: "النتيجة | أثر" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Result id={id} />;
}
