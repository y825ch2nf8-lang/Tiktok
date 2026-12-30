"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/feedback";
import { LoadError } from "@/components/ui/load-error";
import { Segmented } from "@/components/ui/tabs";
import { useMembers, useProjects, useTasks } from "@/data/queries";
import { byCompletion, byDue } from "@/domain/due";
import { taskPriorityLabel, taskStatusLabel } from "@/domain/labels";
import { TASK_STATUSES, type Task, type TaskStatus } from "@/domain/types";
import { cn } from "@/lib/cn";
import { TaskDialog } from "../tasks/task-dialog";
import { DueText, useTaskStatus } from "../tasks/task-row";

const NEXT: Record<TaskStatus, { status: TaskStatus; label: string }> = {
  open: { status: "in_progress", label: "Beginnen" },
  in_progress: { status: "done", label: "Erledigen" },
  done: { status: "open", label: "Wieder öffnen" },
};
/** Erledigtes sammelt sich an, die Tafel zeigt nur die jüngsten. */
const MAX_DONE = 15;

/** Aufgabentafel: am Rechner drei Spalten zum Ziehen, auf dem Handy eine Spalte zum Umschalten. */
export function BoardTab() {
  const tasks = useTasks();
  const projects = useProjects();
  const members = useMembers();
  const { change, pendingId } = useTaskStatus();
  const [shown, setShown] = useState<TaskStatus>("open");
  const [target, setTarget] = useState<TaskStatus | null>(null);
  const [dialog, setDialog] = useState<{ task: Task | null } | null>(null);

  if (tasks.isError) return <LoadError error={tasks.error} onRetry={() => void tasks.refetch()} />;
  if (!tasks.data) return <ListSkeleton />;

  const columns = TASK_STATUSES.map((status) => {
    const own = tasks.data.filter((task) => task.status === status).sort(status === "done" ? byCompletion : byDue);
    return { status, total: own.length, tasks: status === "done" ? own.slice(0, MAX_DONE) : own };
  });

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented
          label="Spalte wählen"
          className="lg:hidden"
          items={columns.map(({ status, total }) => ({ key: status, label: taskStatusLabel[status], badge: total }))}
          value={shown}
          onChange={setShown}
        />
        <p className="text-ink-2 max-lg:hidden">Karten lassen sich zwischen den Spalten ziehen.</p>
        <Button icon={<Plus className="size-5" aria-hidden="true" />} onClick={() => setDialog({ task: null })} disabled={!projects.data?.length}>
          Neue Aufgabe
        </Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {columns.map(({ status, total, tasks: own }) => (
          <section
            key={status}
            aria-label={taskStatusLabel[status]}
            onDragOver={(event) => {
              event.preventDefault();
              setTarget(status);
            }}
            onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setTarget(null)}
            onDrop={(event) => {
              event.preventDefault();
              setTarget(null);
              const task = tasks.data.find((entry) => entry.id === event.dataTransfer.getData("text/plain"));
              if (task && task.status !== status) void change(task, status);
            }}
            className={cn("rounded-card transition-colors lg:bg-line/40 lg:p-3 lg:outline-2 lg:outline-transparent", status !== shown && "max-lg:hidden", target === status && "lg:outline-teal-500")}
          >
            <h2 className="mb-2.5 flex items-baseline gap-2 px-1 font-bold max-lg:hidden">
              {taskStatusLabel[status]} <span className="tabular font-semibold text-ink-3">{total}</span>
            </h2>
            <ul className="space-y-2.5">
              {own.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  projectName={projects.data?.find((project) => project.id === task.projectId)?.name ?? ""}
                  assignee={members.data?.find((member) => member.userId === task.assigneeId)?.name ?? null}
                  busy={pendingId === task.id}
                  onOpen={() => setDialog({ task })}
                  onMove={() => void change(task, NEXT[status].status)}
                />
              ))}
            </ul>
            {own.length === 0 && <p className="px-1 py-6 text-center text-ink-2">Hier liegt gerade nichts.</p>}
            {total > own.length && <p className="px-1 pt-3 text-sm text-ink-2">Gezeigt werden die letzten {MAX_DONE}. Alle stehen unter Aufgaben.</p>}
          </section>
        ))}
      </div>
      {dialog && <TaskDialog task={dialog.task} onClose={() => setDialog(null)} />}
    </>
  );
}

function TaskCard({ task, projectName, assignee, busy, onOpen, onMove }: { task: Task; projectName: string; assignee: string | null; busy: boolean; onOpen: () => void; onMove: () => void }) {
  const done = task.status === "done";
  return (
    <li draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", task.id)} data-testid="karte" className="lg:cursor-grab lg:active:cursor-grabbing">
      <Card className="p-4">
        <button type="button" onClick={onOpen} className={cn("block w-full text-left font-semibold break-words underline-offset-3 hover:underline", done && "text-ink-2")}>
          {task.title}
        </button>
        <p className="mt-0.5 text-sm break-words text-ink-2">{projectName}</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
            {task.dueDate && <DueText dueDate={task.dueDate} done={done} />}
            {!done && task.priority === "high" && <Badge tone="amber">{`Priorität ${taskPriorityLabel.high.toLowerCase()}`}</Badge>}
          </span>
          {assignee && (
            <span title={assignee}>
              <Avatar name={assignee} className="size-8" />
              <span className="sr-only">Zuständig: {assignee}</span>
            </span>
          )}
        </div>
        <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={onMove} busy={busy}>
          {NEXT[task.status].label}
        </Button>
      </Card>
    </li>
  );
}
