"use client";

import { Check } from "lucide-react";
import { Avatar } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { useAction } from "@/data/queries";
import type { TaskInput } from "@/data/repository";
import { dueGroup } from "@/domain/due";
import { taskPriorityLabel, taskStatusLabel } from "@/domain/labels";
import type { Task, TaskStatus } from "@/domain/types";
import { cn } from "@/lib/cn";
import { formatDate, formatDue, toIsoDate } from "@/lib/format";

export const inputOfTask = ({ projectId, findingId, title, description, status, priority, dueDate, assigneeId }: Task): TaskInput => ({
  projectId, findingId, title, description, status, priority, dueDate, assigneeId,
});

/** Ändert den Status und bietet an, das zurückzunehmen. */
export function useTaskStatus() {
  const toast = useToast();
  const update = useAction((repository, { task, status }: { task: Task; status: TaskStatus }) => repository.updateTask(task.id, { ...inputOfTask(task), status }), ["tasks"]);
  const change = async (task: Task, status: TaskStatus) => {
    try {
      await update.mutateAsync({ task, status });
    } catch {
      return; // Die Meldung zeigt useAction.
    }
    if (status === "done") toast.success("Erledigt", { label: "Rückgängig", onClick: () => update.mutate({ task, status: task.status }) });
  };
  return { change, pendingId: update.isPending ? update.variables.task.id : null };
}

export function DueText({ dueDate, done, className }: { dueDate: string; done: boolean; className?: string }) {
  const today = toIsoDate(new Date());
  const group = dueGroup(dueDate, today);
  return (
    <span className={cn(!done && group === "overdue" && "font-semibold text-red-700", !done && group === "today" && "font-semibold text-amber-700", className)} title={formatDate(dueDate)}>
      {done ? formatDate(dueDate) : formatDue(dueDate, today)}
    </span>
  );
}

/** Kreis zum Abhaken, daneben die Aufgabe. Ein Tippen auf den Text öffnet das Formular. */
export function TaskRow({
  task,
  projectName,
  assigneeName,
  busy,
  onToggle,
  onOpen,
}: {
  task: Task;
  projectName: string | null;
  assigneeName: string | null;
  busy: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const done = task.status === "done";
  return (
    <li className="flex items-start gap-1 px-2.5 py-1.5 transition-colors hover:bg-sunken sm:px-3.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`${task.title} erledigt`}
        disabled={busy}
        onClick={onToggle}
        className="group flex size-11 shrink-0 items-center justify-center rounded-full"
      >
        <span
          className={cn(
            "flex size-6 items-center justify-center rounded-full border-2 transition-colors",
            done ? "border-teal-600 bg-teal-600 text-white" : "border-line-strong text-transparent group-hover:border-teal-500 group-hover:text-teal-500",
          )}
        >
          <Check className="size-4" strokeWidth={3} aria-hidden="true" />
        </span>
      </button>
      <button type="button" onClick={onOpen} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2 text-left">
        <span className="min-w-0 flex-1">
          <span className={cn("block font-semibold break-words", done && "font-normal text-ink-2 line-through")}>{task.title}</span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
            {projectName && <span className="min-w-0 break-words max-sm:w-full">{projectName}</span>}
            {task.dueDate && <DueText dueDate={task.dueDate} done={done} />}
            {!done && task.priority === "high" && <Badge tone="amber">{`Priorität ${taskPriorityLabel.high.toLowerCase()}`}</Badge>}
            {!done && task.priority === "low" && <Badge>{`Priorität ${taskPriorityLabel.low.toLowerCase()}`}</Badge>}
            {task.status === "in_progress" && <Badge tone="teal">{taskStatusLabel.in_progress}</Badge>}
          </span>
        </span>
        {assigneeName && <Avatar name={assigneeName} className="size-8" />}
      </button>
    </li>
  );
}
