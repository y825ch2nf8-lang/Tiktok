"use client";

import { useState } from "react";
import { useMembers, useProjects } from "@/data/queries";
import type { Task } from "@/domain/types";
import { TaskDialog } from "./task-dialog";
import { TaskRow, useTaskStatus } from "./task-row";

/** Aufgabenzeilen mit Abhaken und Bearbeiten. Überall gleich, ob im Projekt, in der Aufgabenliste oder im Team. */
export function TaskRows({ tasks, showProject, showAssignee = true }: { tasks: Task[]; showProject: boolean; showAssignee?: boolean }) {
  const members = useMembers();
  const projects = useProjects();
  const { change, pendingId } = useTaskStatus();
  const [editing, setEditing] = useState<Task | null>(null);
  return (
    <>
      <ul className="divide-y divide-line pb-1.5">
        {tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            projectName={showProject ? (projects.data?.find((project) => project.id === task.projectId)?.name ?? null) : null}
            assigneeName={showAssignee ? (members.data?.find((member) => member.userId === task.assigneeId)?.name ?? null) : null}
            busy={pendingId === task.id}
            onToggle={() => void change(task, task.status === "done" ? "open" : "done")}
            onOpen={() => setEditing(task)}
          />
        ))}
      </ul>
      {editing && <TaskDialog task={editing} preset={{ chooseProject: showProject }} onClose={() => setEditing(null)} />}
    </>
  );
}
