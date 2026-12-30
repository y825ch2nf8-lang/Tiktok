import { addDays, daysBetween, fromIsoDate, toIsoDate } from "@/lib/format";
import type { IsoDate, Task } from "./types";

export const DUE_GROUPS = ["overdue", "today", "week", "later", "none"] as const;
export type DueGroup = (typeof DUE_GROUPS)[number];

export const dueGroupLabel: Record<DueGroup, string> = {
  overdue: "Überfällig",
  today: "Heute",
  week: "Diese Woche",
  later: "Später",
  none: "Ohne Termin",
};

/** „Diese Woche“ endet am Sonntag. Am Sonntag selbst zählt die kommende Woche, sonst wäre die Gruppe leer. */
export function endOfWeek(today: IsoDate): IsoDate {
  const date = fromIsoDate(today);
  const weekday = date.getDay();
  return toIsoDate(addDays(date, weekday === 0 ? 7 : 7 - weekday));
}

export function dueGroup(dueDate: IsoDate | null, today: IsoDate): DueGroup {
  if (!dueDate) return "none";
  const days = daysBetween(today, dueDate);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  return dueDate <= endOfWeek(today) ? "week" : "later";
}

const PRIORITY = { high: 0, medium: 1, low: 2 };

/** Zuerst, was früher fällig ist, dann nach Priorität. Ohne Termin ans Ende. */
export function byDue(a: Task, b: Task): number {
  return (
    (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || PRIORITY[a.priority] - PRIORITY[b.priority] || a.createdAt.localeCompare(b.createdAt)
  );
}

/** Zuletzt Erledigtes zuerst. */
export const byCompletion = (a: Task, b: Task): number => (b.completedAt ?? "").localeCompare(a.completedAt ?? "");

export function groupByDue(tasks: Task[], today: IsoDate): Array<{ group: DueGroup; tasks: Task[] }> {
  const sorted = [...tasks].sort(byDue);
  return DUE_GROUPS.map((group) => ({ group, tasks: sorted.filter((task) => dueGroup(task.dueDate, today) === group) })).filter((entry) => entry.tasks.length > 0);
}
