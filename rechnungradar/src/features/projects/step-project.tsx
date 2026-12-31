"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { useAction, useTasks } from "@/data/queries";
import { useWorkspace } from "@/data/workspace";
import type { Step } from "@/domain/flow";
import type { ProjectSummary } from "@/domain/stats";
import type { Id } from "@/domain/types";
import { count, formatDate, formatEuro } from "@/lib/format";
import { ActionBar, StepFrame } from "../flow/step-frame";
import { ProjectDialog } from "./project-dialog";
import { ProjectStatusBadge } from "./project-row";

/** Schritt 1: die Angaben zum Projekt ansehen, ändern oder das Projekt löschen. */
export function ProjectStep({ summary, onStep, onDelete }: { summary: ProjectSummary; onStep: (step: Step) => void; onDelete: () => void }) {
  const { project, documents, findings } = summary;
  const { user, canManage } = useWorkspace();
  const tasks = useTasks();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const mayDelete = canManage || project.createdBy === user.id;

  return (
    <StepFrame
      step="projekt"
      title="Angaben zum Projekt"
      description="Stimmt alles? Dann geht es mit den Dokumenten weiter."
      action={
        <ActionBar>
          <Button size="lg" onClick={() => onStep("dokumente")}>
            Weiter zu den Dokumenten
          </Button>
        </ActionBar>
      }
    >
      <Card className="p-5 sm:p-6">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Detail label="Projekt">{project.name}</Detail>
          <Detail label="Kunde">{project.customerName}</Detail>
          <Detail label="Start">{project.startDate ? formatDate(project.startDate) : "Nicht angegeben"}</Detail>
          <Detail label="Status">
            <ProjectStatusBadge status={project.status} />
          </Detail>
          <Detail label="Stundensatz netto">{project.hourlyRate ? formatEuro(project.hourlyRate) : "Wird aus den Dokumenten gelesen"}</Detail>
          {project.description && (
            <Detail label="Beschreibung" className="sm:col-span-2">
              <span className="whitespace-pre-line">{project.description}</span>
            </Detail>
          )}
        </dl>
        <div className="mt-5 flex flex-wrap gap-2.5 border-t border-line pt-4">
          <Button variant="secondary" icon={<Pencil className="size-4.5" aria-hidden="true" />} onClick={() => setEditing(true)}>
            Bearbeiten
          </Button>
          {mayDelete && (
            <Button variant="quiet" icon={<Trash2 className="size-4.5" aria-hidden="true" />} onClick={() => setDeleting(true)}>
              Projekt löschen
            </Button>
          )}
        </div>
      </Card>

      <ProjectDialog open={editing} onOpenChange={setEditing} project={project} />
      {deleting && (
        <DeleteProject
          projectId={project.id}
          name={project.name}
          contents={[
            documents.length > 0 && count(documents.length, "Dokument", "Dokumente"),
            findings.length > 0 && count(findings.length, "Hinweis", "Hinweise"),
            (tasks.data?.some((task) => task.projectId === project.id) ?? false) && "alle Aufgaben",
          ].filter((entry) => entry !== false)}
          onStart={onDelete}
          onClose={() => setDeleting(false)}
        />
      )}
    </StepFrame>
  );
}

function Detail({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="mt-0.5 font-semibold break-words">{children}</dd>
    </div>
  );
}

function DeleteProject({ projectId, name, contents, onStart, onClose }: { projectId: Id; name: string; contents: string[]; onStart: () => void; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const remove = useAction((repository, id: Id) => repository.deleteProject(id), ["projects", "documents", "findings", "runs", "tasks", "events"]);
  const onConfirm = async () => {
    onStart();
    try {
      await remove.mutateAsync(projectId);
      toast.success("Projekt gelöscht");
      router.replace("/projekte");
    } catch {
      onClose(); // Die Meldung zeigt useAction.
    }
  };
  return (
    <ConfirmDialog open onOpenChange={(open) => !open && onClose()} title="Projekt löschen?" confirmLabel="Projekt löschen" onConfirm={() => void onConfirm()} busy={remove.isPending}>
      <p>
        <strong className="text-ink">{name}</strong> wird endgültig gelöscht{contents.length > 0 && `, zusammen mit ${contents.join(", ").replace(/, ([^,]*)$/, " und $1")}`}. Das lässt sich nicht rückgängig machen.
      </p>
      <p>Wenn Sie das Projekt nur aus der Liste nehmen möchten, setzen Sie den Status auf „Archiviert“.</p>
    </ConfirmDialog>
  );
}
