"use client";

import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useAction, useProjects } from "@/data/queries";
import { errorMessage, type EventInput } from "@/data/repository";
import { eventKindLabel } from "@/domain/labels";
import { EVENT_KINDS, type EventKind, type Id, type ProjectEvent } from "@/domain/types";
import { toIsoDate } from "@/lib/format";

/** Termin oder Frist anlegen, ändern, löschen. */
export function EventDialog({ event = null, onClose }: { event?: ProjectEvent | null; onClose: () => void }) {
  const toast = useToast();
  const projects = useProjects();
  const [values, setValues] = useState(() => ({
    title: event?.title ?? "",
    kind: event?.kind ?? ("appointment" as EventKind),
    date: event?.date ?? toIsoDate(new Date()),
    time: event?.time ?? "",
    projectId: event?.projectId ?? "",
    note: event?.note ?? "",
  }));
  const [errors, setErrors] = useState<{ title?: string; date?: string }>({});
  const set = <Key extends keyof typeof values>(key: Key, value: (typeof values)[Key]) => setValues((current) => ({ ...current, [key]: value }));

  const save = useAction(
    async (repository, input: EventInput, companyId) => {
      if (event) await repository.updateEvent(event.id, input);
      else await repository.createEvent(companyId, input);
    },
    ["events"],
    { silent: true },
  );
  const remove = useAction((repository, id: Id) => repository.deleteEvent(id), ["events"], { silent: true });
  const restore = useAction((repository, input: EventInput, companyId) => repository.createEvent(companyId, input), ["events"]);
  const busy = save.isPending || remove.isPending;

  const onSubmit = async (submit: FormEvent) => {
    submit.preventDefault();
    const problems = {
      ...(values.title.trim() ? {} : { title: "Bitte eine Bezeichnung eingeben." }),
      ...(values.date ? {} : { date: "Bitte ein Datum wählen." }),
    };
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    try {
      await save.mutateAsync({
        title: values.title.trim(),
        kind: values.kind,
        date: values.date,
        time: values.time || null,
        projectId: values.projectId || null,
        note: values.note.trim(),
      });
      toast.success(event ? "Gespeichert" : `${eventKindLabel[values.kind]} angelegt`);
      onClose();
    } catch {
      // Die Meldung steht im Formular.
    }
  };

  const onDelete = async () => {
    if (!event) return;
    const { title, kind, date, time, projectId, note } = event;
    try {
      await remove.mutateAsync(event.id);
      toast.success(`${eventKindLabel[kind]} gelöscht`, { label: "Rückgängig", onClick: () => restore.mutate({ title, kind, date, time, projectId, note }) });
      onClose();
    } catch {
      // Die Meldung steht im Formular.
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={event ? `${eventKindLabel[event.kind]} bearbeiten` : "Neuer Termin"}
      dismissable={!busy}
      footer={
        <>
          {event && (
            <Button variant="quiet" className="sm:mr-auto" icon={<Trash2 className="size-4.5" aria-hidden="true" />} onClick={() => void onDelete()} busy={remove.isPending} disabled={busy}>
              Löschen
            </Button>
          )}
          <DialogCancel onClick={onClose} disabled={busy} />
          <Button type="submit" form="termin" busy={save.isPending} disabled={busy}>
            {event ? "Speichern" : "Anlegen"}
          </Button>
        </>
      }
    >
      <form id="termin" onSubmit={onSubmit} noValidate className="grid grid-cols-2 gap-4">
        <Field label="Bezeichnung" error={errors.title} className="col-span-2">
          {(props) => <Input {...props} value={values.title} onChange={(input) => set("title", input.target.value)} maxLength={200} placeholder="z. B. Abnahme vor Ort" />}
        </Field>
        <Field label="Art" className="col-span-2 sm:col-span-1">
          {(props) => (
            <Select {...props} value={values.kind} onChange={(input) => set("kind", input.target.value as EventKind)}>
              {EVENT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {eventKindLabel[kind]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Projekt" optional className="col-span-2 sm:col-span-1">
          {(props) => (
            <Select {...props} value={values.projectId} onChange={(input) => set("projectId", input.target.value)}>
              <option value="">Kein Projekt</option>
              {(projects.data ?? [])
                .filter((project) => project.status !== "archived" || project.id === values.projectId)
                .map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Datum" error={errors.date}>
          {(props) => <Input {...props} type="date" value={values.date} onChange={(input) => set("date", input.target.value)} />}
        </Field>
        <Field label="Uhrzeit" optional>
          {(props) => <Input {...props} type="time" value={values.time} onChange={(input) => set("time", input.target.value)} />}
        </Field>
        <Field label="Notiz" optional className="col-span-2">
          {(props) => <Textarea {...props} rows={2} value={values.note} onChange={(input) => set("note", input.target.value)} maxLength={2000} />}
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
