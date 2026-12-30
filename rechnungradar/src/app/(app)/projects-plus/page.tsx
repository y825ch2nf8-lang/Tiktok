import type { Metadata } from "next";
import { PlusPage } from "@/features/plus/plus-page";

export const metadata: Metadata = { title: "Projects Plus" };

export default function Page() {
  return <PlusPage />;
}
