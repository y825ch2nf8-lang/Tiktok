import type { DocumentKind, Finding, Id, Project, ProjectDocument } from "./types";

export interface FindingTotals {
  /** Noch zu entscheiden. */
  open: number;
  /** Mögliche Zusatzbeträge der offenen Hinweise, ohne „zu viel berechnet“. */
  openAmount: number;
  /** Offene Hinweise, für die sich kein Betrag beziffern lässt. */
  openWithoutAmount: number;
  unclear: number;
  unclearAmount: number;
  confirmed: number;
  confirmedAmount: number;
  /** Bestätigt, dass zu viel berechnet wurde. Zählt nie als Zusatzleistung. */
  corrections: number;
  correctionAmount: number;
  rejected: number;
}

const cents = (value: number) => Math.round(value * 100);

/** Alle Kennzahlen der App kommen aus dieser einen Funktion, damit dieselbe Zahl überall dasselbe bedeutet. */
export function totalsOf(findings: Finding[]): FindingTotals {
  const totals: FindingTotals = {
    open: 0, openAmount: 0, openWithoutAmount: 0, unclear: 0, unclearAmount: 0,
    confirmed: 0, confirmedAmount: 0, corrections: 0, correctionAmount: 0, rejected: 0,
  };
  for (const finding of findings) {
    const extra = finding.direction !== "overbilled";
    const amount = finding.amount === null ? 0 : cents(Math.abs(finding.amount));
    const taken = finding.confirmedAmount === null ? 0 : cents(Math.abs(finding.confirmedAmount));
    if (finding.status === "open") {
      totals.open += 1;
      if (extra) totals.openAmount += amount;
      if (finding.amount === null) totals.openWithoutAmount += 1;
    } else if (finding.status === "unclear") {
      totals.unclear += 1;
      if (extra) totals.unclearAmount += amount;
    } else if (finding.status === "rejected") {
      totals.rejected += 1;
    } else if (extra) {
      totals.confirmed += 1;
      totals.confirmedAmount += taken;
    } else {
      totals.corrections += 1;
      totals.correctionAmount += taken;
    }
  }
  // In Cent gerechnet, damit sich keine Gleitkommareste aufsummieren.
  totals.openAmount /= 100;
  totals.unclearAmount /= 100;
  totals.confirmedAmount /= 100;
  totals.correctionAmount /= 100;
  return totals;
}

/** Betrag, wie er in Listen und Exporten steht: Korrekturen zugunsten des Kunden sind negativ. */
export function signedAmount(finding: Finding): number | null {
  const amount = finding.status === "confirmed" ? finding.confirmedAmount : finding.amount;
  if (amount === null) return null;
  return finding.direction === "overbilled" ? -Math.abs(amount) : Math.abs(amount);
}

export interface ProjectSummary {
  project: Project;
  documents: ProjectDocument[];
  findings: Finding[];
  totals: FindingTotals;
}

export function summarizeProjects(projects: Project[], documents: ProjectDocument[], findings: Finding[]): ProjectSummary[] {
  const group = <T extends { projectId: Id }>(list: T[]) => {
    const map = new Map<Id, T[]>();
    for (const entry of list) map.set(entry.projectId, [...(map.get(entry.projectId) ?? []), entry]);
    return map;
  };
  const documentsOf = group(documents);
  const findingsOf = group(findings);
  return projects.map((project) => {
    const own = findingsOf.get(project.id) ?? [];
    return { project, documents: documentsOf.get(project.id) ?? [], findings: own, totals: totalsOf(own) };
  });
}

/** Wichtigstes zuerst: höchster offener Betrag, dann offene Hinweise, dann zuletzt bearbeitet. Archiviertes ans Ende. */
export function byUrgency(a: ProjectSummary, b: ProjectSummary): number {
  return (
    Number(a.project.status === "archived") - Number(b.project.status === "archived") ||
    b.totals.openAmount - a.totals.openAmount ||
    b.totals.open - a.totals.open ||
    b.project.updatedAt.localeCompare(a.project.updatedAt)
  );
}

export interface ChainLink {
  documents: ProjectDocument[];
  /** Summe der Nettobeträge, null wenn in keinem Dokument einer gefunden wurde. */
  net: number | null;
  hours: number | null;
}

/** Belege eines Glieds der Belegkette zusammenfassen. */
export function chainLink(documents: ProjectDocument[], kinds: DocumentKind[]): ChainLink {
  const own = documents.filter((document) => kinds.includes(document.kind));
  const add = (values: Array<number | null>) => {
    const known = values.filter((value) => value !== null);
    return known.length > 0 ? known.reduce((sum, value) => sum + cents(value), 0) / 100 : null;
  };
  return { documents: own, net: add(own.map((document) => document.facts.netTotal)), hours: add(own.map((document) => document.facts.hours)) };
}

/** true, wenn nach der letzten Prüfung Dokumente dazugekommen sind. */
export function isOutdated(project: Project, documents: ProjectDocument[]): boolean {
  const reviewed = project.lastReviewedAt;
  return reviewed !== null && documents.some((document) => document.createdAt > reviewed);
}
