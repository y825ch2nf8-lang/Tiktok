import type { Metadata } from "next";
import { AcceptInvitation } from "@/features/auth/accept-invitation";

export const metadata: Metadata = { title: "Einladung", referrer: "no-referrer", robots: { index: false } };

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  return <AcceptInvitation token={(await params).token} />;
}
