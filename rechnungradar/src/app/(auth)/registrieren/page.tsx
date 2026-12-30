import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/features/auth/register-form";
import { safeNextPath } from "@/lib/config";
import { getUserId } from "@/server/supabase";

export const metadata: Metadata = { title: "Konto anlegen" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ weiter?: string | string[] }> }) {
  const { weiter } = await searchParams;
  const next = safeNextPath(Array.isArray(weiter) ? weiter[0] : weiter);
  if (await getUserId()) redirect(next);
  return <RegisterForm next={next} />;
}
