"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState, ListSkeleton } from "@/components/ui/feedback";
import { LinkButton } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { useToast } from "@/components/ui/toast";
import { useAction, useEvents, useTasks } from "@/data/queries";
import type { ProjectInput } from "@/data/repository";
import { agendaEntries } from "@/domain/agenda";
import { projectStatusLabel } from "@/domain/labels";
import { byUrgency } from "@/domain/stats";
import { PROJECT_STATUSES, type Project, type ProjectStatus } from "@/domain/types";
import { cn } from "@/lib/cn";
import { formatDue, toIsoDate } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import { reviewState } from "../projects/project-row";
import { useProjectSummaries } from "../projects/use-summaries";

const ORDER: Record<ProjectStatus, number> = { active: 0, paused: 1, completed: 2, archived: 3 };

/** Alle Projekte mit Stand, nächstem Termin und offenen Aufgaben. Der Status lässt sich direkt ändern. */
export function StatusTab() {
  const { summaries, error, retry } = useProjectSummaries();
  const tasks = useTasks();
  const events = useEvents();
  const toast = useToast();
  const update = useAction((repository, { project, status }: { project: Project; status: ProjectStatus }) => {
    const { name, customerName, description, startDate, hourlyRate } = project;
    return repository.updateProject(project.id, { name, customerName, description, startDate, hourlyRate, status } satisfies ProjectInput);
  }, ["projects"]);

  if (error) return <LoadError error={error} onRetry={retry} />;
  if (!summaries) return <ListSkeleton />;
  if (summaries.length === 0) {
    return (
      <Card>
        <EmptyState title="Noch kein Projekt" action={<LinkButton href="/projekte">Zu den Projekten</LinkButton>}>
          Sobald Projekte angelegt sind, sehen Sie hier Stand, Termine und offene Aufgaben auf einen Blick.
        </EmptyState>
      </Card>
    );
  }

  const today = toIsoDate(new Date());
  const upcoming = agendaEntries(events.data ?? [], tasks.data ?? []).filter((entry) => entry.date >= today);
  const rows = [...summaries].sort((a, b) => ORDER[a.project.status] - ORDER[b.project.status] || byUrgency(a, b));
  const change = async (project: Project, status: ProjectStatus) => {
    try {
      await update.mutateAsync({ project, status });
      toast.success(`${project.name}: ${projectStatusLabel[status]}`, { label: "Rückgängig", onClick: () => update.mutate({ project, status: project.status }) });
    } catch {
      // Die Meldung zeigt useAction.
    }
  };

  return (
    <Card className="overflow-hidden">
      <div className="hidden gap-4 border-b border-line px-5 py-3 text-sm font-semibold text-ink-2 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.6fr)_7rem_11rem]" aria-hidden="true">
        <span>Projekt</span>
        <span>Prüfung</span>
        <span>Als Nächstes</span>
        <span>Aufgaben</span>
        <span>Status</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((summary) => {
          const { project } = summary;
          const next = upcoming.find((entry) => entry.projectId === project.id);
          const open = tasks.data?.filter((task) => task.projectId === project.id && task.status !== "done").length ?? 0;
          return (
            <li key={project.id} className="grid gap-x-4 gap-y-2 px-5 py-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.6fr)_7rem_11rem] lg:items-center lg:py-3">
              <div className="min-w-0">
                <Link href={projectPath(project.id)} className="font-semibold break-words underline-offset-3 hover:underline">
                  {project.name}
                </Link>
                <p className="truncate text-sm text-ink-2">{project.customerName}</p>
              </div>
              <dl className="space-y-0.5 pb-1 text-sm lg:contents lg:text-base">
                <Cell label="Prüfung">{reviewState(summary)}</Cell>
                <Cell label="Als Nächstes">{next ? `${next.title}, ${formatDue(next.date, today)}` : null}</Cell>
                <Cell label="Aufgaben">{open > 0 ? `${open} offen` : null}</Cell>
              </dl>
              <Select
                aria-label={`Status von ${project.name}`}
                value={project.status}
                disabled={update.isPending && update.variables.project.id === project.id}
                onChange={(event) => void change(project, event.target.value as ProjectStatus)}
              >
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {projectStatusLabel[status]}
                  </option>
                ))}
              </Select>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Auf dem Handy mit Beschriftung und nur, wenn es etwas zu sagen gibt. Am Rechner steht sie im Tabellenkopf. */
function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={cn("min-w-0 gap-3", children === null ? "max-lg:hidden" : "flex lg:block")}>
      <dt className="w-26 shrink-0 text-ink-3 lg:sr-only">{label}</dt>
      <dd className={cn("min-w-0 break-words", children === null && "text-ink-3")}>{children ?? "Nichts offen"}</dd>
    </div>
  );
}
