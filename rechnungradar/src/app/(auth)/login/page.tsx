import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/features/auth/login-form";
import { safeNextPath } from "@/lib/config";
import { getUserId } from "@/server/supabase";

export const metadata: Metadata = { title: "Anmelden" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ weiter?: string | string[]; meldung?: string }> }) {
  const { weiter, meldung } = await searchParams;
  const next = safeNextPath(Array.isArray(weiter) ? weiter[0] : weiter);
  if (await getUserId()) redirect(next);
  return <LoginForm next={next} linkFailed={meldung === "link"} />;
}
