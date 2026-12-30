"use client";

import { ChevronLeft, FolderX, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, IconButton, LinkButton } from "@/components/ui/button";
import { Card, PageHeader, SectionHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, ListSkeleton, Skeleton } from "@/components/ui/feedback";
import { LoadError } from "@/components/ui/load-error";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useAction, useTasks } from "@/data/queries";
import { useWorkspace } from "@/data/workspace";
import type { ProjectSummary } from "@/domain/stats";
import type { DocumentKind, Id, ProjectDocument } from "@/domain/types";
import { count, formatDate } from "@/lib/format";
import { replaceUrl } from "@/lib/replace-url";
import { PROJECT_TABS, projectPath, type ProjectTab } from "@/lib/routes";
import { AnalysisTab } from "../analysis/analysis-tab";
import { useAnalysis } from "../analysis/use-analysis";
import { DocumentChain } from "../documents/document-chain";
import { DocumentDialog } from "../documents/document-dialog";
import { UploadDialog } from "../documents/upload-dialog";
import { InvoiceCheck } from "../invoice-check/invoice-check";
import { ProjectTasks } from "../tasks/project-tasks";
import { NextStep } from "./next-step";
import { ProjectDialog } from "./project-dialog";
import { ProjectStatusBadge } from "./project-row";
import { useProjectSummaries } from "./use-summaries";

export function ProjectPage({ projectId }: { projectId: Id }) {
  const { summaries, error, retry } = useProjectSummaries();
  const [leaving, setLeaving] = useState(false);
  const summary = summaries?.find(({ project }) => project.id === projectId) ?? null;

  if (error) return <LoadError error={error} onRetry={retry} />;
  if (!summaries || (leaving && !summary)) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-64" />
        <ListSkeleton />
      </div>
    );
  }
  if (!summary) {
    return (
      <Card>
        <EmptyState
          icon={<FolderX className="size-10" strokeWidth={1.5} aria-hidden="true" />}
          title="Dieses Projekt gibt es hier nicht"
          action={<LinkButton href="/projekte">Zu den Projekten</LinkButton>}
        >
          Es wurde gelöscht oder gehört zu einem anderen Unternehmen. Das Unternehmen wechseln Sie oben links.
        </EmptyState>
      </Card>
    );
  }
  return <ProjectView key={projectId} summary={summary} onDelete={() => setLeaving(true)} />;
}

function ProjectView({ summary, onDelete }: { summary: ProjectSummary; onDelete: () => void }) {
  const { project, documents, findings, totals } = summary;
  const params = useSearchParams();
  const { user, canManage } = useWorkspace();
  const tasks = useTasks();
  const analysis = useAnalysis(project.id);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [upload, setUpload] = useState<{ kind: DocumentKind | null } | null>(null);
  const [viewing, setViewing] = useState<ProjectDocument | null>(null);

  const requested = params.get("ansicht") as ProjectTab | null;
  const tab: ProjectTab = requested && PROJECT_TABS.includes(requested) ? requested : "dokumente";
  const show = (next: ProjectTab, finding?: Id) => replaceUrl(projectPath(project.id, { ...(next === "dokumente" ? {} : { tab: next }), ...(finding ? { finding } : {}) }));
  const openTasks = tasks.data?.filter((task) => task.projectId === project.id && task.status !== "done").length ?? 0;
  const items: Array<TabItem<ProjectTab>> = [
    { key: "dokumente", label: "Dokumente" },
    { key: "pruefung", label: "KI-Prüfung", badge: totals.open },
    { key: "rechnung", label: "Rechnungsprüfung" },
    { key: "aufgaben", label: "Aufgaben", badge: openTasks },
  ];
  const mayDelete = canManage || project.createdBy === user.id;

  return (
    <>
      <PageHeader
        title={project.name}
        above={
          <Link href="/projekte" className="-ml-1.5 mb-1 inline-flex min-h-11 items-center gap-0.5 rounded-control pr-2 text-sm font-semibold text-teal-700 hover:underline">
            <ChevronLeft className="size-5" aria-hidden="true" />
            Alle Projekte
          </Link>
        }
        description={
          <>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="font-semibold text-ink">{project.customerName}</span>
              <ProjectStatusBadge status={project.status} />
              {project.startDate && <span>Start am {formatDate(project.startDate)}</span>}
            </span>
            {project.description && <span className="mt-2 block whitespace-pre-line">{project.description}</span>}
          </>
        }
        actions={
          <>
            <Button size="sm" variant="secondary" icon={<Pencil className="size-4.5" aria-hidden="true" />} onClick={() => setEditing(true)}>
              Bearbeiten
            </Button>
            {mayDelete && (
              <IconButton label="Projekt löschen" onClick={() => setDeleting(true)} className="size-10">
                <Trash2 className="size-5" aria-hidden="true" />
              </IconButton>
            )}
          </>
        }
      />

      <Tabs label="Bereiche des Projekts" items={items} value={tab} onChange={(next) => show(next)}>
        {tab === "dokumente" && (
          <>
            <NextStep
              summary={summary}
              onAdd={() => setUpload({ kind: null })}
              onTab={(next) => show(next)}
              onCheck={() => {
                show("pruefung");
                analysis.start();
              }}
            />
            <SectionHeader
              title="Belegkette"
              description="Vom Angebot bis zur Rechnung. Tippen Sie auf ein Dokument, um den ausgelesenen Text zu sehen."
              className="mb-3 px-1"
              action={
                <Button size="sm" variant="secondary" icon={<Plus className="size-4.5" aria-hidden="true" />} onClick={() => setUpload({ kind: null })}>
                  Hinzufügen
                </Button>
              }
            />
            <DocumentChain documents={documents} onOpen={setViewing} onAdd={(kind) => setUpload({ kind })} />
          </>
        )}
        {tab === "pruefung" && (
          <AnalysisTab
            summary={summary}
            analysis={analysis}
            openId={params.get("hinweis")}
            onOpen={(id) => show("pruefung", id ?? undefined)}
            onAddDocument={() => setUpload({ kind: null })}
          />
        )}
        {tab === "rechnung" && <InvoiceCheck summaries={[summary]} showProject={false} />}
        {tab === "aufgaben" && <ProjectTasks projectId={project.id} />}
      </Tabs>

      <ProjectDialog open={editing} onOpenChange={setEditing} project={project} />
      {upload && <UploadDialog projectId={project.id} existing={documents} presetKind={upload.kind} onClose={() => setUpload(null)} />}
      {viewing && <DocumentDialog document={documents.find((document) => document.id === viewing.id) ?? viewing} onClose={() => setViewing(null)} />}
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
    </>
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
