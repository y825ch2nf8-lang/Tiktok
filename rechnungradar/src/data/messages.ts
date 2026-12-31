/**
 * Meldungen, die mit echtem Konto und in der Demo gleich lauten.
 * Jede sagt, was los ist und was man jetzt tun kann.
 */
export const MESSAGES = {
  forbidden: "Dafür fehlt Ihnen die Berechtigung. Bitte fragen Sie einen Inhaber oder die Verwaltung Ihres Unternehmens.",
  ownerOnly: "Das darf nur ein Inhaber des Unternehmens. Bitte fragen Sie dort nach.",
  lastOwner: "Ein Unternehmen braucht mindestens einen Inhaber. Bitte zuerst eine andere Person zum Inhaber machen.",
  notFound: "Der Eintrag wurde nicht gefunden. Vielleicht wurde er gelöscht. Bitte laden Sie die Seite neu.",
  noOriginal: "Zu diesem Eintrag gibt es keine Originaldatei. Den ausgelesenen Text können Sie weiter benutzen.",
} as const;
