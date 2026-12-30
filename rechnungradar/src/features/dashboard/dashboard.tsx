"use client";

import { FolderPlus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, PageHeader, SectionHeader } from "@/components/ui/card";
import { EmptyState, ListSkeleton, Skeleton } from "@/components/ui/feedback";
import { LoadError } from "@/components/ui/load-error";
import { useActivities, useMembers } from "@/data/queries";
import { groupActivities } from "@/domain/activity-text";
import { byUrgency } from "@/domain/stats";
import { projectPath } from "@/lib/routes";
import { ProjectDialog } from "../projects/project-dialog";
import { ProjectRow } from "../projects/project-row";
import { useProjectSummaries } from "../projects/use-summaries";
import { ActivityList } from "./activity-list";
import { RadarCard } from "./radar-card";

const SHOWN = 5;

export function Dashboard() {
  const router = useRouter();
  const { summaries, error, retry } = useProjectSummaries();
  const activities = useActivities();
  const members = useMembers();
  const [creating, setCreating] = useState(false);
  const sorted = useMemo(() => (summaries ?? []).filter(({ project }) => project.status !== "archived").sort(byUrgency), [summaries]);

  return (
    <>
      <PageHeader
        title="Übersicht"
        actions={
          <Button icon={<Plus className="size-5" aria-hidden="true" />} onClick={() => setCreating(true)}>
            Neues Projekt
          </Button>
        }
      />

      {error ? (
        <LoadError error={error} onRetry={retry} />
      ) : !summaries ? (
        <div className="space-y-5" role="status" aria-label="Übersicht wird geladen">
          <Skeleton className="h-112 w-full rounded-card" />
          <Skeleton className="h-64 w-full rounded-card" />
        </div>
      ) : (
        <div className="space-y-5 sm:space-y-6">
          <RadarCard summaries={summaries} onNewProject={() => setCreating(true)} />

          <div className="grid gap-5 sm:gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
            <Card className="overflow-hidden">
              <SectionHeader
                title="Projekte"
                className="px-5 pt-4.5 pb-2"
                action={
                  sorted.length > SHOWN && (
                    <LinkButton href="/projekte" variant="quiet" size="sm" className="-mr-3">
                      Alle {sorted.length} ansehen
                    </LinkButton>
                  )
                }
              />
              {sorted.length === 0 ? (
                <EmptyState
                  icon={<FolderPlus className="size-10" strokeWidth={1.5} aria-hidden="true" />}
                  title="Noch kein Projekt"
                  action={<Button onClick={() => setCreating(true)}>Erstes Projekt anlegen</Button>}
                >
                  Ein Projekt bündelt Angebot, Änderungen, Stunden und Rechnung eines Kundenauftrags.
                </EmptyState>
              ) : (
                <div className="divide-y divide-line">
                  {sorted.slice(0, SHOWN).map((summary) => (
                    <ProjectRow key={summary.project.id} summary={summary} />
                  ))}
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <SectionHeader title="Letzte Aktivitäten" className="px-5 pt-4.5 pb-2" />
              {activities.isError ? (
                <div className="px-5 pb-5">
                  <LoadError error={activities.error} onRetry={() => void activities.refetch()} />
                </div>
              ) : !activities.data ? (
                <div className="px-5 pb-5">
                  <ListSkeleton rows={3} />
                </div>
              ) : activities.data.length === 0 ? (
                <p className="px-5 pb-6 text-ink-2">Hier sehen Sie, was in Ihrem Team zuletzt passiert ist.</p>
              ) : (
                <ActivityList activities={groupActivities(activities.data).slice(0, SHOWN)} members={members.data ?? []} projects={summaries.map(({ project }) => project)} />
              )}
            </Card>
          </div>
        </div>
      )}

      <ProjectDialog open={creating} onOpenChange={setCreating} onSaved={(id) => router.push(projectPath(id))} />
    </>
  );
}
