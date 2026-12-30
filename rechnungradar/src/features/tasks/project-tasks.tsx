"use client";

import { ListChecks, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState, ListSkeleton } from "@/components/ui/feedback";
import { LoadError } from "@/components/ui/load-error";
import { useTasks } from "@/data/queries";
import { byCompletion, byDue } from "@/domain/due";
import type { Id } from "@/domain/types";
import { TaskDialog } from "./task-dialog";
import { TaskRows } from "./task-rows";

/** Aufgaben eines Projekts: Offenes zuerst nach Fälligkeit, Erledigtes darunter. */
export function ProjectTasks({ projectId }: { projectId: Id }) {
  const tasks = useTasks();
  const [creating, setCreating] = useState(false);
  const own = (tasks.data ?? []).filter((task) => task.projectId === projectId);
  const open = own.filter((task) => task.status !== "done").sort(byDue);
  const done = own.filter((task) => task.status === "done").sort(byCompletion);

  return (
    <div className="space-y-5">
      {tasks.isError ? (
        <LoadError error={tasks.error} onRetry={() => void tasks.refetch()} />
      ) : !tasks.data ? (
        <ListSkeleton rows={3} />
      ) : (
        <Card className="overflow-hidden">
          <SectionHeader
            title="Offene Aufgaben"
            className="px-5 pt-4 pb-2"
            action={
              open.length > 0 && (
                <Button size="sm" variant="secondary" icon={<Plus className="size-4.5" aria-hidden="true" />} onClick={() => setCreating(true)}>
                  Neue Aufgabe
                </Button>
              )
            }
          />
          {open.length > 0 ? (
            <TaskRows tasks={open} showProject={false} />
          ) : (
            <EmptyState
              className="pt-4"
              icon={<ListChecks className="size-10" strokeWidth={1.5} aria-hidden="true" />}
              title={done.length > 0 ? "Alles erledigt" : "Noch keine Aufgabe"}
              action={<Button onClick={() => setCreating(true)}>Aufgabe anlegen</Button>}
            >
              Halten Sie fest, was für dieses Projekt zu klären ist, zum Beispiel eine Rückfrage beim Kunden.
            </EmptyState>
          )}
        </Card>
      )}
      {done.length > 0 && (
        <Card className="overflow-hidden">
          <SectionHeader title="Erledigt" className="px-5 pt-4 pb-2" />
          <TaskRows tasks={done} showProject={false} />
        </Card>
      )}
      {creating && <TaskDialog preset={{ projectId, chooseProject: false }} onClose={() => setCreating(false)} />}
    </div>
  );
}
