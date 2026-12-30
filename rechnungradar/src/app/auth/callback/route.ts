import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNextPath } from "@/lib/config";
import { createUserClient } from "@/server/supabase";

/**
 * Rückkehr aus den Standard-E-Mails von Supabase. Die eigenen Vorlagen in supabase/templates
 * führen stattdessen auf /bestaetigen und funktionieren auch in einem anderen Browser.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNextPath(request.nextUrl.searchParams.get("weiter"));
  const client = await createUserClient();
  if (!code || !client) redirect("/login?meldung=link");
  const { error } = await client.auth.exchangeCodeForSession(code);
  redirect(error ? "/login?meldung=link" : next);
}
