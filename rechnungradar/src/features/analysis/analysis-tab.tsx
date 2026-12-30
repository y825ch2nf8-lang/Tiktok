"use client";

import { CircleCheck, Plus, ScanSearch } from "lucide-react";
import { useMemo } from "react";
import { checkReadiness } from "@/analysis/run";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState, Notice, Spinner } from "@/components/ui/feedback";
import { useRuns } from "@/data/queries";
import { errorMessage } from "@/data/repository";
import { usePublicConfig, useWorkspace } from "@/data/workspace";
import { documentKindLabel, engineLabel } from "@/domain/labels";
import { isOutdated, type ProjectSummary } from "@/domain/stats";
import type { DocumentKind, Id } from "@/domain/types";
import { count, formatDateTime, formatEuro } from "@/lib/format";
import { byAmount, FindingList } from "./finding-list";
import type { Analysis } from "./use-analysis";

const CHECKED = [
  "Zusatzleistungen aus E-Mails und Änderungswünschen, die nicht auf der Rechnung stehen",
  "Mehrstunden aus Stundennachweisen",
  "Änderungen am Umfang gegenüber Angebot und Auftrag",
  "Andere Mengen und Preise auf der Rechnung als im Angebot",
  "Vereinbarte Positionen, die auf der Rechnung fehlen",
  "Unklare oder widersprüchliche Angaben",
];

export function Disclaimer() {
  return (
    <p className="max-w-[76ch] px-1 text-sm text-ink-2">
      Die Prüfung liefert Hinweise, keine Entscheidungen. Sie ersetzt keine Rechts- oder Steuerberatung. Was auf die Rechnung kommt, legen Sie fest.
    </p>
  );
}

