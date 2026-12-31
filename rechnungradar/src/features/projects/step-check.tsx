"use client";

import { Check, CircleCheck, RotateCcw, ScanSearch } from "lucide-react";
import { useMemo, useState } from "react";
import { Radar, RadarScan } from "@/components/charts/radar";
import { MAX_DOTS, type RadarItem } from "@/components/charts/radar-layout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { Notice, Spinner } from "@/components/ui/feedback";
import { useRuns } from "@/data/queries";
import { errorMessage } from "@/data/repository";
import { useWorkspace } from "@/data/workspace";
import { chainOf } from "@/domain/chain";
import { confidenceLabel, confidenceLevel } from "@/domain/confidence";
import type { Flow, Step } from "@/domain/flow";
import { engineLabel } from "@/domain/labels";
import type { ProjectSummary } from "@/domain/stats";
import type { Finding, Id, ProjectDocument } from "@/domain/types";
import { cn } from "@/lib/cn";
import { count, formatDateTime, formatEuro } from "@/lib/format";
import { Disclaimer } from "../analysis/disclaimer";
import { byAmount } from "../analysis/finding-row";
import { useAiAvailable, type Analysis } from "../analysis/use-analysis";
import { ActionBar, StepFrame } from "../flow/step-frame";

const CHECKED = [
  "Zusatzleistungen aus E-Mails und Nachträgen, die nicht auf der Rechnung stehen",
  "Mehr Stunden nachgewiesen als berechnet",
  "Änderungen am Umfang gegenüber Angebot und Auftrag",
  "Andere Mengen und Preise auf der Rechnung als im Angebot",
  "Vereinbarte Positionen, die auf der Rechnung fehlen",
  "Unklare oder widersprüchliche Angaben",
];

interface Props {
  summary: ProjectSummary;
  flow: Flow;
  analysis: Analysis;
  onStep: (step: Step) => void;
  onOpenFinding: (id: Id) => void;
}

/** Schritt 3: Die Dokumente vergleichen lassen und sehen, was dabei herauskam. */
export function CheckStep({ summary, flow, analysis, onStep, onOpenFinding }: Props) {
  const { mode } = useWorkspace();
  const ai = useAiAvailable();

  if (analysis.running) return <Running documents={summary.documents} ai={ai} />;

  const failed = analysis.error !== null && (
    <Notice tone="error" title="Die Prüfung hat nicht geklappt">
      {errorMessage(analysis.error)}
    </Notice>
  );

  if (!flow.readiness.ready && !flow.done.pruefung) {
    return (
      <StepFrame
        step="pruefung"
        title="Für die Prüfung fehlt noch etwas"
        description={`Hier werden Ihre Dokumente miteinander verglichen. ${flow.readiness.missing.join(" ")}`}
        action={
          <ActionBar>
            <Button size="lg" onClick={() => onStep("dokumente")}>
              Dokumente hinzufügen
            </Button>
          </ActionBar>
        }
      >
        <Card className="overflow-hidden">
          <ComparisonList documents={summary.documents} />
        </Card>
      </StepFrame>
    );
  }

  if (!flow.done.pruefung) {
    const again = flow.todo === "repeat_check";
    return (
      <StepFrame
        step="pruefung"
        title={again ? "Mit den neuen Dokumenten erneut prüfen" : "KI-Prüfung starten"}
        description={
          again
            ? "Seit der letzten Prüfung sind Dokumente dazugekommen. Ihre bisherigen Entscheidungen bleiben erhalten."
            : "Das wird miteinander verglichen. Danach sehen Sie, was auf der Rechnung fehlen könnte."
        }
        action={
          <ActionBar>
            <Button size="lg" icon={<ScanSearch className="size-5.5" aria-hidden="true" />} onClick={analysis.start}>
              {again ? "Erneut prüfen" : "KI-Prüfung starten"}
            </Button>
          </ActionBar>
        }
      >
        {failed}
        <Card className="overflow-hidden">
          <ComparisonList documents={summary.documents} />
        </Card>
        {flow.readiness.hints.map((hint) => (
          <Notice key={hint}>{hint}</Notice>
        ))}
        <EngineNote ai={ai} demo={mode === "demo"} />
        <WhatIsChecked />
      </StepFrame>
    );
  }

  return <Outcome summary={summary} flow={flow} analysis={analysis} ai={ai} failed={failed} onStep={onStep} onOpenFinding={onOpenFinding} />;
}

