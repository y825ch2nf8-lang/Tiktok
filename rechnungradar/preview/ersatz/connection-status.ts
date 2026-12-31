import type { ConnectionStatus } from "@/app/api/status/route";

/** Die Vorschau hat keinen Server, also ist auch nichts verbunden. */
export const loadConnectionStatus = (): Promise<ConnectionStatus> =>
  Promise.resolve({
    supabase: { ok: false, message: "Diese Vorschau läuft ohne Server. Alles, was Sie eingeben, bleibt in diesem Browser." },
    openai: { ok: false, message: "In der Vorschau gibt es keine KI-Verbindung. Es arbeitet die eingebaute Regelprüfung." },
  });
