import type { Metadata } from "next";
import { ConfirmLink } from "@/features/auth/confirm-link";

// Der Einmal-Code in der Adresse soll nicht an andere Seiten weitergegeben werden.
export const metadata: Metadata = { title: "Link bestätigen", referrer: "no-referrer", robots: { index: false } };

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token_hash?: string | string[]; type?: string }> }) {
  const { token_hash: tokenHash, type } = await searchParams;
  return <ConfirmLink tokenHash={typeof tokenHash === "string" && tokenHash ? tokenHash : null} type={type === "recovery" ? "recovery" : "email"} />;
}
