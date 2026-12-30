"use client";

import { CalendarDays, Plus } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState, ListSkeleton } from "@/components/ui/feedback";
import { LoadError } from "@/components/ui/load-error";
import { Segmented } from "@/components/ui/tabs";
import { useEvents, useProjects, useTasks } from "@/data/queries";
import { agendaEntries, AGENDA_KINDS, buildAgenda, type AgendaEntry, type AgendaKind } from "@/domain/agenda";
import { dueGroupLabel } from "@/domain/due";
import type { ProjectEvent, Task } from "@/domain/types";
import { cn } from "@/lib/cn";
import { formatMonthShort, formatWeekdayDate, fromIsoDate, toIsoDate } from "@/lib/format";
import { TaskDialog } from "../tasks/task-dialog";
import { EventDialog } from "./event-dialog";

const kindLabel: Record<AgendaKind, { one: string; many: string }> = {
  appointment: { one: "Termin", many: "Termine" },
  deadline: { one: "Frist", many: "Fristen" },
  task: { one: "Aufgabe", many: "Aufgaben" },
};

/** Termine, Fristen und fällige Aufgaben in einer Liste. */
export function AgendaTab() {
  const events = useEvents();
  const tasks = useTasks();
  const projects = useProjects();
  const [filter, setFilter] = useState<AgendaKind | "alle">("alle");
  const [dialog, setDialog] = useState<{ event: ProjectEvent | null } | { task: Task } | null>(null);

  if (events.isError || tasks.isError) {
    return (
      <LoadError
        error={events.error ?? tasks.error}
        onRetry={() => {
          void events.refetch();
          void tasks.refetch();
        }}
      />
    );
  }
  if (!events.data || !tasks.data) return <ListSkeleton />;

  const today = toIsoDate(new Date());
  const all = agendaEntries(events.data, tasks.data);
  const agenda = buildAgenda(
    all.filter((entry) => filter === "alle" || entry.kind === filter),
    today,
  );
  const nothing = agenda.overdue.length + agenda.upcoming.length === 0;
  const list = (entries: AgendaEntry[], tone?: "red") => (
    <ul className="divide-y divide-line pb-1.5">
      {entries.map((entry) => (
        <AgendaRow
          key={`${entry.kind}-${entry.id}`}
          entry={entry}
          today={entry.date === today}
          tone={tone}
          projectName={projects.data?.find((project) => project.id === entry.projectId)?.name ?? null}
          onOpen={() => setDialog(entry.kind === "task" ? { task: entry.task } : { event: entry.event })}
        />
      ))}
    </ul>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          label="Art filtern"
          items={[{ key: "alle" as const, label: "Alle" }, ...AGENDA_KINDS.map((kind) => ({ key: kind, label: kindLabel[kind].many }))]}
          value={filter}
          onChange={setFilter}
        />
        <Button icon={<Plus className="size-5" aria-hidden="true" />} onClick={() => setDialog({ event: null })}>
          Neuer Termin
        </Button>
      </div>

      {agenda.overdue.length > 0 && (
        <Card className="overflow-hidden">
          <SectionHeader title={dueGroupLabel.overdue} className="px-5 pt-4 pb-2 text-red-700" />
          {list(agenda.overdue, "red")}
        </Card>
      )}
      {agenda.upcoming.map(({ group, entries }) => (
        <Card key={group} className="overflow-hidden">
          <SectionHeader title={dueGroupLabel[group]} className="px-5 pt-4 pb-2" />
          {list(entries)}
        </Card>
      ))}
      {nothing && (
        <Card>
          <EmptyState
            icon={<CalendarDays className="size-10" strokeWidth={1.5} aria-hidden="true" />}
            title="Nichts geplant"
            action={<Button onClick={() => setDialog({ event: null })}>Termin anlegen</Button>}
          >
            Halten Sie Abnahmen, Besprechungen und Abgabefristen fest. Fällige Aufgaben erscheinen hier von selbst.
          </EmptyState>
        </Card>
      )}
      {agenda.past.length > 0 && (
        <Card className="overflow-hidden px-5 py-2">
          <Disclosure title={`Vergangene Termine und Fristen (${agenda.past.length})`}>
            <div className="-mx-5 border-t border-line text-ink">{list(agenda.past.slice(0, 50))}</div>
          </Disclosure>
        </Card>
      )}

      {dialog && "event" in dialog && <EventDialog event={dialog.event} onClose={() => setDialog(null)} />}
      {dialog && "task" in dialog && <TaskDialog task={dialog.task} onClose={() => setDialog(null)} />}
    </div>
  );
}

function AgendaRow({ entry, today, tone, projectName, onOpen }: { entry: AgendaEntry; today: boolean; tone?: "red"; projectName: string | null; onOpen: () => void }) {
  const date = fromIsoDate(entry.date);
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex min-h-16 w-full items-center gap-4 px-5 py-2.5 text-left transition-colors hover:bg-sunken">
        <span className={cn("w-11 shrink-0 text-center leading-none", tone === "red" ? "text-red-700" : today ? "text-teal-700" : "text-ink")} aria-hidden="true">
          <span className="tabular block text-xl font-bold">{date.getDate()}</span>
          <span className="block pt-0.5 text-sm">{formatMonthShort(date)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{entry.title}</span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-ink-2">
            <span>
              {formatWeekdayDate(entry.date)}
              {entry.time && `, ${entry.time} Uhr`}
            </span>
            {projectName && <span className="min-w-0 break-words">{projectName}</span>}
          </span>
        </span>
        <Badge tone={entry.kind === "deadline" ? "amber" : entry.kind === "appointment" ? "teal" : "neutral"}>{kindLabel[entry.kind].one}</Badge>
      </button>
    </li>
  );
}
