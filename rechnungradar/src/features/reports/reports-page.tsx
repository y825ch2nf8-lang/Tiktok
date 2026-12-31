"use client";

import { ChartColumn, ChevronRight, FileDown } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { MonthChart } from "@/components/charts/month-chart";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, PageHeader, SectionHeader } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState, ListSkeleton } from "@/components/ui/feedback";
import { Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { ShortList } from "@/components/ui/short-list";
import { useRuns } from "@/data/queries";
import { findingCategoryLabel } from "@/domain/labels";
import { monthDate, monthlyFigures, monthSummary, periodReport, reportPeriods, type MonthFigures, type PeriodReport } from "@/domain/report";
import { signedAmount } from "@/domain/stats";
import type { Finding } from "@/domain/types";
import { forExport } from "@/export/findings";
import { count, formatDate, formatEuro, formatMonth } from "@/lib/format";
import { replaceUrl } from "@/lib/replace-url";
import { projectPath } from "@/lib/routes";
import { useProjectSummaries } from "../projects/use-summaries";
import { ReportExportDialog } from "./report-export-dialog";

export function ReportsPage() {
  const params = useSearchParams();
  const { summaries, error, retry } = useProjectSummaries();
  const runs = useRuns();
  const [exporting, setExporting] = useState(false);
  const periods = useMemo(() => reportPeriods(new Date()), []);
  const requested = params.get("zeitraum");
  const period = periods.find((entry) => entry.key === requested) ?? periods[0];
  const choose = (key: string) => replaceUrl(key === periods[0]?.key ? "/berichte" : `/berichte?zeitraum=${key}`);

  const data = useMemo(
    () =>
      summaries && runs.data && period
        ? { report: periodReport(summaries, runs.data, period.months), months: monthlyFigures(summaries, runs.data, period.months) }
        : null,
    [summaries, runs.data, period],
  );

  if (error || runs.isError) {
    return (
      <>
        <PageHeader title="Berichte" />
        <LoadError
          error={error ?? runs.error}
          onRetry={() => {
            retry();
            if (runs.isError) void runs.refetch();
          }}
        />
      </>
    );
  }
  if (!data || !summaries || !period) {
    return (
      <>
        <PageHeader title="Berichte" />
        <ListSkeleton />
      </>
    );
  }

  const { report, months } = data;
  const everReviewed = summaries.some(({ project }) => project.lastReviewedAt !== null);
  const empty = report.reviewed.length + report.found.length + report.confirmed.length + report.corrections.length === 0;

  return (
    <>
      <PageHeader
        title="Berichte"
        description="Was geprüft, gefunden und bestätigt wurde. Auch als PDF oder CSV zum Mitnehmen."
        actions={
          everReviewed && (
            <Button icon={<FileDown className="size-5" aria-hidden="true" />} onClick={() => setExporting(true)} disabled={empty}>
              Exportieren
            </Button>
          )
        }
      />
      {!everReviewed ? (
        <Card>
          <EmptyState
            icon={<ChartColumn className="size-10" strokeWidth={1.5} aria-hidden="true" />}
            title="Noch nichts zu berichten"
            action={<LinkButton href="/projekte">Zu den Projekten</LinkButton>}
          >
            Nach der ersten Prüfung sehen Sie hier, was Monat für Monat gefunden und bestätigt wurde.
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-5">
          <Select aria-label="Zeitraum" className="sm:max-w-xs" value={period.key} onChange={(event) => choose(event.target.value)}>
            {periods.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.label}
              </option>
            ))}
          </Select>

          <Card className="p-5">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:flex sm:gap-x-12">
              <Figure label="Geprüfte Projekte" value={String(report.reviewed.length)} />
              <Figure label="Gefundene Hinweise" value={String(report.found.length)} />
              <Figure label={`Bestätigte Zusatzleistungen${report.confirmed.length > 0 ? ` (${report.confirmed.length})` : ""}`} value={formatEuro(report.confirmedAmount)} className="col-span-2" />
            </dl>
          </Card>

          {months.length > 1 && !empty && (
            <Card className="p-5">
              <SectionHeader title="Monatliche Übersicht" description="Mögliche und bestätigte Zusatzbeträge, netto" className="mb-5" />
              <MonthChart key={period.key} rows={months} />
              <Disclosure title="Zahlen je Monat" wide className="mt-3">
                <MonthTable rows={months} onChoose={choose} />
              </Disclosure>
            </Card>
          )}

          {empty ? (
            <Card>
              <EmptyState title="In diesem Zeitraum wurde nichts geprüft" action={<Button variant="secondary" onClick={() => choose("12")}>Letzte 12 Monate zeigen</Button>} />
            </Card>
          ) : (
            <>
              <Categories report={report} />
              <ConfirmedList title="Bestätigte Zusatzleistungen" findings={report.confirmed} names={new Map(summaries.map(({ project }) => [project.id, project.name]))} empty="In diesem Zeitraum wurde noch nichts bestätigt." />
              {report.corrections.length > 0 && (
                <ConfirmedList title="Korrekturen zugunsten der Kunden" findings={report.corrections} names={new Map(summaries.map(({ project }) => [project.id, project.name]))} />
              )}
              <ReviewedProjects report={report} />
            </>
          )}
        </div>
      )}
      {exporting && <ReportExportDialog period={period} report={report} months={months} summaries={summaries} onClose={() => setExporting(false)} />}
    </>
  );
}

function Figure({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={`flex flex-col-reverse justify-end ${className ?? ""}`}>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="tabular text-2xl font-bold">{value}</dd>
    </div>
  );
}

