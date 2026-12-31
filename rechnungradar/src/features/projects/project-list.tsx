"use client";

import { FolderPlus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { EmptyState, ListSkeleton } from "@/components/ui/feedback";
import { SearchField, Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { Segmented } from "@/components/ui/tabs";
import { projectStatusLabel } from "@/domain/labels";
import { byUrgency, type ProjectSummary } from "@/domain/stats";
import { PROJECT_STATUSES } from "@/domain/types";
import { count } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import { matchesSearch } from "@/lib/search";
import { useUrlFilter } from "@/lib/use-url-filter";
import { ProjectDialog } from "./project-dialog";
import { ProjectRow } from "./project-row";
import { useProjectSummaries } from "./use-summaries";

/** Wo die Prüfung steht. */
type Stage = "alle" | "hinweise" | "ungeprueft" | "geprueft";

const inStage: Record<Stage, (summary: ProjectSummary) => boolean> = {
  alle: () => true,
  hinweise: ({ totals }) => totals.open > 0,
  ungeprueft: ({ project }) => project.lastReviewedAt === null,
  geprueft: ({ project }) => project.lastReviewedAt !== null,
};
const stageLabel: Record<Stage, string> = { alle: "Alle", hinweise: "Hinweise offen", ungeprueft: "Nicht geprüft", geprueft: "Geprüft" };
const STAGES = Object.keys(stageLabel) as Stage[];

export function ProjectList() {
  const router = useRouter();
  const [params, setFilter] = useUrlFilter("/projekte");
  const { summaries, error, retry } = useProjectSummaries();
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search).trim();
  const stage = STAGES.find((entry) => entry === params.get("stand")) ?? "alle";
  const status = PROJECT_STATUSES.find((entry) => entry === params.get("status")) ?? null;

  const byStatus = useMemo(() => {
    // Archiviertes stört in der normalen Liste. Beim Suchen und bei „Geprüft“ zählt es mit.
    const hidesArchived = status === null && !term && stage !== "geprueft";
    return (summaries ?? [])
      .filter(({ project }) => (status ? project.status === status : !hidesArchived || project.status !== "archived"))
      .filter(({ project }) => matchesSearch(`${project.name} ${project.customerName} ${project.description}`, term))
      .sort(byUrgency);
  }, [summaries, status, stage, term]);
  const visible = byStatus.filter(inStage[stage]);
  const reset = () => {
    setSearch("");
    setFilter({ stand: "", status: "" });
  };

  return (
    <>
      <PageHeader
        title="Projekte"
        description="Ein Projekt ist ein Kundenauftrag mit allen Unterlagen, vom Angebot bis zur Rechnung."
        actions={
          <Button icon={<Plus className="size-5" aria-hidden="true" />} onClick={() => setCreating(true)}>
            Neues Projekt
          </Button>
        }
      />
      {error ? (
        <LoadError error={error} onRetry={retry} />
      ) : !summaries ? (
        <ListSkeleton />
      ) : summaries.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderPlus className="size-10" strokeWidth={1.5} aria-hidden="true" />}
            title="Legen Sie Ihr erstes Projekt an"
            action={
              <Button size="lg" onClick={() => setCreating(true)}>
                Erstes Projekt anlegen
              </Button>
            }
          >
            Projektname und Kunde genügen. Danach fügen Sie Angebot und Rechnung hinzu.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="mb-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_15rem]">
              <SearchField value={search} onChange={setSearch} label="Projekt oder Kunde suchen" />
              <Select aria-label="Nach Status filtern" value={status ?? ""} onChange={(event) => setFilter({ status: event.target.value })}>
                <option value="">Jeder Status</option>
                {PROJECT_STATUSES.map((entry) => (
                  <option key={entry} value={entry}>
                    {projectStatusLabel[entry]} ({summaries.filter(({ project }) => project.status === entry).length})
                  </option>
                ))}
              </Select>
            </div>
            <Segmented
              label="Nach Stand der Prüfung filtern"
              items={STAGES.map((key) => ({ key, label: stageLabel[key] }))}
              value={stage}
              onChange={(next) => setFilter({ stand: next === "alle" ? "" : next })}
            />
          </div>
          <p className="mb-2 px-1 text-sm text-ink-2" role="status">
            {count(visible.length, "Projekt", "Projekte")}
          </p>
          <Card className="overflow-hidden">
            {visible.length === 0 ? (
              <EmptyState
                title="Kein passendes Projekt"
                action={
                  <Button variant="secondary" onClick={reset}>
                    Alle Projekte zeigen
                  </Button>
                }
              >
                {search ? `Zu „${search}“ gibt es hier nichts. Prüfen Sie die Schreibweise.` : "In dieser Auswahl liegt gerade kein Projekt."}
              </EmptyState>
            ) : (
              <div className="divide-y divide-line">
                {visible.map((summary) => (
                  <ProjectRow key={summary.project.id} summary={summary} />
                ))}
              </div>
            )}
          </Card>
        </>
      )}
      <ProjectDialog open={creating} onOpenChange={setCreating} onSaved={(id) => router.push(projectPath(id))} />
    </>
  );
}
