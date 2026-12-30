import type { EventKind, Id, IsoDate, ProjectEvent, Task } from "./types";
import { dueGroup, type DueGroup } from "./due";

/** Termin, Frist oder fällige Aufgabe in einer gemeinsamen Liste. */
export type AgendaEntry = {
  id: Id;
  date: IsoDate;
  time: string | null;
  title: string;
  projectId: Id | null;
} & ({ kind: EventKind; event: ProjectEvent } | { kind: "task"; task: Task });

export const AGENDA_KINDS = ["appointment", "deadline", "task"] as const;
export type AgendaKind = (typeof AGENDA_KINDS)[number];

/** Nach Tag, innerhalb eines Tages zuerst Ganztägiges, dann nach Uhrzeit. */
const byDate = (a: AgendaEntry, b: AgendaEntry) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title, "de");

export function agendaEntries(events: ProjectEvent[], tasks: Task[]): AgendaEntry[] {
  return [
    ...events.map((event): AgendaEntry => ({ id: event.id, date: event.date, time: event.time, title: event.title, projectId: event.projectId, kind: event.kind, event })),
    ...tasks.flatMap((task): AgendaEntry[] =>
      task.dueDate && task.status !== "done" ? [{ id: task.id, date: task.dueDate, time: null, title: task.title, projectId: task.projectId, kind: "task", task }] : [],
    ),
  ].sort(byDate);
}

export interface Agenda {
  /** Offene Aufgaben, deren Tag vorbei ist. */
  overdue: AgendaEntry[];
  upcoming: Array<{ group: Exclude<DueGroup, "overdue" | "none">; entries: AgendaEntry[] }>;
  /** Vergangene Termine und Fristen, die neuesten zuerst. Ob eine Frist gehalten wurde, weiß die App nicht. */
  past: AgendaEntry[];
}

export function buildAgenda(entries: AgendaEntry[], today: IsoDate): Agenda {
  const isPast = (entry: AgendaEntry) => entry.date < today;
  return {
    overdue: entries.filter((entry) => isPast(entry) && entry.kind === "task"),
    upcoming: (["today", "week", "later"] as const)
      .map((group) => ({ group, entries: entries.filter((entry) => dueGroup(entry.date, today) === group) }))
      .filter((part) => part.entries.length > 0),
    past: entries.filter((entry) => isPast(entry) && entry.kind !== "task").reverse(),
  };
}
