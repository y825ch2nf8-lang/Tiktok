import type { Metadata } from "next";
import { NewPasswordForm } from "@/features/auth/password-forms";
import { getUserId } from "@/server/supabase";

export const metadata: Metadata = { title: "Neues Passwort" };

export default async function NewPasswordPage() {
  return <NewPasswordForm signedIn={(await getUserId()) !== null} />;
}
