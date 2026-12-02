import { Suspense } from "react";
import Profile from "@/components/Profile";

export const metadata = { title: "ملفاتي | أثر" };

export default function Page() {
  return <Suspense><Profile /></Suspense>;
}
