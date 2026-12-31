"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { LoadError } from "@/components/ui/load-error";
import { useTasks } from "@/data/queries";
import { byCompletion, byDue } from "@/domain/due";
import type { Id } from "@/domain/types";
import { TaskDialog } from "./task-dialog";
import { TaskRows } from "./task-rows";

/** Aufgaben eines Projekts, unter jedem Schritt. Ohne Aufgaben bleibt es bei einer Zeile. */
export function ProjectTasks({ projectId }: { projectId: Id }) {
  const tasks = useTasks();
  const [creating, setCreating] = useState(false);
  const own = (tasks.data ?? []).filter((task) => task.projectId === projectId);
  const open = own.filter((task) => task.status !== "done").sort(byDue);
  const done = own.filter((task) => task.status === "done").sort(byCompletion);

  if (tasks.isError) return <LoadError error={tasks.error} onRetry={() => void tasks.refetch()} />;
  return (
    <Card className="mt-6 overflow-hidden sm:mt-8">
      <SectionHeader
        title="Aufgaben zu diesem Projekt"
        description={own.length === 0 ? "Noch etwas zu klären? Halten Sie es hier fest, zum Beispiel eine Rückfrage beim Kunden." : undefined}
        className="px-5 py-4 max-sm:gap-y-3"
        action={
          <Button size="sm" variant="secondary" icon={<Plus className="size-4.5" aria-hidden="true" />} onClick={() => setCreating(true)}>
            Neue Aufgabe
          </Button>
        }
      />
      {open.length > 0 && (
        <div className="border-t border-line pt-1.5">
          <TaskRows tasks={open} showProject={false} />
        </div>
      )}
      {done.length > 0 && (
        <Disclosure title={`Erledigt (${done.length})`} className="border-t border-line px-5 py-1" wide>
          <div className="-mx-5">
            <TaskRows tasks={done} showProject={false} />
          </div>
        </Disclosure>
      )}
      {creating && <TaskDialog preset={{ projectId, chooseProject: false }} onClose={() => setCreating(false)} />}
    </Card>
  );
}
