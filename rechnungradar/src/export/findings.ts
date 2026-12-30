import { findingCategoryLabel, findingStatusLabel } from "@/domain/labels";
import { signedAmount, type ProjectSummary } from "@/domain/stats";
import type { Finding, Member } from "@/domain/types";
import { safeFileName } from "@/extraction/file-check";
import { formatDate, formatEuro, toIsoDate } from "@/lib/format";
import { toCsv, type Cell } from "./csv";

const HEADER = [
  "Projekt", "Kunde", "Position", "Art", "Betrag netto (EUR)", "Status", "Berechnung", "Fundstelle", "Wortlaut", "Begründung", "Notiz", "Entschieden am", "Entschieden von",
];

/** Reihenfolge in allen Exporten: größter Betrag zuerst. */
export const forExport = (findings: Finding[]): Finding[] =>
  [...findings].sort((a, b) => Math.abs(signedAmount(b) ?? 0) - Math.abs(signedAmount(a) ?? 0) || a.title.localeCompare(b.title, "de"));

export function findingsCsv(summaries: ProjectSummary[], members: Member[], include: (finding: Finding) => boolean): string {
  const rows = summaries.flatMap(({ project, documents, findings }) =>
    forExport(findings.filter(include)).map((finding): Cell[] => [
      project.name,
      project.customerName,
      finding.title,
      findingCategoryLabel[finding.category],
      signedAmount(finding),
      findingStatusLabel[finding.status],
      finding.amountBasis,
      finding.evidence.map((entry) => documents.find((document) => document.id === entry.documentId)?.fileName ?? "gelöschtes Dokument").join(", "),
      finding.evidence.map((entry) => entry.quote.replace(/\s+/g, " ")).join(" | "),
      finding.whyNotable,
      finding.decisionNote,
      finding.decidedAt ? formatDate(finding.decidedAt) : null,
      members.find((member) => member.userId === finding.decidedBy)?.name ?? null,
    ]),
  );
  return toCsv(HEADER, rows);
}

/** Bezeichnung und Betrag, eine Position pro Zeile. Zum Einfügen in ein Rechnungsprogramm. */
export function positionsText(findings: Finding[]): string {
  return forExport(findings)
    .map((finding) => {
      const amount = signedAmount(finding);
      return `${finding.title}\t${amount === null ? "Betrag offen" : formatEuro(amount).replace(/\u00a0/g, " ")}`;
    })
    .join("\n");
}

export const exportFileName = (kind: string, subject: string | null, extension: string, now: Date = new Date()): string =>
  safeFileName(`${[kind, subject, toIsoDate(now)].filter(Boolean).join(" ")}.${extension}`);
