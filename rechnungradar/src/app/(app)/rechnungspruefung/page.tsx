import type { Metadata } from "next";
import { InvoiceCheckPage } from "@/features/invoice-check/invoice-check-page";

export const metadata: Metadata = { title: "Rechnungsprüfung" };

export default function Page() {
  return <InvoiceCheckPage />;
}
