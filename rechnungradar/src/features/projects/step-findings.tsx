"use client";

import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Flow, Step } from "@/domain/flow";
import { findingCategoryLabel } from "@/domain/labels";
import type { ProjectSummary } from "@/domain/stats";
import type { Finding, FindingStatus, Id } from "@/domain/types";
import { cn } from "@/lib/cn";
import { count } from "@/lib/format";
import { Disclaimer } from "../analysis/disclaimer";
import { FindingAmount } from "../analysis/finding-parts";
import { byAmount, FindingRow } from "../analysis/finding-row";
import { FindingView } from "../analysis/finding-view";
import { ActionBar, StepFrame, StickyBar } from "../flow/step-frame";
import { ResultView } from "./step-result";

interface Props {
  summary: ProjectSummary;
  flow: Flow;
  /** Geöffneter Hinweis aus der Adresse. Ohne Angabe der erste offene. */
  openId: Id | null;
  onOpen: (id: Id | null) => void;
  onStep: (step: Step) => void;
}

/** Schritt 4: Ein Hinweis nach dem anderen, und wenn alles entschieden ist, das Ergebnis. */
export function FindingsStep({ summary, flow, openId, onOpen, onStep }: Props) {
  const findings = useMemo(() => [...summary.findings].sort(byAmount), [summary.findings]);
  const current = findings.find((finding) => finding.id === openId) ?? findings.find((finding) => finding.status === "open") ?? null;

  if (findings.length === 0 && !flow.done.pruefung) {
    const missing = !flow.readiness.ready;
    return (
      <StepFrame
        step="hinweise"
        title="Hier entscheiden Sie über jeden Hinweis"
        description={
          missing
            ? "Zuerst braucht die Prüfung Ihre Dokumente. Danach steht hier, was auf der Rechnung fehlen könnte."
            : "Zuerst läuft die KI-Prüfung. Danach steht hier, was auf der Rechnung fehlen könnte."
        }
        action={
          <ActionBar>
            <Button size="lg" onClick={() => onStep(flow.step)}>
              {missing ? "Dokumente hinzufügen" : "Zur KI-Prüfung"}
            </Button>
          </ActionBar>
        }
      />
    );
  }
  if (!current) return <ResultView summary={summary} findings={findings} onOpen={onOpen} />;
  return <Review summary={summary} findings={findings} current={current} onOpen={onOpen} />;
}

function Review({ summary, findings, current, onOpen }: { summary: ProjectSummary; findings: Finding[]; current: Finding; onOpen: (id: Id | null) => void }) {
  const [showAll, setShowAll] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const shownId = useRef(current.id);
  const index = findings.findIndex((finding) => finding.id === current.id);
  const decided = findings.filter((finding) => finding.status !== "open").length;

  // Der nächste Hinweis beginnt oben, auch wenn der vorige bis zum Ende gelesen war.
  useEffect(() => {
    if (shownId.current === current.id) return;
    shownId.current = current.id;
    top.current?.scrollIntoView({ block: "start" });
  }, [current.id]);

  const nextOpen = [...findings.slice(index + 1), ...findings.slice(0, index)].find((finding) => finding.status === "open") ?? null;
  const goTo = (position: number) => onOpen(findings[(position + findings.length) % findings.length]?.id ?? null);

  return (
    <div className="grid gap-x-8 gap-y-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div ref={top} className="min-w-0 scroll-mt-3">
        <StepFrame
          step="hinweise"
          name="Hinweise prüfen"
          title={findings.length === 1 ? "Ein Hinweis" : `Hinweis ${index + 1} von ${findings.length}`}
          aside={
            findings.length > 1 && (
              <div className="flex shrink-0 gap-1.5">
                <IconButton label="Vorheriger Hinweis" onClick={() => goTo(index - 1)} className="border border-line-strong bg-surface">
                  <ChevronLeft className="size-6" aria-hidden="true" />
                </IconButton>
                <IconButton label="Nächster Hinweis" onClick={() => goTo(index + 1)} className="border border-line-strong bg-surface">
                  <ChevronRight className="size-6" aria-hidden="true" />
                </IconButton>
              </div>
            )
          }
        >
          <Progress findings={findings} currentId={current.id} decided={decided} />
          <FindingView finding={current} documents={summary.documents} onDecided={(finding) => finding.status === "open" && onOpen(nextOpen?.id ?? null)}>
            {({ answers, decision, deciding }) => (
              <div>
                <Card className="px-5 pt-4 pb-5 sm:p-6">
                  <h3 className="text-xl font-bold break-words">{current.title}</h3>
                  <p className="mt-0.5 mb-5 flex flex-wrap items-baseline gap-x-3">
                    <FindingAmount finding={current} className="text-2xl font-extrabold!" />
                    <span className="text-ink-2">{findingCategoryLabel[current.category]}</span>
                  </p>
                  {answers}
                </Card>
                <StickyBar>
                  {deciding ? (
                    <>
                      {decision}
                      {decided === 0 && <p className="mt-2 text-sm text-ink-2 max-sm:hidden">Alles lässt sich später ändern.</p>}
                    </>
                  ) : (
                    <div className="grid gap-3">
                      {decision}
                      <Button size="lg" className="max-sm:w-full sm:justify-self-end" onClick={() => onOpen(nextOpen?.id ?? null)}>
                        {nextOpen ? "Nächster offener Hinweis" : "Zum Ergebnis"}
                      </Button>
                    </div>
                  )}
                </StickyBar>
              </div>
            )}
          </FindingView>
        </StepFrame>
      </div>

      <aside aria-label="Alle Hinweise dieses Projekts" className="space-y-4 xl:pt-22">
        {findings.length > 1 && (
          <Card className="overflow-hidden">
            <button
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll(!showAll)}
              className="flex min-h-13 w-full items-center justify-between gap-3 px-5 text-left font-bold xl:pointer-events-none"
            >
              Alle {count(findings.length, "Hinweis", "Hinweise")}
              <ChevronDown className={cn("size-5 text-ink-2 transition-transform xl:hidden", showAll && "rotate-180")} aria-hidden="true" />
            </button>
            <ul className={cn("divide-y divide-line border-t border-line", !showAll && "max-xl:hidden")}>
              {findings.map((finding) => (
                <li key={finding.id}>
                  <FindingRow finding={finding} active={finding.id === current.id} onClick={() => onOpen(finding.id)} />
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Disclaimer />
      </aside>
    </div>
  );
}

const segment: Record<FindingStatus, string> = { open: "bg-line-strong", confirmed: "bg-mint-400", rejected: "bg-ink-3", unclear: "bg-amber-500" };

/** Ein Strich je Hinweis, gefärbt nach der Entscheidung, daneben der Stand in Worten. */
function Progress({ findings, currentId, decided }: { findings: Finding[]; currentId: Id; decided: number }) {
  if (findings.length < 2) return null;
  return (
    <div className="flex items-center gap-4">
      <span className="flex flex-1 gap-1" aria-hidden="true">
        {findings.map((finding) => (
          <span key={finding.id} className={cn("h-2 min-w-1 flex-1 rounded-full transition-colors", segment[finding.status], finding.id === currentId && "ring-2 ring-ink ring-offset-2 ring-offset-page")} />
        ))}
      </span>
      <span className="tabular shrink-0 text-sm text-ink-2">
        {decided} von {findings.length} entschieden
      </span>
    </div>
  );
}
