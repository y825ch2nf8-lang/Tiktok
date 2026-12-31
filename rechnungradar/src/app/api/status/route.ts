import { DataError } from "@/data/repository";
import { toDataError } from "@/data/supabase/errors";
import { readEnv, readSupabaseConfig } from "@/lib/config";
import { checkOpenAi } from "@/server/openai";
import { ok } from "@/server/respond";
import { createUserClient, getUserId } from "@/server/supabase";

export interface ConnectionStatus {
  supabase: { ok: boolean; message: string };
  openai: { ok: boolean; message: string };
}

async function checkSupabase(): Promise<ConnectionStatus["supabase"]> {
  const { supabaseProblem } = readSupabaseConfig();
  const client = await createUserClient();
  if (!client) return { ok: false, message: supabaseProblem ?? "Supabase ist nicht eingerichtet." };
  try {
    // Fragt eine echte Tabelle ab. So fällt auch auf, wenn die Migrationen fehlen.
    const { error } = await client.from("companies").select("id").limit(1).abortSignal(AbortSignal.timeout(6_000));
    // Ohne Anmeldung verweigert die Datenbank den Zugriff. Erreichbar ist sie dann trotzdem.
    if (error && toDataError(error).kind !== "forbidden") throw error;
    return { ok: true, message: "Verbunden. Login, Datenbank und Dateispeicher sind bereit." };
  } catch (cause) {
    const error = cause instanceof Error && cause.name === "TimeoutError" ? new DataError("Die Datenbank antwortet nicht. Bitte prüfen Sie, ob das Supabase-Projekt läuft und die Adresse in .env.local stimmt.", "offline") : toDataError(cause);
    return { ok: false, message: error.message };
  }
}

/** Zeigt in den Einstellungen, welche Dienste verbunden sind. Schlüssel werden nie ausgegeben. */
export async function GET() {
  const signedIn = (await getUserId()) !== null;
  const [supabase, openai] = await Promise.all([
    checkSupabase(),
    // Der echte Test beansprucht das OpenAI-Konto des Betreibers, daher nur für angemeldete Nutzer.
    signedIn
      ? checkOpenAi()
      : readEnv("OPENAI_API_KEY")
        ? { ok: true, message: "Schlüssel hinterlegt. Geprüft wird die Verbindung nach der Anmeldung." }
        : checkOpenAi(),
  ]);
  return ok({ supabase, openai } satisfies ConnectionStatus);
}
