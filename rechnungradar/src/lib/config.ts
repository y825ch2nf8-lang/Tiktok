/**
 * Werte, die der Browser sehen darf. Sie werden zur Laufzeit gelesen und vom Root-Layout weitergereicht,
 * damit dieselbe gebaute Version in jeder Umgebung läuft. Geheimnisse stehen ausschließlich in src/server.
 */
export interface PublicConfig {
  supabase: { url: string; publishableKey: string } | null;
  /** Verständlicher Grund, warum Supabase nicht benutzt werden kann. */
  supabaseProblem: string | null;
  /** true, wenn der Server einen OpenAI-Schlüssel hat. Der Schlüssel selbst verlässt den Server nie. */
  aiAvailable: boolean;
  demoAiAvailable: boolean;
}

/** Dynamischer Zugriff, weil Next.js „process.env.NEXT_PUBLIC_…“ sonst beim Bauen fest einsetzt. */
export function readEnv(name: string): string | null {
  return process.env[name]?.trim() || null;
}

export function readSupabaseConfig(): Pick<PublicConfig, "supabase" | "supabaseProblem"> {
  const url = readEnv("NEXT_PUBLIC_SUPABASE_URL");
  const publishableKey = readEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  if (!url && !publishableKey) {
    return { supabase: null, supabaseProblem: "Es ist noch keine Supabase-Verbindung eingerichtet." };
  }
  if (!url || !publishableKey) {
    const missing = url ? "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" : "NEXT_PUBLIC_SUPABASE_URL";
    return { supabase: null, supabaseProblem: `In der Datei .env.local fehlt der Wert ${missing}.` };
  }
  if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) {
    return { supabase: null, supabaseProblem: "Der Wert NEXT_PUBLIC_SUPABASE_URL ist keine gültige Adresse." };
  }
  if (/^sb_secret_/.test(publishableKey) || isServiceRoleToken(publishableKey)) {
    return {
      supabase: null,
      supabaseProblem:
        "In NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY steht ein geheimer Schlüssel. Bitte sofort im Supabase-Dashboard erneuern und den veröffentlichbaren Schlüssel eintragen.",
    };
  }
  return { supabase: { url: new URL(url).origin, publishableKey }, supabaseProblem: null };
}

/** Der alte „service_role“-Schlüssel umgeht alle Zugriffsregeln und darf nie in den Browser. */
function isServiceRoleToken(key: string): boolean {
  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    return (JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { role?: string }).role === "service_role";
  } catch {
    return false;
  }
}

export const MODE_COOKIE = "rr_mode";
export type Mode = "demo" | "cloud";

/** Nur Ziele innerhalb der App zulassen, sonst könnte ein Link nach dem Login auf fremde Seiten führen. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return "/uebersicht";
  const url = new URL(value, "http://intern");
  // Aus „/.//fremd.de“ wird beim Auflösen „//fremd.de“, und das ist wieder eine fremde Adresse.
  return url.origin === "http://intern" && !url.pathname.startsWith("//") ? `${url.pathname}${url.search}` : "/uebersicht";
}
