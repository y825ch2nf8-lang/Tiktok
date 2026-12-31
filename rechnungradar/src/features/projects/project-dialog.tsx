"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel } from "@/components/ui/dialog";
import { Disclosure } from "@/components/ui/disclosure";
import { Notice } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useAction } from "@/data/queries";
import { errorMessage, type ProjectInput } from "@/data/repository";
import { projectStatusLabel } from "@/domain/labels";
import { PROJECT_STATUSES, type Id, type Project, type ProjectStatus } from "@/domain/types";
import { formatNumber, toIsoDate } from "@/lib/format";
import { parseGermanNumber } from "@/lib/numbers";

interface Values {
  name: string;
  customerName: string;
  description: string;
  startDate: string;
  status: ProjectStatus;
  hourlyRate: string;
}

const valuesOf = (project: Project | null): Values => ({
  name: project?.name ?? "",
  customerName: project?.customerName ?? "",
  description: project?.description ?? "",
  startDate: project ? (project.startDate ?? "") : toIsoDate(new Date()),
  status: project?.status ?? "active",
  hourlyRate: project?.hourlyRate ? formatNumber(project.hourlyRate) : "",
});

/** Anlegen und Bearbeiten. Das Formular wird bei jedem Öffnen frisch aufgebaut. */
export function ProjectDialog({
  open,
  onOpenChange,
  project = null,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: Project | null;
  onSaved?: (projectId: Id) => void;
}) {
  return open ? <ProjectForm onOpenChange={onOpenChange} project={project} onSaved={onSaved} /> : null;
}

function ProjectForm({
  onOpenChange,
  project,
  onSaved,
}: {
  onOpenChange: (open: boolean) => void;
  project: Project | null;
  onSaved?: (projectId: Id) => void;
}) {
  const toast = useToast();
  const [values, setValues] = useState(() => valuesOf(project));
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const save = useAction(
    async (repository, input: ProjectInput, companyId) => {
      if (!project) return repository.createProject(companyId, input);
      await repository.updateProject(project.id, input);
      return project.id;
    },
    ["projects"],
    { silent: true },
  );
  const set = <Key extends keyof Values>(key: Key, value: Values[Key]) => setValues((current) => ({ ...current, [key]: value }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const rate = values.hourlyRate.trim() ? parseGermanNumber(values.hourlyRate) : null;
    const problems: typeof errors = {};
    if (!values.name.trim()) problems.name = "Bitte einen Projektnamen eingeben.";
    if (!values.customerName.trim()) problems.customerName = "Bitte den Namen des Kunden eingeben.";
    if (values.hourlyRate.trim() && (rate === null || rate <= 0 || rate >= 10_000)) problems.hourlyRate = "Bitte einen Betrag eingeben, zum Beispiel 62,00.";
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;

    try {
      const id = await save.mutateAsync({
        name: values.name.trim(),
        customerName: values.customerName.trim(),
        description: values.description.trim(),
        startDate: values.startDate || null,
        status: values.status,
        hourlyRate: rate,
      });
      // Ein neues Projekt öffnet sich sofort, mit Schritt 1 als erledigt. Das sagt genug.
      if (project) toast.success("Projekt gespeichert");
      onOpenChange(false);
      onSaved?.(id);
    } catch {
      // Die Meldung steht im Formular.
    }
  };

  const details = (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Startdatum" optional>
        {(props) => <Input {...props} type="date" value={values.startDate} onChange={(event) => set("startDate", event.target.value)} />}
      </Field>
      <Field label="Status">
        {(props) => (
          <Select {...props} value={values.status} onChange={(event) => set("status", event.target.value as ProjectStatus)}>
            {PROJECT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {projectStatusLabel[status]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Beschreibung" optional className="sm:col-span-2">
        {(props) => <Textarea {...props} value={values.description} onChange={(event) => set("description", event.target.value)} maxLength={4000} />}
      </Field>
      <Field
        label="Stundensatz netto in Euro"
        optional
        hint="Nur nötig, wenn er in keinem Dokument steht. Damit werden offene Stunden berechnet."
        error={errors.hourlyRate}
        className="sm:col-span-2"
      >
        {(props) => <Input {...props} inputMode="decimal" value={values.hourlyRate} onChange={(event) => set("hourlyRate", event.target.value)} placeholder="62,00" />}
      </Field>
    </div>
  );

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={project ? "Projekt bearbeiten" : "Neues Projekt"}
      description={project ? undefined : "Schritt 1 von 4. Danach fügen Sie die Dokumente hinzu."}
      dismissable={!save.isPending}
      footer={
        <>
          <DialogCancel onClick={() => onOpenChange(false)} disabled={save.isPending} />
          <Button type="submit" form="projekt" busy={save.isPending}>
            {project ? "Speichern" : "Projekt anlegen"}
          </Button>
        </>
      }
    >
      <form id="projekt" onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="Projektname" error={errors.name}>
          {(props) => <Input {...props} value={values.name} onChange={(event) => set("name", event.target.value)} maxLength={160} placeholder="z. B. Umbau Bürofläche" />}
        </Field>
        <Field label="Kundenname" error={errors.customerName}>
          {(props) => <Input {...props} value={values.customerName} onChange={(event) => set("customerName", event.target.value)} maxLength={160} placeholder="z. B. Müller GmbH" />}
        </Field>
        {project ? (
          details
        ) : (
          <Disclosure key={errors.hourlyRate ? "fehler" : "ruhig"} title="Weitere Angaben (freiwillig)" wide defaultOpen={Boolean(errors.hourlyRate)}>
            <div className="pt-2 text-ink">{details}</div>
          </Disclosure>
        )}
        {save.isError && (
          <Notice tone="error">{errorMessage(save.error)}</Notice>
        )}
      </form>
    </Dialog>
  );
}
