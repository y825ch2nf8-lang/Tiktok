import { documentKindLabel } from "./labels";
import type { DocumentKind, ExtractionStatus } from "./types";

/** Welche Seite des Vergleichs noch fehlt. */
export type Gap = "baseline" | "counterpart";

export interface Readiness {
  ready: boolean;
  gaps: Gap[];
  /** Was für eine Prüfung noch fehlt, in ganzen Sätzen. */
  missing: string[];
  /** Hinweise, die die Prüfung nicht verhindern. */
  hints: string[];
}

const BASELINE: DocumentKind[] = ["offer", "order"];
const WORK: DocumentKind[] = ["change", "email", "timesheet"];

/** Lohnt sich eine Prüfung schon? Verglichen werden kann nur, was mindestens zwei Seiten hat. */
export function checkReadiness(documents: Array<{ kind: DocumentKind; extractionStatus: ExtractionStatus }>): Readiness {
  const readable = documents.filter((document) => document.extractionStatus === "done");
  const has = (kinds: DocumentKind[]) => readable.some((document) => kinds.includes(document.kind));
  const gaps: Gap[] = [];
  const hints: string[] = [];

  const hasInvoice = has(["invoice"]);
  const hasBaseline = has(BASELINE);
  const hasWork = has(WORK);
  if (readable.length < 2 || (!hasBaseline && !hasWork)) {
    if (!hasBaseline) gaps.push("baseline");
    if (!hasInvoice && !hasWork) gaps.push("counterpart");
  } else if (!hasInvoice) {
    hints.push("Ohne Rechnung ist das eine Vorprüfung: Sie sehen, was in die Schlussrechnung gehört.");
  } else if (!hasBaseline) {
    hints.push("Ohne Angebot oder Auftrag lassen sich vereinbarte Positionen nicht vergleichen.");
  }
  const unread = documents.length - readable.length;
  if (unread > 0) {
    hints.push(unread === 1 ? "1 Dokument ohne lesbaren Text wird nicht geprüft." : `${unread} Dokumente ohne lesbaren Text werden nicht geprüft.`);
  }
  return { ready: gaps.length === 0, gaps, missing: gaps.map((gap) => gapText[gap]), hints };
}

const gapText: Record<Gap, string> = {
  baseline: `Es fehlt ein ${documentKindLabel.offer} oder ein ${documentKindLabel.order}.`,
  counterpart: "Es fehlt eine Rechnung, eine E-Mail, ein Änderungswunsch oder ein Stundennachweis.",
};
