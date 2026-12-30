import { count, formatMonth, fromIsoDate, toIsoDate } from "@/lib/format";
import { totalsOf, type ProjectSummary } from "./stats";
import { FINDING_CATEGORIES, type AnalysisRun, type Finding, type FindingCategory, type IsoDateTime } from "./types";

/** Kalendermonat als JJJJ-MM, in der Zeitzone des Geräts. */
export type Month = string;

export const monthOf = (value: IsoDateTime): Month => toIsoDate(new Date(value)).slice(0, 7);

export const monthDate = (month: Month): Date => fromIsoDate(`${month}-01`);

/** Die letzten Monate einschließlich des laufenden, der älteste zuerst. */
export function lastMonths(amount: number, now: Date): Month[] {
  return Array.from({ length: amount }, (_, index) => toIsoDate(new Date(now.getFullYear(), now.getMonth() - (amount - 1 - index), 1)).slice(0, 7));
}

export interface Period {
  /** Steht in der Adresse, z. B. „6“ oder „2026-12“. */
  key: string;
  label: string;
  months: Month[];
}

/** Auswahl für Berichte: zuerst die Zeiträume, dann die einzelnen Monate des letzten Jahres. */
export function reportPeriods(now: Date): Period[] {
  const year = lastMonths(12, now);
  return [
    { key: "6", label: "Letzte 6 Monate", months: year.slice(-6) },
    { key: "12", label: "Letzte 12 Monate", months: year },
    ...[...year].reverse().map((month) => ({ key: month, label: formatMonth(monthDate(month)), months: [month] })),
  ];
}

/** „Dezember 2026“ oder „Juli 2026 bis Dezember 2026“ */
export function periodText({ months }: Period): string {
  const [first, last] = [months[0], months.at(-1)];
  if (!first || !last) return "";
  return first === last ? formatMonth(monthDate(first)) : `${formatMonth(monthDate(first))} bis ${formatMonth(monthDate(last))}`;
}

/** Möglicher Zusatzbetrag aller Hinweise, egal wie entschieden wurde. Zu viel Berechnetes zählt nicht mit. */
function possibleAmount(findings: Finding[]): number {
  const cents = findings.filter((finding) => finding.direction !== "overbilled").reduce((sum, finding) => sum + Math.round(Math.abs(finding.amount ?? 0) * 100), 0);
  return cents / 100;
}

export interface PeriodReport {
  /** Projekte mit mindestens einer Prüfung im Zeitraum, zuletzt geprüfte zuerst. */
  reviewed: Array<{ summary: ProjectSummary; reviewedAt: IsoDateTime; found: number; foundAmount: number; confirmedAmount: number }>;
  /** Im Zeitraum gefundene Hinweise. */
  found: Finding[];
  foundAmount: number;
  /** amount ist null, wenn zu keinem dieser Hinweise ein Betrag bekannt ist. */
  byCategory: Array<{ category: FindingCategory; count: number; amount: number | null }>;
  /** Im Zeitraum bestätigte Zusatzleistungen. Gefunden wurden sie vielleicht schon früher. */
  confirmed: Finding[];
  confirmedAmount: number;
  /** Im Zeitraum bestätigte Korrekturen zugunsten des Kunden. */
  corrections: Finding[];
  correctionAmount: number;
}

export function periodReport(summaries: ProjectSummary[], runs: AnalysisRun[], months: Month[]): PeriodReport {
  const included = new Set(months);
  const inPeriod = (value: IsoDateTime | null) => value !== null && included.has(monthOf(value));
  const findings = summaries.flatMap((summary) => summary.findings);
  const found = findings.filter((finding) => inPeriod(finding.createdAt));
  const decided = findings.filter((finding) => finding.status === "confirmed" && inPeriod(finding.decidedAt));
  const totals = totalsOf(decided);

  const reviewed = summaries.flatMap((summary) => {
    const reviewedAt = runs
      .filter((run) => run.projectId === summary.project.id && inPeriod(run.finishedAt))
      .map((run) => run.finishedAt)
      .sort()
      .at(-1);
    if (!reviewedAt) return [];
    const own = found.filter((finding) => finding.projectId === summary.project.id);
    return [
      {
        summary,
        reviewedAt,
        found: own.length,
        foundAmount: possibleAmount(own),
        confirmedAmount: totalsOf(decided.filter((finding) => finding.projectId === summary.project.id)).confirmedAmount,
      },
    ];
  });

  return {
    reviewed: reviewed.sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt)),
    found,
    foundAmount: possibleAmount(found),
    byCategory: FINDING_CATEGORIES.map((category) => {
      const own = found.filter((finding) => finding.category === category);
      return { category, count: own.length, amount: own.some((finding) => finding.amount !== null) ? possibleAmount(own) : null };
    })
      .filter((entry) => entry.count > 0)
      .sort((a, b) => (b.amount ?? -1) - (a.amount ?? -1) || b.count - a.count),
    confirmed: decided.filter((finding) => finding.direction !== "overbilled"),
    confirmedAmount: totals.confirmedAmount,
    corrections: decided.filter((finding) => finding.direction === "overbilled"),
    correctionAmount: totals.correctionAmount,
  };
}

export interface MonthFigures {
  month: Month;
  reviewed: number;
  found: number;
  foundAmount: number;
  confirmed: number;
  confirmedAmount: number;
}

export function monthlyFigures(summaries: ProjectSummary[], runs: AnalysisRun[], months: Month[]): MonthFigures[] {
  return months.map((month) => {
    const report = periodReport(summaries, runs, [month]);
    return {
      month,
      reviewed: report.reviewed.length,
      found: report.found.length,
      foundAmount: report.foundAmount,
      confirmed: report.confirmed.length,
      confirmedAmount: report.confirmedAmount,
    };
  });
}

export const monthSummary = ({ reviewed, found }: Pick<MonthFigures, "reviewed" | "found">): string => {
  if (found > 0) return count(found, "Hinweis", "Hinweise");
  return reviewed > 0 ? "Keine Hinweise" : "Keine Prüfung";
};