export function AnalysisTab({
  summary,
  analysis,
  openId,
  onOpen,
  onAddDocument,
}: {
  summary: ProjectSummary;
  analysis: Analysis;
  openId: Id | null;
  onOpen: (id: Id | null) => void;
  onAddDocument: () => void;
}) {
  const { project, documents, findings, totals } = summary;
  const { mode } = useWorkspace();
  const config = usePublicConfig();
  const runs = useRuns();
  const ai = mode === "demo" ? config.demoAiAvailable : config.aiAvailable;
  const lastRun = runs.data?.find((run) => run.projectId === project.id) ?? null;
  const readiness = checkReadiness(documents);
  const open = useMemo(() => findings.filter((finding) => finding.status === "open").sort(byAmount), [findings]);
  const decided = useMemo(
    () => findings.filter((finding) => finding.status !== "open").sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? "")),
    [findings],
  );
  const reviewed = project.lastReviewedAt !== null;

  const openNext = (id: Id) => {
    const index = open.findIndex((finding) => finding.id === id);
    const next = open[index + 1] ?? open.find((finding) => finding.id !== id) ?? null;
    onOpen(next?.id ?? null);
  };

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        {analysis.running ? (
          <Running documents={documents.filter((document) => document.extractionStatus === "done").length} ai={ai} />
        ) : !readiness.ready ? (
          <>
            <h2 className="text-lg font-bold">Für eine Prüfung fehlt noch etwas</h2>
            <p className="mt-1 max-w-[68ch] text-ink-2">Die Prüfung vergleicht Dokumente miteinander. {readiness.missing.join(" ")}</p>
            <Button className="mt-4" icon={<Plus className="size-5" aria-hidden="true" />} onClick={onAddDocument}>
              Dokumente hinzufügen
            </Button>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <div className="min-w-0 flex-1 basis-72">
              <h2 className="text-lg font-bold">
                {!reviewed ? "Bereit für die erste Prüfung" : open.length > 0 ? `${count(open.length, "Hinweis wartet", "Hinweise warten")} auf Ihre Entscheidung` : "Alle Hinweise sind entschieden"}
              </h2>
              <p className="mt-0.5 text-ink-2">
                {!reviewed
                  ? `Verglichen werden ${kindsText(documents.map((document) => document.kind))}.`
                  : [
                      totals.openAmount > 0 && `Möglicher Zusatzbetrag: ${formatEuro(totals.openAmount)} netto.`,
                      totals.confirmedAmount > 0 && `Bestätigt: ${formatEuro(totals.confirmedAmount)}.`,
                      lastRun && `Zuletzt geprüft am ${formatDateTime(lastRun.finishedAt)}, ${engineLabel[lastRun.engine]}.`,
                    ]
                      .filter(Boolean)
                      .join(" ")}
              </p>
            </div>
            <Button variant={reviewed && !isOutdated(project, documents) ? "secondary" : "primary"} icon={<ScanSearch className="size-5" aria-hidden="true" />} onClick={analysis.start}>
              {reviewed ? "Erneut prüfen" : "Prüfung starten"}
            </Button>
          </div>
        )}

        {!analysis.running && analysis.error && (
          <Notice tone="error" title="Die Prüfung hat nicht geklappt" className="mt-4">
            {errorMessage(analysis.error)}
          </Notice>
        )}
        {analysis.outcome?.notice && (
          <Notice tone="warning" className="mt-4">
            {analysis.outcome.notice}
          </Notice>
        )}
        {!analysis.running && readiness.ready && isOutdated(project, documents) && (
          <Notice tone="warning" className="mt-4">
            Seit der letzten Prüfung sind Dokumente dazugekommen. Prüfen Sie erneut, damit sie berücksichtigt werden.
          </Notice>
        )}
        {!analysis.running &&
          readiness.ready &&
          readiness.hints.map((hint) => (
            <Notice key={hint} className="mt-4">
              {hint}
            </Notice>
          ))}
        {!analysis.running && (
          <Disclosure title="Was wird geprüft?" className="mt-4">
            <ul className="list-disc space-y-1 pl-5">
              {CHECKED.map((entry) => (
                <li key={entry}>{entry}</li>
              ))}
            </ul>
            <p className="mt-2.5">
              {ai
                ? "Die KI von OpenAI liest die Dokumente im Zusammenhang. Zusätzlich rechnet eine eingebaute Regelprüfung alle Positionen nach."
                : "Zurzeit arbeitet die eingebaute Regelprüfung. Sie vergleicht Positionen, Mengen, Preise, Stunden und Zusagen. Mit einem OpenAI-Schlüssel liest zusätzlich die KI die Dokumente im Zusammenhang."}
            </p>
          </Disclosure>
        )}
      </Card>

      {open.length > 0 && (
        <Card className="overflow-hidden">
          <SectionHeader title="Zu entscheiden" className="px-5 pt-4.5 pb-2" />
          <FindingList findings={open} documents={documents} openId={openId} onOpen={onOpen} onDecided={(finding) => openNext(finding.id)} />
        </Card>
      )}

      {reviewed && findings.length === 0 && !analysis.running && (
        <Card>
          <EmptyState icon={<CircleCheck className="size-10" strokeWidth={1.5} aria-hidden="true" />} title="Nichts Auffälliges gefunden">
            In den Dokumenten gibt es keine Abweichung, die gemeldet werden sollte. Das ist keine Garantie: Was nicht in den Dokumenten steht, kann die Prüfung nicht sehen.
          </EmptyState>
        </Card>
      )}

      {decided.length > 0 && (
        <Card className="overflow-hidden">
          <SectionHeader title="Entschieden" className="px-5 pt-4.5 pb-2" />
          <FindingList findings={decided} documents={documents} openId={openId} onOpen={onOpen} />
        </Card>
      )}

      {lastRun && lastRun.notes.length > 0 && (
        <Card className="px-5 py-3">
          <Disclosure title={`Geprüft, aber nicht gemeldet (${lastRun.notes.length})`}>
            <ul className="list-disc space-y-1.5 pl-5">
              {lastRun.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Disclosure>
        </Card>
      )}

      <Disclaimer />
    </div>
  );
}

/** „1 Angebot, 2 E-Mails und 1 Rechnung“ */
function kindsText(kinds: DocumentKind[]): string {
  const plural: Partial<Record<DocumentKind, string>> = { offer: "Angebote", order: "Aufträge", change: "Änderungswünsche", email: "E-Mails", timesheet: "Stundennachweise", invoice: "Rechnungen", other: "sonstige Dokumente" };
  const parts = [...new Set(kinds)].map((kind) => count(kinds.filter((entry) => entry === kind).length, kind === "other" ? "sonstiges Dokument" : documentKindLabel[kind], plural[kind] ?? documentKindLabel[kind]));
  return parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} und ${parts.at(-1)}`;
}

function Running({ documents, ai }: { documents: number; ai: boolean }) {
  return (
    <div role="status" className="flex items-center gap-4">
      <Spinner className="size-9 shrink-0 text-teal-600" />
      <div>
        <h2 className="text-lg font-bold">{count(documents, "Dokument wird", "Dokumente werden")} verglichen</h2>
        <p className="text-ink-2">{ai ? "Mit KI dauert das bis zu zwei Minuten. Bitte lassen Sie diese Seite so lange offen." : "Das dauert nur einen Moment."}</p>
      </div>
    </div>
  );
}
