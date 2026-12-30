"use client";

import { FolderPlus, Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { EmptyState, ListSkeleton } from "@/components/ui/feedback";
import { SearchField } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { Segmented } from "@/components/ui/tabs";
import { projectStatusLabel } from "@/domain/labels";
import { byUrgency, type ProjectSummary } from "@/domain/stats";
import { PROJECT_STATUSES, type ProjectStatus } from "@/domain/types";
import { fold } from "@/analysis/matching";
import { count } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import { ProjectDialog } from "./project-dialog";
import { ProjectRow } from "./project-row";
import { useProjectSummaries } from "./use-summaries";

type Filter = "alle" | "geprueft" | ProjectStatus;

const matches: Record<Filter, (summary: ProjectSummary) => boolean> = {
  alle: ({ project }) => project.status !== "archived",
  geprueft: ({ project }) => project.lastReviewedAt !== null,
  active: ({ project }) => project.status === "active",
  paused: ({ project }) => project.status === "paused",
  completed: ({ project }) => project.status === "completed",
  archived: ({ project }) => project.status === "archived",
};

export function ProjectList() {
  const router = useRouter();
  const params = useSearchParams();
  const { summaries, error, retry } = useProjectSummaries();
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const term = fold(useDeferredValue(search).trim());
  const requested = params.get("status") as Filter | null;
  const filter: Filter = requested && requested in matches ? requested : "alle";

  const visible = useMemo(() => {
    if (!summaries) return [];
    const words = term.split(/\s+/).filter(Boolean);
    return summaries
      .filter((summary) => {
        // Beim Suchen zählt nur der Suchbegriff, auch Archiviertes soll man finden.
        if (words.length > 0 && filter === "alle") return true;
        return matches[filter](summary);
      })
      .filter(({ project }) => {
        const text = fold(`${project.name} ${project.customerName} ${project.description}`);
        return words.every((word) => text.includes(word));
      })
      .sort(byUrgency);
  }, [summaries, filter, term]);

  const items = summaries
    ? [
        { key: "alle" as const, label: "Alle", badge: summaries.filter(matches.alle).length },
        { key: "geprueft" as const, label: "Geprüft", badge: summaries.filter(matches.geprueft).length },
        ...PROJECT_STATUSES.map((status) => ({ key: status, label: projectStatusLabel[status], badge: summaries.filter(matches[status]).length })),
      ].filter((item) => item.badge > 0 || item.key === filter || item.key === "alle")
    : [];

  return (
    <>
      <PageHeader
        title="Projekte"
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
            title="Noch kein Projekt"
            action={<Button onClick={() => setCreating(true)}>Erstes Projekt anlegen</Button>}
          >
            Ein Projekt bündelt Angebot, Änderungen, Stunden und Rechnung eines Kundenauftrags.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="mb-4 space-y-3">
            <SearchField value={search} onChange={setSearch} label="Projekt oder Kunde suchen" className="sm:max-w-md" />
            <Segmented
              label="Nach Status filtern"
              items={items}
              value={filter}
              onChange={(key) => router.replace(key === "alle" ? "/projekte" : `/projekte?status=${key}`, { scroll: false })}
            />
          </div>
          <p className="sr-only" role="status">
            {count(visible.length, "Projekt", "Projekte")} gefunden
          </p>
          <Card className="overflow-hidden">
            {visible.length === 0 ? (
              <EmptyState
                title="Kein passendes Projekt"
                action={
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSearch("");
                      router.replace("/projekte", { scroll: false });
                    }}
                  >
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
