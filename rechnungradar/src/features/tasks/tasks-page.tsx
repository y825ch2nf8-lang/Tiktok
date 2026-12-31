"use client";

import { CircleCheck, ListChecks, Plus } from "lucide-react";
import { useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, PageHeader, SectionHeader } from "@/components/ui/card";
import { EmptyState, ListSkeleton } from "@/components/ui/feedback";
import { Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { Segmented } from "@/components/ui/tabs";
import { useProjects, useTasks } from "@/data/queries";
import { useWorkspace } from "@/data/workspace";
import { byCompletion, dueGroupLabel, groupByDue } from "@/domain/due";
import type { Task } from "@/domain/types";
import { toIsoDate } from "@/lib/format";
import { useUrlFilter } from "@/lib/use-url-filter";
import { TaskDialog } from "./task-dialog";
import { TaskRows } from "./task-rows";

type View = "offen" | "meine" | "erledigt";

export function TasksPage() {
  const [params, setFilter] = useUrlFilter("/aufgaben");
  const { user } = useWorkspace();
  const tasks = useTasks();
  const projects = useProjects();
  const [creating, setCreating] = useState(false);

  const requested = params.get("ansicht");
  const view: View = requested === "meine" || requested === "erledigt" ? requested : "offen";
  const projectId = projects.data?.find((project) => project.id === params.get("projekt"))?.id ?? "";
  const show = (next: View) => setFilter({ ansicht: next === "offen" ? "" : next });

  const all = (tasks.data ?? []).filter((task) => !projectId || task.projectId === projectId);
  const lists: Record<View, Task[]> = {
    offen: all.filter((task) => task.status !== "done"),
    meine: all.filter((task) => task.status !== "done" && task.assigneeId === user.id),
    erledigt: all.filter((task) => task.status === "done").sort(byCompletion),
  };
  const visible = lists[view];
  const withTasks = new Set((tasks.data ?? []).map((task) => task.projectId));
  const selectable = (projects.data ?? []).filter((project) => withTasks.has(project.id)).sort((a, b) => a.name.localeCompare(b.name, "de"));

  return (
    <>
      <PageHeader
        title="Aufgaben"
        description="Was noch zu klären ist, zum Beispiel eine Rückfrage beim Kunden."
        actions={
          (projects.data?.length ?? 0) > 0 && (
            <Button icon={<Plus className="size-5" aria-hidden="true" />} onClick={() => setCreating(true)}>
              Neue Aufgabe
            </Button>
          )
        }
      />
      {tasks.isError || projects.isError ? (
        <LoadError
          error={tasks.error ?? projects.error}
          onRetry={() => {
            void tasks.refetch();
            void projects.refetch();
          }}
        />
      ) : !tasks.data || !projects.data ? (
        <ListSkeleton />
      ) : projects.data.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ListChecks className="size-10" strokeWidth={1.5} aria-hidden="true" />}
            title="Noch keine Aufgaben"
            action={<LinkButton href="/projekte">Zu den Projekten</LinkButton>}
          >
            Aufgaben gehören immer zu einem Projekt. Legen Sie zuerst ein Projekt an.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <Segmented
              label="Aufgaben filtern"
              items={[
                { key: "offen", label: "Offen", badge: lists.offen.length },
                { key: "meine", label: "Meine", badge: lists.meine.length },
                { key: "erledigt", label: "Erledigt", badge: lists.erledigt.length },
              ]}
              value={view}
              onChange={show}
            />
            {selectable.length > 1 && (
              <Select aria-label="Nach Projekt filtern" className="sm:w-72" value={projectId} onChange={(event) => setFilter({ projekt: event.target.value })}>
                <option value="">Alle Projekte</option>
                {selectable.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </Select>
            )}
          </div>

          {visible.length === 0 ? (
            <Card>
              <EmptyState
                icon={<CircleCheck className="size-10" strokeWidth={1.5} aria-hidden="true" />}
                title={{ offen: "Keine offenen Aufgaben", meine: "Ihnen ist gerade nichts zugeteilt", erledigt: "Noch nichts erledigt" }[view]}
                action={
                  view === "offen" ? (
                    <Button onClick={() => setCreating(true)}>Aufgabe anlegen</Button>
                  ) : (
                    <Button variant="secondary" onClick={() => show("offen")}>
                      Offene Aufgaben zeigen
                    </Button>
                  )
                }
              />
            </Card>
          ) : view === "erledigt" ? (
            <Card className="overflow-hidden pt-1.5">
              <TaskRows tasks={visible} showProject />
            </Card>
          ) : (
            <div className="space-y-5">
              {groupByDue(visible, toIsoDate(new Date())).map(({ group, tasks: own }) => (
                <Card key={group} className="overflow-hidden">
                  <SectionHeader title={dueGroupLabel[group]} className={group === "overdue" ? "px-5 pt-4 pb-2 text-red-700" : "px-5 pt-4 pb-2"} />
                  <TaskRows tasks={own} showProject />
                </Card>
              ))}
            </div>
          )}
        </>
      )}
      {creating && <TaskDialog preset={projectId ? { projectId } : {}} onClose={() => setCreating(false)} />}
    </>
  );
}
