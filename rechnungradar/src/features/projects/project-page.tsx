"use client";

import { ChevronLeft, FolderX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ListSkeleton, Skeleton } from "@/components/ui/feedback";
import { LoadError } from "@/components/ui/load-error";
import { flowOf, STEPS, type Flow, type Step } from "@/domain/flow";
import type { ProjectSummary } from "@/domain/stats";
import type { Id } from "@/domain/types";
import { replaceUrl } from "@/lib/replace-url";
import { projectPath } from "@/lib/routes";
import { useAnalysis } from "../analysis/use-analysis";
import { Stepper } from "../flow/stepper";
import { ProjectTasks } from "../tasks/project-tasks";
import { ProjectStatusBadge } from "./project-row";
import { CheckStep } from "./step-check";
import { DocumentsStep } from "./step-documents";
import { FindingsStep } from "./step-findings";
import { ProjectStep } from "./step-project";
import { useProjectSummaries } from "./use-summaries";

export function ProjectPage({ projectId }: { projectId: Id }) {
  const { summaries, error, retry } = useProjectSummaries();
  const [leaving, setLeaving] = useState(false);
  const summary = summaries?.find(({ project }) => project.id === projectId) ?? null;

  if (error) return <LoadError error={error} onRetry={retry} />;
  if (!summaries || (leaving && !summary)) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-64" />
        <ListSkeleton />
      </div>
    );
  }
  if (!summary) {
    return (
      <Card>
        <EmptyState
          icon={<FolderX className="size-10" strokeWidth={1.5} aria-hidden="true" />}
          title="Dieses Projekt gibt es hier nicht"
          action={<LinkButton href="/projekte">Zu den Projekten</LinkButton>}
        >
          Es wurde gelöscht oder gehört zu einem anderen Unternehmen. Das Unternehmen wechseln Sie oben links.
        </EmptyState>
      </Card>
    );
  }
  return <ProjectView key={projectId} summary={summary} onDelete={() => setLeaving(true)} />;
}

/** Ein Projekt ist ein Weg in vier Schritten. Ohne Angabe in der Adresse öffnet es dort, wo es weitergeht. */
function ProjectView({ summary, onDelete }: { summary: ProjectSummary; onDelete: () => void }) {
  const { project } = summary;
  const params = useSearchParams();
  const top = useRef<HTMLDivElement>(null);
  const actual = flowOf(summary);
  // Bleibt nach dem Hochladen stehen: Weiter geht es erst, wenn man selbst auf den Knopf tippt.
  const [arrival] = useState<Step>(actual.step);
  const requested = params.get("schritt") as Step | null;
  const step = requested && STEPS.includes(requested) ? requested : params.get("hinweis") ? "hinweise" : arrival;
  const analysis = useAnalysis(project.id, step === "pruefung");
  const flow: Flow = analysis.running ? { ...actual, step: "pruefung", done: { ...actual.done, pruefung: false, hinweise: false } } : actual;

  // Start und Ende der Prüfung tauschen den Inhalt aus. Ohne das hier stünde die neue Überschrift oft über dem oberen Rand.
  const { running } = analysis;
  const shownRunning = useRef(running);
  useEffect(() => {
    if (shownRunning.current === running) return;
    shownRunning.current = running;
    if (step === "pruefung") top.current?.scrollIntoView({ block: "start" });
  }, [running, step]);

  const goTo = (next: Step) => {
    replaceUrl(projectPath(project.id, { step: next }));
    top.current?.scrollIntoView({ block: "start" });
  };
  const openFinding = (id: Id | null) => replaceUrl(projectPath(project.id, { step: "hinweise", ...(id ? { finding: id } : {}) }));

  return (
    <div ref={top} className="scroll-mt-6">
      {/* Auf dem Handy nur der Pfeil neben dem Namen: Der Platz gehört dem aktuellen Schritt. */}
      <header className="max-sm:flex max-sm:items-start max-sm:gap-0.5">
        <Link href="/projekte" className="inline-flex min-h-11 items-center gap-0.5 rounded-control text-sm font-semibold text-teal-700 hover:underline max-sm:-mt-1.5 max-sm:-ml-3 max-sm:w-10 max-sm:justify-center sm:-mt-2 sm:-ml-1.5 sm:pr-2">
          <ChevronLeft className="size-6 sm:size-5" aria-hidden="true" />
          <span className="max-sm:sr-only">Alle Projekte</span>
        </Link>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold break-words sm:text-3xl">{project.name}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-ink-2 max-sm:text-sm sm:mt-0.5">
            {project.customerName}
            {project.status !== "active" && <ProjectStatusBadge status={project.status} />}
          </p>
        </div>
      </header>

      <Stepper flow={flow} value={step} onChange={goTo} className="my-3 sm:my-7 lg:max-w-3xl" />

      {step === "projekt" && <ProjectStep summary={summary} onStep={goTo} onDelete={onDelete} />}
      {step === "dokumente" && <DocumentsStep summary={summary} flow={flow} onStep={goTo} />}
      {step === "pruefung" && (
        <CheckStep
          summary={summary}
          flow={flow}
          analysis={analysis}
          onStep={goTo}
          onOpenFinding={(id) => {
            openFinding(id);
            top.current?.scrollIntoView({ block: "start" });
          }}
        />
      )}
      {step === "hinweise" && <FindingsStep summary={summary} flow={flow} openId={params.get("hinweis")} onOpen={openFinding} onStep={goTo} />}

      <ProjectTasks projectId={project.id} />
    </div>
  );
}
