import { count, formatDate, formatEuro, formatNumber } from "@/lib/format";
import { documentKindLabel } from "./labels";
import type { ProjectDocument } from "./types";

type Named = Pick<ProjectDocument, "kind" | "fileName" | "facts" | "hasFile">;

/** Ohne Endung und Unterstriche, damit der Name lesbar ist und in schmalen Spalten umbrechen kann. */
const plainName = (fileName: string) => fileName.replace(/\.(pdf|docx|xlsx|eml|txt)$/i, "").replace(/_+/g, " ").trim();

const usesOwnName = ({ kind, facts, hasFile }: Named) => !hasFile || kind === "other" || !(facts.documentNumber || facts.documentDate);

/** So würde man das Dokument im Gespräch nennen: „Angebot AN-2026-118“ statt „Angebot_AN-2026-118.pdf“. */
export function documentTitle(document: Named): string {
  const { kind, fileName, facts } = document;
  if (usesOwnName(document)) return plainName(fileName);
  const label = kind === "change" && (/nachtrag/i.test(fileName) || /^NT\b/i.test(facts.documentNumber ?? "")) ? "Nachtrag" : documentKindLabel[kind];
  return facts.documentNumber ? `${label} ${facts.documentNumber}` : `${label} vom ${formatDate(facts.documentDate ?? "")}`;
}

/** Zweite Zeile: was aus dem Dokument gelesen wurde. Ohne Zahlen steht dort der Name der Datei. */
export function documentLine(document: Named): string {
  const { kind, fileName, facts } = document;
  const known = [
    facts.documentDate && facts.documentNumber && formatDate(facts.documentDate),
    facts.netTotal !== null && `${formatEuro(facts.netTotal)} netto`,
    facts.itemCount > 0 && count(facts.itemCount, "Position", "Positionen"),
    facts.hours !== null && `${formatNumber(facts.hours)} Stunden`,
  ].filter(Boolean);
  if (known.length > 0) return known.join(", ");
  return usesOwnName(document) ? documentKindLabel[kind] : plainName(fileName);
}
