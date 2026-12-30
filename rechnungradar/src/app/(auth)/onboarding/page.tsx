import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingForm } from "@/features/auth/onboarding-form";
import { getMode } from "@/server/supabase";

export const metadata: Metadata = { title: "Unternehmen anlegen" };

export default async function OnboardingPage() {
  const mode = await getMode();
  if (!mode) redirect("/login");
  return <OnboardingForm mode={mode} />;
}
