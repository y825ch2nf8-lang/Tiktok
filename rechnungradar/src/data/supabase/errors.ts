import { MESSAGES } from "../messages";
import { DataError, type DataErrorKind } from "../repository";

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number | string;
  statusCode?: number | string;
  name?: string;
}

/** Eigene Kennungen aus den Datenbankfunktionen und bekannte Meldungen von Supabase Auth. */
const KNOWN: Record<string, [DataErrorKind, string]> = {
  last_owner: ["invalid", MESSAGES.lastOwner],
  owner_only: ["forbidden", MESSAGES.ownerOnly],
  forbidden: ["forbidden", MESSAGES.forbidden],
  not_found: ["not_found", MESSAGES.notFound],
  too_many_companies: ["invalid", "Sie haben bereits 20 Unternehmen angelegt. Bitte zuerst eines löschen."],
  too_many_invitations: ["invalid", "Es gibt bereits 50 offene Einladungen. Bitte zuerst alte widerrufen."],
  invitation_invalid: ["not_found", "Diese Einladung ist abgelaufen, widerrufen oder wurde schon benutzt. Bitte um einen neuen Link."],
  invitation_other_email: ["forbidden", "Diese Einladung gilt für eine andere E-Mail-Adresse. Bitte melden Sie sich mit der eingeladenen Adresse an."],
  run_in_progress: ["invalid", "Für dieses Projekt läuft gerade schon eine Prüfung. Bitte kurz warten."],
  rate_limited: ["invalid", "Das Limit von 30 KI-Prüfungen pro Stunde ist erreicht. Bitte später erneut versuchen."],
  still_member: ["invalid", "Bitte löschen oder verlassen Sie zuerst alle Unternehmen. Danach können Sie das Konto löschen."],
};

const OFFLINE = "Keine Verbindung zum Server. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.";

export function toDataError(cause: unknown): DataError {
  if (cause instanceof DataError) return cause;
  const error = (cause ?? {}) as ErrorLike;
  const message = error.message ?? "";
  const status = Number(error.status ?? error.statusCode ?? 0);

  const known = KNOWN[message];
  if (known) return new DataError(known[1], known[0]);

  if (/failed to fetch|fetch failed|networkerror|load failed|network request failed/i.test(message) || error.name === "AuthRetryableFetchError") {
    return new DataError(OFFLINE, "offline");
  }
  if (error.code === "PGRST301" || error.code === "PGRST303" || /jwt expired|invalid jwt|session missing|refresh token/i.test(message)) {
    return new DataError("Ihre Sitzung ist abgelaufen. Bitte melden Sie sich neu an.", "signed_out");
  }
  if (error.code === "42501" || status === 403) return new DataError(MESSAGES.forbidden, "forbidden");
  if (["42P01", "42883", "PGRST202", "PGRST205", "PGRST106"].includes(error.code ?? "") || /bucket not found/i.test(message)) {
    return new DataError("Die Datenbank ist noch nicht fertig eingerichtet. Wer RechnungRadar betreut, muss die Migrationen aus supabase/migrations einspielen.", "unknown");
  }
  if (error.code === "23514" || error.code === "22001" || error.code === "22P02") {
    return new DataError("Eine Eingabe ist zu lang oder passt nicht ins Feld. Bitte kürzen Sie den Text und prüfen Sie Beträge und Datum.", "invalid");
  }
  if (error.code === "23503") {
    return new DataError("Der Eintrag gehört zu etwas, das es nicht mehr gibt. Bitte laden Sie die Seite neu.", "not_found");
  }
  if (status === 413 || /maximum allowed size/i.test(message)) return new DataError("Die Datei ist zu groß. Erlaubt sind höchstens 20 MB. Bitte speichern Sie sie kleiner, zum Beispiel ohne Bilder.", "invalid");
  if (status === 415 || /mime type/i.test(message)) return new DataError("Dieser Dateityp ist nicht erlaubt. Möglich sind PDF, Word (.docx), Excel (.xlsx) und E-Mail (.eml).", "invalid");
  if (status === 429 || /rate limit/i.test(message)) return new DataError("Zu viele Versuche in kurzer Zeit. Bitte warten Sie einen Moment.", "invalid");
  if (status >= 500) return new DataError("Der Server hat gerade ein Problem. Bitte versuchen Sie es in ein paar Minuten erneut.", "offline");

  console.error("Unerwarteter Fehler", cause);
  return new DataError("Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.", "unknown");
}

export const OFFLINE_MESSAGE = OFFLINE;
