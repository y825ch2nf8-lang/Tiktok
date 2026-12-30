"use client";

import { ChevronRight, CircleCheck, FileDown } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/tabs";
import { confidenceLabel, confidenceLevel } from "@/domain/confidence";
import { findingCategoryLabel, findingStatusLabel } from "@/domain/labels";
import { chainLink, totalsOf, type ProjectSummary } from "@/domain/stats";
import { FINDING_STATUSES, type Finding, type FindingStatus, type Id } from "@/domain/types";
import { count, formatEuro } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import { Disclaimer } from "../analysis/analysis-tab";
import { byAmount } from "../analysis/finding-list";
import { FindingAmount, FindingStatusBadge } from "../analysis/finding-parts";
import { ExportDialog } from "./export-dialog";
import { FindingDialog } from "./finding-dialog";

type Filter = "alle" | FindingStatus;

/** Mögliche fehlende Rechnungspositionen: entscheiden, Überblick behalten, exportieren. Für ein Projekt oder alle. */
export function InvoiceCheck({ summaries, showProject }: { summaries: ProjectSummary[]; showProject: boolean }) {
  const findings = useMemo(() => summaries.flatMap((summary) => summary.findings), [summaries]);
  const totals = useMemo(() => totalsOf(findings), [findings]);
  const [filter, setFilter] = useState<Filter>(() => (totals.open > 0 ? "open" : "alle"));
  const [openId, setOpenId] = useState<Id | null>(null);
  const [exporting, setExporting] = useState(false);

  const groups = summaries
    .map((summary) => ({ summary, visible: summary.findings.filter((finding) => filter === "alle" || finding.status === filter).sort(byAmount) }))
    .filter(({ visible }) => visible.length > 0);
  const queue = summaries.flatMap((summary) => summary.findings.filter((finding) => finding.status === "open").sort(byAmount));

  const current = findings.find((finding) => finding.id === openId) ?? null;
  const currentSummary = current && summaries.find((summary) => summary.project.id === current.projectId);
  const position = current?.status === "open" ? `Hinweis ${queue.findIndex((finding) => finding.id === current.id) + 1} von ${queue.length}` : null;

  const goOn = (decided: Finding) => {
    if (decided.status !== "open") return setOpenId(null); // Eine geänderte Entscheidung schließt das Fenster.
    const index = queue.findIndex((finding) => finding.id === decided.id);
    const next = queue[index + 1] ?? queue.find((finding) => finding.id !== decided.id);
    setOpenId(next?.id ?? null);
  };

  if (findings.length === 0) {
    return (
      <Card>
        <EmptyState icon={<CircleCheck className="size-10" strokeWidth={1.5} aria-hidden="true" />} title="Keine Hinweise vorhanden">
          Sobald eine Prüfung mögliche fehlende Positionen findet, stehen sie hier.
        </EmptyState>
      </Card>
    );
  }

  const items: Array<{ key: Filter; label: string; badge: number }> = [
    ...FINDING_STATUSES.map((status) => ({ key: status, label: findingStatusLabel[status], badge: findings.filter((finding) => finding.status === status).length })),
    { key: "alle" as const, label: "Alle", badge: findings.length },
  ].filter((item) => item.badge > 0 || item.key === filter);

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-10">
            <Total label="Bestätigt" value={formatEuro(totals.confirmedAmount)} strong />
            <Total label="Zu entscheiden" value={formatEuro(totals.openAmount)} />
            {totals.unclear > 0 && <Total label="Unklar" value={formatEuro(totals.unclearAmount)} />}
            {totals.corrections > 0 && <Total label="Korrekturen" value={formatEuro(-totals.correctionAmount)} />}
          </dl>
          <Button className="max-sm:w-full" icon={<FileDown className="size-5" aria-hidden="true" />} onClick={() => setExporting(true)}>
            Exportieren
          </Button>
        </div>
        {summaries.length === 1 && summaries[0] && <Projection summary={summaries[0]} />}
      </Card>

      <Segmented label="Nach Entscheidung filtern" items={items} value={filter} onChange={setFilter} />

      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CircleCheck className="size-10" strokeWidth={1.5} aria-hidden="true" />}
            title={filter === "open" ? "Alles entschieden" : "Nichts in dieser Auswahl"}
            action={
              <>
                {filter === "open" && <Button onClick={() => setExporting(true)}>Ergebnis exportieren</Button>}
                <Button variant="secondary" onClick={() => setFilter("alle")}>
                  Alle Hinweise zeigen
                </Button>
              </>
            }
          />
        </Card>
      ) : (
        groups.map(({ summary, visible }) => (
          <Card key={summary.project.id} className="overflow-hidden">
            {showProject ? (
              <SectionHeader
                title={summary.project.name}
                description={summary.project.customerName}
                className="px-5 pt-4 pb-2"
                action={
                  <Link href={projectPath(summary.project.id)} className="inline-flex min-h-10 items-center text-sm font-semibold text-teal-700 underline-offset-3 hover:underline">
                    Zum Projekt
                  </Link>
                }
              />
            ) : (
              <SectionHeader title="Mögliche fehlende Rechnungspositionen" description={count(visible.length, "Hinweis", "Hinweise")} className="px-5 pt-4 pb-2" />
            )}
            <ul className="divide-y divide-line">
              {visible.map((finding) => (
                <li key={finding.id}>
                  <button type="button" onClick={() => setOpenId(finding.id)} className="group flex min-h-16 w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-sunken">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-4">
                        <span className="min-w-0 font-semibold break-words">{finding.title}</span>
                        <FindingAmount finding={finding} className="shrink-0" />
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
                        {finding.status !== "open" && <FindingStatusBadge status={finding.status} />}
                        <span>
                          {findingCategoryLabel[finding.category]}
                          {finding.status === "open" && `, ${confidenceLabel[confidenceLevel(finding.confidence)]}`}
                        </span>
                      </span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}

      <Disclaimer />

      {current && currentSummary && (
        <FindingDialog finding={current} summary={currentSummary} position={position} onDecided={goOn} onClose={() => setOpenId(null)} />
      )}
      {exporting && <ExportDialog summaries={summaries} onClose={() => setExporting(false)} />}
    </div>
  );
}

function Total({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className={strong ? "tabular text-2xl font-bold" : "tabular text-2xl font-bold text-ink-2"}>{value}</dd>
    </div>
  );
}

/** Rechnet vor, wie sich die Rechnungssumme durch die bestätigten Hinweise ändern würde. */
function Projection({ summary }: { summary: ProjectSummary }) {
  const invoiced = chainLink(summary.documents, ["invoice"]).net;
  const { confirmedAmount, correctionAmount } = summary.totals;
  if (invoiced === null || confirmedAmount + correctionAmount === 0) return null;
  const rows: Array<[string, number]> = [
    ["Bisher berechnet, laut Rechnung", invoiced],
    ["Bestätigte Zusatzleistungen", confirmedAmount],
    ...(correctionAmount > 0 ? [["Korrekturen zugunsten des Kunden", -correctionAmount] as [string, number]] : []),
  ];
  return (
    <dl className="mt-5 max-w-md border-t border-line pt-4">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-6 py-0.5">
          <dt className="text-ink-2">{label}</dt>
          <dd className="tabular whitespace-nowrap">{formatEuro(value)}</dd>
        </div>
      ))}
      <div className="mt-1.5 flex items-baseline justify-between gap-6 border-t border-line-strong pt-1.5 font-bold">
        <dt>Neue Nettosumme</dt>
        <dd className="tabular whitespace-nowrap">{formatEuro(invoiced + confirmedAmount - correctionAmount)}</dd>
      </div>
    </dl>
  );
}
