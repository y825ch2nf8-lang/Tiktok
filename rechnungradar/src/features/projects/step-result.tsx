"use client";

import { CircleHelp, FileDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/feedback";
import { chainLink, type FindingTotals, type ProjectSummary } from "@/domain/stats";
import type { Finding, Id } from "@/domain/types";
import { count, formatEuro } from "@/lib/format";
import { Disclaimer } from "../analysis/disclaimer";
import { FindingRow } from "../analysis/finding-row";
import { ActionBar, StepFrame } from "../flow/step-frame";
import { ExportDialog } from "../invoice-check/export-dialog";

/** Ende des Ablaufs: Was gehört noch auf die Rechnung, und wie kommt es dorthin? */
export function ResultView({ summary, findings, onOpen }: { summary: ProjectSummary; findings: Finding[]; onOpen: (id: Id) => void }) {
  const [exporting, setExporting] = useState(false);
  const { totals } = summary;
  const unclear = findings.filter((finding) => finding.status === "unclear");
  const nothing = findings.length === 0;

  return (
    <StepFrame
      step="hinweise"
      title="Fertig geprüft"
      description={
        nothing
          ? "In den Dokumenten wurde nichts Auffälliges gefunden. Sie können trotzdem einen Prüfbericht für Ihre Unterlagen erstellen."
          : `Sie haben ${findings.length === 1 ? "den einen Hinweis" : `alle ${findings.length} Hinweise`} entschieden: ${decisionsText(totals)}.`
      }
      action={
        <ActionBar status="PDF, Tabelle oder Text. Verschickt wird nichts.">
          <Button size="lg" icon={<FileDown className="size-5.5" aria-hidden="true" />} onClick={() => setExporting(true)}>
            Ergebnis exportieren
          </Button>
        </ActionBar>
      }
    >
      {!nothing && <ResultCard summary={summary} />}
      {unclear.length > 0 && (
        <Notice
          tone="warning"
          title={unclear.length === 1 ? "Ein Hinweis ist noch unklar" : `${unclear.length} Hinweise sind noch unklar`}
          action={
            unclear[0] && (
              <Button size="sm" variant="secondary" icon={<CircleHelp className="size-4.5" aria-hidden="true" />} onClick={() => unclear[0] && onOpen(unclear[0].id)}>
                {unclear.length === 1 ? "Hinweis öffnen" : "Ersten Hinweis öffnen"}
              </Button>
            )
          }
        >
          Klären Sie die Stelle, zum Beispiel mit einer Rückfrage beim Kunden. Danach können Sie die Entscheidung ändern.
        </Notice>
      )}
      {!nothing && (
        <Card className="overflow-hidden">
          <h3 className="px-5 pt-4 pb-2 text-lg font-bold">Ihre Entscheidungen</h3>
          <ul className="divide-y divide-line border-t border-line">
            {findings.map((finding) => (
              <li key={finding.id}>
                <FindingRow finding={finding} onClick={() => onOpen(finding.id)} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Disclaimer />
      {exporting && <ExportDialog summaries={[summary]} onClose={() => setExporting(false)} />}
    </StepFrame>
  );
}

/** „5 bestätigt, 1 abgelehnt und 1 unklar“ */
function decisionsText({ confirmed, corrections, rejected, unclear }: FindingTotals): string {
  const parts = [
    confirmed + corrections > 0 && `${confirmed + corrections} bestätigt`,
    rejected > 0 && `${rejected} abgelehnt`,
    unclear > 0 && `${unclear} unklar`,
  ].filter(Boolean);
  return parts.length < 2 ? String(parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} und ${parts.at(-1)}`;
}

/** Rechnet vor, wie sich die Rechnungssumme durch die bestätigten Hinweise ändern würde. */
function ResultCard({ summary }: { summary: ProjectSummary }) {
  const { confirmedAmount, confirmed, correctionAmount } = summary.totals;
  const invoiced = chainLink(summary.documents, ["invoice"]).net;
  const changes = confirmedAmount + correctionAmount > 0;
  const rows: Array<[string, number]> = [
    ["Bisher berechnet, laut Rechnung", invoiced ?? 0],
    ["Von Ihnen bestätigt", confirmedAmount],
    ...(correctionAmount > 0 ? [["Korrekturen zugunsten des Kunden", -correctionAmount] as [string, number]] : []),
  ];
  return (
    <Card className="p-5 sm:p-7">
      <p className="font-semibold text-ink-2">{confirmed > 0 ? "Das gehört noch auf die Rechnung" : "Auf der Rechnung fehlt nach Ihrer Prüfung nichts"}</p>
      <p className="tabular mt-1 text-hero font-extrabold tracking-[-0.02em]" data-testid="bestaetigt">
        {formatEuro(confirmedAmount)}
      </p>
      <p className="mt-1 text-ink-2">{confirmed > 0 ? `netto, aus ${count(confirmed, "bestätigtem Hinweis", "bestätigten Hinweisen")}` : "netto bestätigt"}</p>
      {invoiced !== null && changes && (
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
      )}
      {confirmed > 0 && (
        <p className="mt-4 max-w-[60ch] text-sm text-ink-2">
          RechnungRadar ändert und verschickt keine Rechnung. Übernehmen Sie die Positionen in Ihrem Rechnungsprogramm.
        </p>
      )}
    </Card>
  );
}
