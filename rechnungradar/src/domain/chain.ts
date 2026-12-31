import { count, formatEuro, formatNumber } from "@/lib/format";
import { documentKindLabel } from "./labels";
import { chainLink } from "./stats";
import type { DocumentKind, ProjectDocument } from "./types";

/** Ein Glied der Belegkette. Zusammen beantworten die vier Fragen, was auf der Rechnung fehlt. */
export interface ChainGroup {
  key: "agreed" | "changed" | "hours" | "billed";
  title: string;
  question: string;
  kinds: DocumentKind[];
  /** Vorauswahl beim Hinzufügen. */
  add: DocumentKind;
  /** Steht dort, solange nichts da ist. */
  missing: string;
  optional: boolean;
}

export const CHAIN: ChainGroup[] = [
  {
    key: "agreed", title: "Angebot oder Auftrag", question: "Was war vereinbart?", kinds: ["offer", "order"], add: "offer",
    missing: "Damit vergleicht die Prüfung alles andere.", optional: false,
  },
  {
    key: "changed", title: "Änderungen und E-Mails", question: "Was kam später dazu?", kinds: ["change", "email"], add: "email",
    missing: "Nachträge oder Nachrichten, in denen der Kunde etwas zusätzlich bestellt.", optional: true,
  },
  {
    key: "hours", title: "Stunden", question: "Wie lange wurde gearbeitet?", kinds: ["timesheet"], add: "timesheet",
    missing: "Nur nötig, wenn Sie Stunden extra berechnen.", optional: true,
  },
  {
    key: "billed", title: "Rechnung", question: "Was wurde berechnet?", kinds: ["invoice"], add: "invoice",
    missing: "Noch nicht geschrieben? Dann zeigt die Prüfung, was hineingehört.", optional: false,
  },
];

const plural: Record<DocumentKind, string> = {
  offer: "Angebote", order: "Aufträge", change: "Änderungen", email: "E-Mails", timesheet: "Stundennachweise", invoice: "Rechnungen", other: "weitere Dokumente",
};
const singular: Record<DocumentKind, string> = { ...documentKindLabel, change: "Änderung", other: "weiteres Dokument" };

/** „1 Angebot, 2 E-Mails und 1 Rechnung“ */
export function kindsText(kinds: DocumentKind[]): string {
  const parts = [...new Set(kinds)].map((kind) => count(kinds.filter((entry) => entry === kind).length, singular[kind], plural[kind]));
  return parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} und ${parts.at(-1)}`;
}

export interface ChainEntry extends ChainGroup {
  documents: ProjectDocument[];
  /** Betrag oder Stunden aus den Dokumenten. */
  value: string | null;
  /** Was davon in den Vergleich eingeht, zum Beispiel „1 Angebot und 1 Auftrag, 7 Positionen“. */
  compared: string | null;
}

export function chainOf(documents: ProjectDocument[]): ChainEntry[] {
  return CHAIN.map((group) => {
    const own = chainLink(documents, group.kinds).documents;
    // Ein Auftrag wiederholt meist nur die Angebotssumme. Beides zu addieren wäre falsch.
    const offers = chainLink(documents, ["offer"]);
    const { net, hours } = group.key !== "agreed" ? chainLink(documents, group.kinds) : offers.documents.length > 0 ? offers : chainLink(documents, ["order"]);
    const readable = own.filter((document) => document.extractionStatus === "done");
    const positions = readable.reduce((sum, document) => sum + document.facts.itemCount, 0);
    const detail = group.key === "hours" ? hours !== null && `${formatNumber(hours)} Stunden` : positions > 0 && count(positions, "Position", "Positionen");
    return {
      ...group,
      documents: own,
      value: net !== null ? formatEuro(net) : hours !== null ? `${formatNumber(hours)} Stunden` : null,
      compared: readable.length === 0 ? null : [kindsText(readable.map((document) => document.kind)), detail].filter(Boolean).join(", "),
    };
  });
}
