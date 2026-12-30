import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { MODE_COOKIE, readSupabaseConfig, type Mode } from "@/lib/config";

/** Supabase mit der Sitzung des angemeldeten Nutzers. Es gelten dieselben Zugriffsregeln wie im Browser. */
export const createUserClient = cache(async () => {
  const { supabase } = readSupabaseConfig();
  if (!supabase) return null;
  const store = await cookies();
  return createServerClient(supabase.url, supabase.publishableKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (items) => {
        try {
          for (const { name, value, options } of items) store.set(name, value, options);
        } catch {
          // In Server-Komponenten lassen sich keine Cookies setzen. Das übernimmt src/proxy.ts.
        }
      },
    },
  });
});

/** Geprüfte Nutzer-ID oder null. getClaims prüft die Signatur, getSession würde dem Cookie blind vertrauen. */
export const getUserId = cache(async (): Promise<string | null> => {
  const client = await createUserClient();
  if (!client) return null;
  const { data } = await client.auth.getClaims();
  return typeof data?.claims.sub === "string" ? data.claims.sub : null;
});

export async function getMode(): Promise<Mode | null> {
  if ((await cookies()).get(MODE_COOKIE)?.value === "demo") return "demo";
  return (await getUserId()) ? "cloud" : null;
}
