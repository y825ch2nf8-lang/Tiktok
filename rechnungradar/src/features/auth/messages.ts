import { OFFLINE_MESSAGE } from "@/data/supabase/errors";

export const MIN_PASSWORD_LENGTH = 10;

const MESSAGES: Record<string, string> = {
  invalid_credentials: "E-Mail-Adresse oder Passwort stimmt nicht.",
  email_not_confirmed: "Bitte bestätigen Sie zuerst Ihre E-Mail-Adresse. Den Link dazu haben wir Ihnen geschickt.",
  user_banned: "Dieses Konto ist gesperrt.",
  signup_disabled: "Neue Konten sind gerade nicht möglich. Bitte lassen Sie sich von Ihrem Unternehmen einladen.",
  email_address_invalid: "Diese E-Mail-Adresse wird nicht akzeptiert. Bitte prüfen Sie die Schreibweise.",
  // Ohne eigenen Mailserver verschickt Supabase nur an Adressen des eigenen Supabase-Teams.
  email_address_not_authorized: "Der E-Mail-Versand ist noch nicht eingerichtet. In Supabase muss dafür ein eigener Mailserver (SMTP) hinterlegt werden.",
  weak_password: `Dieses Passwort ist zu einfach. Bitte wählen Sie mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`,
  same_password: "Das neue Passwort muss sich vom bisherigen unterscheiden.",
  over_email_send_rate_limit: "Es wurden gerade schon mehrere E-Mails verschickt. Bitte warten Sie ein paar Minuten.",
  over_request_rate_limit: "Zu viele Versuche. Bitte warten Sie ein paar Minuten.",
  otp_expired: "Dieser Link ist abgelaufen oder wurde schon benutzt.",
  session_not_found: "Ihre Sitzung ist abgelaufen. Bitte melden Sie sich neu an.",
};

export function authMessage(cause: unknown): string {
  const error = (cause ?? {}) as { code?: string; name?: string; status?: number; message?: string };
  const known = error.code ? MESSAGES[error.code] : undefined;
  if (known) return known;
  if (error.name === "AuthRetryableFetchError" || cause instanceof TypeError) return OFFLINE_MESSAGE;
  if (error.name === "AuthSessionMissingError") return MESSAGES.session_not_found ?? "";
  if (error.status === 429) return MESSAGES.over_request_rate_limit ?? "";
  console.error("Unerwarteter Anmeldefehler", cause);
  return "Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.";
}

export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
