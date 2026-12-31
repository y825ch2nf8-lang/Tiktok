"use client";

import { CircleCheck, FileDown, ListChecks } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/tabs";
import { findingStatusLabel } from "@/domain/labels";
import { totalsOf, type ProjectSummary } from "@/domain/stats";
import { FINDING_STATUSES, type Finding, type FindingStatus, type Id } from "@/domain/types";
import { count, formatEuro } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import { Disclaimer } from "../analysis/disclaimer";
import { byAmount, FindingRow } from "../analysis/finding-row";
import { ExportDialog } from "./export-dialog";
import { FindingDialog } from "./finding-dialog";

type Filter = "alle" | FindingStatus;

/** Alle Hinweise mehrerer Projekte: der Reihe nach entscheiden, Überblick behalten, exportieren. */
export function InvoiceCheck({ summaries }: { summaries: ProjectSummary[] }) {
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

  const items: Array<{ key: Filter; label: string; badge: number }> = [
    ...FINDING_STATUSES.map((status) => ({ key: status, label: findingStatusLabel[status], badge: findings.filter((finding) => finding.status === status).length })),
    { key: "alle" as const, label: "Alle", badge: findings.length },
  ].filter((item) => item.badge > 0 || item.key === filter);

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <div>
            <p className="font-semibold text-ink-2">{totals.open > 0 ? "Auf Ihren Rechnungen könnten fehlen" : "Von Ihnen bestätigt"}</p>
            <p className="tabular mt-0.5 text-3xl font-extrabold tracking-[-0.01em]" data-testid="summe">
              {formatEuro(totals.open > 0 ? totals.openAmount : totals.confirmedAmount)}
            </p>
            <p className="mt-1 text-sm text-ink-2">
              {totals.open > 0
                ? [
                    `aus ${count(totals.open, "offenen Hinweis", "offenen Hinweisen")}`,
                    totals.confirmedAmount > 0 && `bereits bestätigt: ${formatEuro(totals.confirmedAmount)}`,
                    totals.unclearAmount > 0 && `unklar: ${formatEuro(totals.unclearAmount)}`,
                  ]
                    .filter(Boolean)
                    .join(", ")
                : totals.unclear > 0
                  ? `Alles entschieden, ${totals.unclear} davon unklar`
                  : "Alle Hinweise sind entschieden"}
            </p>
          </div>
          <div className="grid w-full gap-2.5 sm:flex sm:w-auto sm:flex-row-reverse">
            {queue[0] && (
              <Button size="lg" icon={<ListChecks className="size-5.5" aria-hidden="true" />} onClick={() => queue[0] && setOpenId(queue[0].id)}>
                Der Reihe nach prüfen
              </Button>
            )}
            <Button size="lg" variant={queue[0] ? "secondary" : "primary"} icon={<FileDown className="size-5.5" aria-hidden="true" />} onClick={() => setExporting(true)}>
              Exportieren
            </Button>
          </div>
        </div>
      </Card>

      <Segmented label="Nach Entscheidung filtern" items={items} value={filter} onChange={setFilter} />

      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CircleCheck className="size-10" strokeWidth={1.5} aria-hidden="true" />}
            title={filter === "open" ? "Alles entschieden" : "Nichts in dieser Auswahl"}
            action={
              <Button variant="secondary" onClick={() => setFilter("alle")}>
                Alle Hinweise zeigen
              </Button>
            }
          >
            {filter === "open" && "Bestätigte Hinweise können Sie jetzt exportieren und in Ihre Rechnung übernehmen."}
          </EmptyState>
        </Card>
      ) : (
        groups.map(({ summary, visible }) => (
          <Card key={summary.project.id} className="overflow-hidden">
            <SectionHeader
              title={summary.project.name}
              description={summary.project.customerName}
              className="px-5 pt-4 pb-2"
              action={
                <Link href={projectPath(summary.project.id)} className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-700 underline-offset-3 hover:underline">
                  Zum Projekt
                </Link>
              }
            />
            <ul className="divide-y divide-line">
              {visible.map((finding) => (
                <li key={finding.id}>
                  <FindingRow finding={finding} onClick={() => setOpenId(finding.id)} />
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
