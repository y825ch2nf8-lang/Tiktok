"use client";

import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useAction, useMembers, useProjects } from "@/data/queries";
import { errorMessage, type TaskInput } from "@/data/repository";
import { taskPriorityLabel, taskStatusLabel } from "@/domain/labels";
import { TASK_PRIORITIES, TASK_STATUSES, type Id, type Task, type TaskPriority, type TaskStatus } from "@/domain/types";

/** Vorgaben beim Anlegen, zum Beispiel aus einem Hinweis heraus. */
export interface TaskPreset {
  projectId?: Id;
  findingId?: Id;
  title?: string;
  description?: string;
  /** false, wenn das Projekt durch die Seite schon feststeht. */
  chooseProject?: boolean;
}

export function TaskDialog({ task = null, preset = {}, onClose }: { task?: Task | null; preset?: TaskPreset; onClose: () => void }) {
  const toast = useToast();
  const projects = useProjects();
  const members = useMembers();
  const [values, setValues] = useState(() => ({
    title: task?.title ?? preset.title ?? "",
    description: task?.description ?? preset.description ?? "",
    projectId: task?.projectId ?? preset.projectId ?? "",
    priority: task?.priority ?? ("medium" as TaskPriority),
    status: task?.status ?? ("open" as TaskStatus),
    dueDate: task?.dueDate ?? "",
    assigneeId: task?.assigneeId ?? "",
  }));
  const [errors, setErrors] = useState<{ title?: string; projectId?: string }>({});
  const set = <Key extends keyof typeof values>(key: Key, value: (typeof values)[Key]) => setValues((current) => ({ ...current, [key]: value }));

  const save = useAction(
    async (repository, input: TaskInput, companyId) => {
      if (task) await repository.updateTask(task.id, input);
      else await repository.createTask(companyId, input);
    },
    ["tasks"],
    { silent: true },
  );
  const remove = useAction((repository, id: Id) => repository.deleteTask(id), ["tasks"], { silent: true });
  const restore = useAction((repository, input: TaskInput, companyId) => repository.createTask(companyId, input), ["tasks"]);
  const busy = save.isPending || remove.isPending;

  const inputOf = (): TaskInput => ({
    projectId: values.projectId,
    findingId: task?.findingId ?? preset.findingId ?? null,
    title: values.title.trim(),
    description: values.description.trim(),
    status: values.status,
    priority: values.priority,
    dueDate: values.dueDate || null,
    assigneeId: values.assigneeId || null,
  });

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const problems = {
      ...(values.title.trim() ? {} : { title: "Bitte eingeben, was zu tun ist." }),
      ...(values.projectId ? {} : { projectId: "Bitte ein Projekt auswählen." }),
    };
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    try {
      await save.mutateAsync(inputOf());
      toast.success(task ? "Aufgabe gespeichert" : "Aufgabe angelegt");
      onClose();
    } catch {
      // Die Meldung steht im Formular.
    }
  };

  const onDelete = async () => {
    if (!task) return;
    const { projectId, findingId, title, description, status, priority, dueDate, assigneeId } = task;
    try {
      await remove.mutateAsync(task.id);
      toast.success("Aufgabe gelöscht", {
        label: "Rückgängig",
        onClick: () => restore.mutate({ projectId, findingId, title, description, status, priority, dueDate, assigneeId }),
      });
      onClose();
    } catch {
      // Die Meldung steht im Formular.
    }
  };

  const selectable = (projects.data ?? []).filter((project) => project.status !== "archived" || project.id === values.projectId);

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={task ? "Aufgabe bearbeiten" : "Neue Aufgabe"}
      dismissable={!busy}
      footer={
        <>
          {task && (
            <Button
              variant="quiet"
              className="sm:mr-auto"
              icon={<Trash2 className="size-4.5" aria-hidden="true" />}
              onClick={() => void onDelete()}
              busy={remove.isPending}
              disabled={busy}
            >
              Löschen
            </Button>
          )}
          <DialogCancel onClick={onClose} disabled={busy} />
          <Button type="submit" form="aufgabe" busy={save.isPending} disabled={busy}>
            {task ? "Speichern" : "Aufgabe anlegen"}
          </Button>
        </>
      }
    >
      <form id="aufgabe" onSubmit={onSubmit} noValidate className="grid grid-cols-2 gap-4">
        <Field label="Was ist zu tun?" error={errors.title} className="col-span-2">
          {(props) => <Input {...props} value={values.title} onChange={(event) => set("title", event.target.value)} maxLength={200} />}
        </Field>
        {preset.chooseProject !== false && (
          <Field label="Projekt" error={errors.projectId} className="col-span-2">
            {(props) => (
              <Select {...props} value={values.projectId} onChange={(event) => set("projectId", event.target.value)}>
                <option value="">Bitte wählen</option>
                {selectable.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Fällig am" optional className="col-span-2 sm:col-span-1">
          {(props) => <Input {...props} type="date" value={values.dueDate} onChange={(event) => set("dueDate", event.target.value)} />}
        </Field>
        <Field label="Zuständig" optional className="col-span-2 sm:col-span-1">
          {(props) => (
            <Select {...props} value={values.assigneeId} onChange={(event) => set("assigneeId", event.target.value)}>
              <option value="">Niemand</option>
              {(members.data ?? []).map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Priorität">
          {(props) => (
            <Select {...props} value={values.priority} onChange={(event) => set("priority", event.target.value as TaskPriority)}>
              {TASK_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {taskPriorityLabel[priority]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status">
          {(props) => (
            <Select {...props} value={values.status} onChange={(event) => set("status", event.target.value as TaskStatus)}>
              {TASK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {taskStatusLabel[status]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Notiz" optional className="col-span-2">
          {(props) => <Textarea {...props} value={values.description} onChange={(event) => set("description", event.target.value)} maxLength={4000} />}
        </Field>
        {(save.isError || remove.isError) && (
          <Notice tone="error" className="col-span-2">
            {errorMessage(save.error ?? remove.error)}
          </Notice>
        )}
      </form>
    </Dialog>
  );
}