function MonthTable({ rows, onChoose }: { rows: MonthFigures[]; onChoose: (month: string) => void }) {
  const number = "tabular py-2 pl-2 text-right whitespace-nowrap sm:pl-3";
  return (
    <table className="w-full border-t border-line text-left text-ink">
      <thead className="text-sm text-ink-2">
        <tr className="border-b border-line">
          <th className="py-2.5 font-semibold">Monat</th>
          <th className={`${number} font-semibold max-sm:hidden`}>Projekte</th>
          <th className={`${number} font-semibold max-sm:hidden`}>Hinweise</th>
          <th className={`${number} font-semibold`}>Gefunden</th>
          <th className={`${number} font-semibold`}>Bestätigt</th>
        </tr>
      </thead>
      <tbody>
        {[...rows].reverse().map((row) => (
          <tr key={row.month} className="border-b border-line last:border-0">
            <td className="py-1">
              <button type="button" onClick={() => onChoose(row.month)} className="min-h-10 text-left font-semibold whitespace-nowrap text-teal-700 underline-offset-3 hover:underline max-sm:min-h-8">
                {formatMonth(monthDate(row.month))}
              </button>
              <span className="block pb-2 text-sm text-ink-2 sm:hidden">{monthSummary(row)}</span>
            </td>
            <td className={`${number} max-sm:hidden`}>{row.reviewed}</td>
            <td className={`${number} max-sm:hidden`}>{row.found}</td>
            <td className={number}>{formatEuro(row.foundAmount)}</td>
            <td className={`${number} font-semibold`}>{formatEuro(row.confirmedAmount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Categories({ report }: { report: PeriodReport }) {
  const largest = Math.max(...report.byCategory.map((entry) => entry.amount ?? 0), 1);
  if (report.byCategory.length === 0) return null;
  return (
    <Card className="p-5">
      <SectionHeader title="Gefundene Hinweise nach Art" description={`Möglicher Betrag zusammen ${formatEuro(report.foundAmount)}`} className="mb-3" />
      <ul className="space-y-3.5">
        {report.byCategory.map((entry) => (
          <li key={entry.category}>
            <span className="flex items-baseline justify-between gap-4">
              <span className="min-w-0">
                {findingCategoryLabel[entry.category]} <span className="text-sm whitespace-nowrap text-ink-2">{count(entry.count, "Hinweis", "Hinweise")}</span>
              </span>
              {entry.amount === null ? <span className="shrink-0 text-ink-2">ohne Betrag</span> : <span className="tabular shrink-0 font-semibold">{formatEuro(entry.amount)}</span>}
            </span>
            {entry.amount !== null && (
              <span className="mt-1.5 block h-2 rounded-full bg-page" aria-hidden="true">
                <span className="block h-full rounded-full bg-amber-500" style={{ width: `${(entry.amount / largest) * 100}%` }} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function LinkRow({ href, title, detail, amount }: { href: string; title: string; detail: ReactNode; amount: ReactNode }) {
  return (
    <li>
      <Link href={href} className="group flex min-h-16 items-center gap-3 px-5 py-3 transition-colors hover:bg-sunken">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{title}</span>
          <span className="block text-sm text-ink-2">{detail}</span>
        </span>
        {amount && <span className="tabular shrink-0 self-start font-semibold">{amount}</span>}
        <ChevronRight className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    </li>
  );
}

function ConfirmedList({ title, findings, names, empty }: { title: string; findings: Finding[]; names: Map<string, string>; empty?: string }) {
  return (
    <Card className="overflow-hidden">
      <SectionHeader title={title} className="px-5 pt-4 pb-2" />
      {findings.length === 0 ? (
        <p className="px-5 pb-5 text-ink-2">{empty}</p>
      ) : (
        <ShortList items={forExport(findings)}>
          {(finding) => {
            const amount = signedAmount(finding);
            return (
              <LinkRow
                key={finding.id}
                href={projectPath(finding.projectId, { step: "hinweise", finding: finding.id })}
                title={finding.title}
                detail={`${names.get(finding.projectId) ?? ""}${finding.decidedAt ? `, bestätigt am ${formatDate(finding.decidedAt)}` : ""}`}
                amount={amount === null ? "Betrag offen" : formatEuro(amount)}
              />
            );
          }}
        </ShortList>
      )}
    </Card>
  );
}

function ReviewedProjects({ report }: { report: PeriodReport }) {
  return (
    <Card className="overflow-hidden">
      <SectionHeader title="Geprüfte Projekte" className="px-5 pt-4 pb-2" />
      {report.reviewed.length === 0 ? (
        <p className="px-5 pb-5 text-ink-2">In diesem Zeitraum wurde kein Projekt geprüft.</p>
      ) : (
        <ShortList items={report.reviewed}>
          {({ summary, reviewedAt, found, foundAmount, confirmedAmount }) => (
            <LinkRow
              key={summary.project.id}
              href={projectPath(summary.project.id)}
              title={summary.project.name}
              detail={`Geprüft am ${formatDate(reviewedAt)}, ${found === 0 ? "keine neuen Hinweise" : `${count(found, "Hinweis", "Hinweise")} über ${formatEuro(foundAmount)}`}`}
              amount={
                confirmedAmount > 0 && (
                  <>
                    {formatEuro(confirmedAmount)}
                    <span className="block text-right text-sm font-normal text-ink-2">bestätigt</span>
                  </>
                )
              }
            />
          )}
        </ShortList>
      )}
    </Card>
  );
}