/** Was in den Vergleich eingeht, Glied für Glied. Während der Prüfung erscheinen die Haken nacheinander. */
function ComparisonList({ documents, running = false }: { documents: ProjectDocument[]; running?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {chainOf(documents).map(({ key, title, compared }, index) => (
        <li key={key} className="flex min-h-16 items-center gap-3.5 px-5 py-2.5">
          <span
            className={cn("flex size-7 shrink-0 items-center justify-center rounded-full", compared ? "bg-teal-600 text-white" : "border-2 border-dashed border-line-strong", running && "animate-tick")}
            style={running ? { animationDelay: `${250 + index * 480}ms` } : undefined}
            aria-hidden="true"
          >
            {compared && <Check className="size-4" strokeWidth={3.2} />}
          </span>
          <span className="min-w-0">
            <span className="block font-semibold">{title}</span>
            <span className="block text-sm text-ink-2">{compared ?? "Nicht vorhanden"}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Running({ documents, ai }: { documents: ProjectDocument[]; ai: boolean }) {
  return (
    <StepFrame
      step="pruefung"
      title="Ihre Dokumente werden verglichen"
      description={ai ? "Mit KI dauert das bis zu zwei Minuten. Bitte lassen Sie diese Seite so lange offen." : "Das dauert nur einen Moment."}
    >
      <Card className="grid overflow-hidden lg:grid-cols-2 lg:items-center">
        <div className="mx-auto w-full max-w-md px-5 pt-5 lg:pb-5">
          <RadarScan />
        </div>
        <div role="status" aria-label="Die Prüfung läuft">
          <ComparisonList documents={documents} running />
          <p className="flex min-h-16 items-center gap-3.5 border-t border-line px-5 font-semibold">
            <Spinner className="size-7 text-teal-600" />
            Unterschiede werden gesucht
          </p>
        </div>
      </Card>
    </StepFrame>
  );
}

function Outcome({ summary, flow, analysis, ai, failed, onStep, onOpenFinding }: Props & { ai: boolean; failed: React.ReactNode }) {
  const { project, findings, totals } = summary;
  const runs = useRuns();
  const { mode } = useWorkspace();
  const lastRun = runs.data?.find((run) => run.projectId === project.id) ?? null;
  const open = useMemo(() => findings.filter((finding) => finding.status === "open").sort(byAmount), [findings]);
  const fresh = analysis.outcome !== null;

  const title = findings.length === 0 ? "Nichts Auffälliges gefunden" : open.length > 0 ? `${count(open.length, "Hinweis", "Hinweise")} gefunden` : "Alle Hinweise sind entschieden";
  const description =
    findings.length === 0
      ? "In den Dokumenten gibt es keine Abweichung, die gemeldet werden sollte. Das ist keine Garantie: Was nicht in den Dokumenten steht, kann die Prüfung nicht sehen."
      : open.length > 0
        ? totals.openAmount > 0
          ? "Als Nächstes entscheiden Sie bei jedem Hinweis, ob er auf die Rechnung gehört."
          : "Ein Betrag ließ sich nicht beziffern. Bitte sehen Sie sich die Stellen an."
        : `${count(findings.length, "Hinweis wurde", "Hinweise wurden")} gefunden und von Ihnen entschieden.`;

  return (
    <StepFrame
      step="pruefung"
      title={title}
      description={description}
      action={
        <ActionBar>
          <Button size="lg" onClick={() => onStep("hinweise")}>
            {open.length > 0 ? `${open.length === 1 ? "Hinweis" : "Hinweise"} prüfen` : "Ergebnis ansehen"}
          </Button>
        </ActionBar>
      }
    >
      {failed}
      {analysis.outcome?.notice && <Notice tone="warning">{analysis.outcome.notice}</Notice>}
      {open.length > 0 ? (
        <RadarResult open={open} amount={totals.openAmount} reveal={fresh} onOpenFinding={onOpenFinding} />
      ) : (
        <Card className="flex items-center gap-4 p-5 sm:p-6">
          <CircleCheck className="size-11 shrink-0 text-mint-700" strokeWidth={1.6} aria-hidden="true" />
          <p className="text-lg font-semibold">{flow.todo === "finished" && totals.confirmedAmount > 0 ? `${formatEuro(totals.confirmedAmount)} als fehlende Leistung bestätigt` : "Hier ist nichts mehr zu tun"}</p>
        </Card>
      )}

      <Card className="px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p className="text-sm text-ink-2">
            {lastRun ? (
              <>
                Geprüft am {formatDateTime(lastRun.finishedAt)} von: <span className="font-semibold">{engineLabel[lastRun.engine]}</span>
              </>
            ) : (
              "Bereits geprüft"
            )}
          </p>
          <Button variant="secondary" size="sm" icon={<RotateCcw className="size-4.5" aria-hidden="true" />} onClick={analysis.start}>
            Erneut prüfen
          </Button>
        </div>
        {lastRun && lastRun.notes.length > 0 && (
          <Disclosure title={`Geprüft, aber nicht gemeldet (${lastRun.notes.length})`} className="mt-1">
            <ul className="list-disc space-y-1.5 pl-5">
              {lastRun.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Disclosure>
        )}
      </Card>
      <EngineNote ai={ai} demo={mode === "demo"} />
      <Disclaimer />
    </StepFrame>
  );
}

/** Das Ergebnis auf einen Blick: möglicher Betrag, dazu jeder offene Hinweis als Punkt auf dem Radar. */
function RadarResult({ open, amount, reveal, onOpenFinding }: { open: Finding[]; amount: number; reveal: boolean; onOpenFinding: (id: Id) => void }) {
  const [chosen, setChosen] = useState<Id | null>(null);
  const items = useMemo<RadarItem[]>(
    () => open.map(({ id, title, projectId, amount: value, confidence }) => ({ id, title, group: projectId, amount: value, confidence })),
    [open],
  );
  const active = open.find((finding) => finding.id === chosen) ?? open[0];
  return (
    <Card className="grid gap-x-10 p-5 sm:p-7 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-center">
      {/* Der Betrag richtet sich nach der Spalte, nicht nach dem Fenster. Sonst ragt er bei mittlerer Breite ins Radar. */}
      <div className="@container">
        {amount > 0 && (
          <>
            <p className="font-semibold text-ink-2">Auf der Rechnung könnten fehlen</p>
            <p className="tabular mt-1 text-[clamp(2.25rem,17cqi,4rem)] leading-none font-extrabold tracking-[-0.02em]" data-testid="gefunden">
              {formatEuro(amount)}
            </p>
          </>
        )}
        <p className="mt-2 text-sm text-ink-2 max-lg:hidden">
          <Legend shown={open.length} />
        </p>
      </div>
      <div className="mx-auto w-full max-w-lg max-lg:mt-5">
        <Radar items={items} activeId={active?.id ?? null} onActivate={setChosen} reveal={reveal} />
        {active && (
          <div className="mt-3 flex items-center gap-3 rounded-inner bg-page py-2.5 pr-2.5 pl-4" aria-live="polite">
            <p className="min-w-0 flex-1">
              <span className="line-clamp-2 font-semibold">{active.title}</span>
              <span className="block text-sm text-ink-2">
                <span className="tabular font-semibold text-ink">{active.amount === null ? "Ohne Betrag" : formatEuro(Math.abs(active.amount))}</span>, {confidenceLabel[confidenceLevel(active.confidence)]}
              </span>
            </p>
            <Button size="sm" variant="secondary" onClick={() => onOpenFinding(active.id)}>
              Öffnen
            </Button>
          </div>
        )}
        <p className="mt-3 text-sm text-ink-2 lg:hidden">
          <Legend shown={open.length} />
        </p>
      </div>
    </Card>
  );
}

function Legend({ shown }: { shown: number }) {
  return (
    <>
      Jeder Punkt ist ein Hinweis. Je größer, desto höher der Betrag. Je näher an der Mitte, desto sicherer.
      {shown > MAX_DOTS && ` Gezeigt werden die ${MAX_DOTS} größten.`}
    </>
  );
}

/** Sagt offen, wer hier prüft. Eine Regelprüfung wird nirgends als KI-Dienst ausgegeben. */
function EngineNote({ ai, demo }: { ai: boolean; demo: boolean }) {
  if (ai) {
    return (
      <Notice title="Mit KI-Dienst">
        Die KI von OpenAI liest die Texte Ihrer Dokumente im Zusammenhang. Zusätzlich rechnet ein festes Regelwerk alle Positionen nach.
      </Notice>
    );
  }
  return demo ? (
    <Notice title="Demo ohne KI-Dienst">
      Hier vergleicht ein fest eingebautes Regelwerk Positionen, Mengen, Preise, Stunden und Zusagen. Die Dokumente werden wirklich gelesen, es ist aber kein KI-Dienst verbunden. Nichts verlässt diesen Browser.
    </Notice>
  ) : (
    <Notice title="Zurzeit ohne KI-Dienst">
      Ein fest eingebautes Regelwerk vergleicht Positionen, Mengen, Preise, Stunden und Zusagen. Mit einem KI-Dienst werden zusätzlich Zusammenhänge im Text erkannt. Wie Sie ihn verbinden, steht in den Einstellungen unter „Verbindungen“.
    </Notice>
  );
}

function WhatIsChecked() {
  return (
    <Card className="px-5 py-1.5">
      <Disclosure title="Was genau wird geprüft?">
        <ul className="list-disc space-y-1 pl-5">
          {CHECKED.map((entry) => (
            <li key={entry}>{entry}</li>
          ))}
        </ul>
      </Disclosure>
    </Card>
  );
}
