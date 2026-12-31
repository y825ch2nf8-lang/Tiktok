"use client";

import { CircleCheck, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, PageHeader, SectionHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { LoadError } from "@/components/ui/load-error";
import { useActivities, useMembers } from "@/data/queries";
import { groupActivities } from "@/domain/activity-text";
import { nextProject } from "@/domain/flow";
import { byUrgency, type ProjectSummary } from "@/domain/stats";
import { formatNumber } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import { HowItWorks } from "../flow/how-it-works";
import { ActionBar } from "../flow/step-frame";
import { ProjectDialog } from "../projects/project-dialog";
import { ProjectRow } from "../projects/project-row";
import { useProjectSummaries } from "../projects/use-summaries";
import { ActivityList } from "./activity-list";
import { FoundCard } from "./found-card";
import { NextStepCard } from "./next-step-card";

const PROJECTS = 5;
const ACTIVITIES = 4;

/** Startseite: Was ist als Nächstes zu tun, was wurde gefunden, wie stehen die Projekte? */
export function Dashboard() {
  const router = useRouter();
  const { summaries, error, retry } = useProjectSummaries();
  const [creating, setCreating] = useState(false);
  const isNew = summaries?.length === 0;

  return (
    <>
      <PageHeader
        title="Was fehlt noch auf Ihren Rechnungen?"
        description="RechnungRadar vergleicht Angebot, Änderungen, Stunden und Rechnung. Bei jedem Hinweis entscheiden Sie selbst."
        actionsOnPhone={false}
        actions={
          summaries &&
          !isNew && (
            <Button variant="secondary" icon={<Plus className="size-5" aria-hidden="true" />} onClick={() => setCreating(true)}>
              Neues Projekt
            </Button>
          )
        }
      />
      {error ? (
        <LoadError error={error} onRetry={retry} />
      ) : !summaries ? (
        <div className="grid gap-5 sm:gap-6 lg:grid-cols-2" role="status" aria-label="Startseite wird geladen">
          <Skeleton className="h-80 w-full rounded-card" />
          <Skeleton className="h-80 w-full rounded-card" />
        </div>
      ) : isNew ? (
        <FirstSteps onCreate={() => setCreating(true)} />
      ) : (
        <Overview summaries={summaries} onCreate={() => setCreating(true)} />
      )}
      <ProjectDialog open={creating} onOpenChange={setCreating} onSaved={(id) => router.push(projectPath(id))} />
    </>
  );
}

function FirstSteps({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="max-w-2xl">
      <Card className="p-5 sm:p-8">
        <h2 className="mb-5 text-xl font-bold">In vier Schritten zum Ergebnis</h2>
        <HowItWorks />
      </Card>
      <ActionBar>
        <Button size="lg" onClick={onCreate}>
          Erstes Projekt anlegen
        </Button>
      </ActionBar>
    </div>
  );
}

function Overview({ summaries, onCreate }: { summaries: ProjectSummary[]; onCreate: () => void }) {
  const next = useMemo(() => nextProject(summaries), [summaries]);
  const sorted = useMemo(() => summaries.filter(({ project }) => project.status !== "archived").sort(byUrgency), [summaries]);
  const reviewed = summaries.filter(({ project }) => project.lastReviewedAt !== null).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr]">
        {next ? <NextStepCard summary={next} /> : <AllDone onCreate={onCreate} />}
        {/* Auf dem Handy steht der Knopf hier statt oben, damit die nächste Aktion ohne Scrollen zu sehen ist. */}
        {next && (
          <Button size="lg" variant="secondary" className="sm:hidden" icon={<Plus className="size-5.5" aria-hidden="true" />} onClick={onCreate}>
            Neues Projekt
          </Button>
        )}
        {reviewed > 0 && <FoundCard summaries={summaries} className="lg:col-start-2 lg:row-span-2 lg:row-start-1" />}
        <Figures summaries={summaries} reviewed={reviewed} />
      </div>
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        {sorted.length > 0 && (
          <Card className="overflow-hidden">
            <SectionHeader
              title="Ihre Projekte"
              className="px-5 pt-4.5 pb-2"
              action={
                sorted.length > PROJECTS && (
                  <LinkButton href="/projekte" variant="quiet" size="sm" className="-mr-3">
                    Alle {sorted.length} ansehen
                  </LinkButton>
                )
              }
            />
            <div className="divide-y divide-line">
              {sorted.slice(0, PROJECTS).map((summary) => (
                <ProjectRow key={summary.project.id} summary={summary} />
              ))}
            </div>
          </Card>
        )}
        <RecentActivities summaries={summaries} />
      </div>
    </div>
  );
}

function AllDone({ onCreate }: { onCreate: () => void }) {
  return (
    <section className="flex flex-col items-start rounded-card border border-line bg-surface p-5 shadow-card sm:p-7">
      <CircleCheck className="size-11 text-mint-700" strokeWidth={1.6} aria-hidden="true" />
      <h2 className="mt-3 text-xl font-bold">Zurzeit ist nichts zu tun</h2>
      <p className="mt-1 mb-5 text-ink-2">Alle Projekte sind geprüft und alle Hinweise entschieden. Steht der nächste Auftrag an?</p>
      <Button size="lg" className="mt-auto max-sm:w-full" onClick={onCreate}>
        Neues Projekt anlegen
      </Button>
    </section>
  );
}

/** Drei Zahlen, jede führt zur passenden Liste. */
function Figures({ summaries, reviewed }: { summaries: ProjectSummary[]; reviewed: number }) {
  const figures = [
    { value: summaries.filter(({ project }) => project.status === "active").length, label: "Aktive Projekte", href: "/projekte?status=active" },
    { value: reviewed, label: "Geprüfte Projekte", href: "/projekte?stand=geprueft" },
    { value: summaries.reduce((sum, { totals }) => sum + totals.open, 0), label: "Offene KI-Hinweise", href: "/rechnungspruefung" },
  ];
  return (
    <Card className="overflow-hidden lg:self-start">
      <dl className="grid grid-cols-3 divide-x divide-line">
        {figures.map(({ value, label, href }) => (
          <Link key={label} href={href} className="flex flex-col-reverse justify-end px-3.5 py-4 transition-colors hover:bg-sunken sm:px-5">
            <dt className="text-sm text-ink-2">{label}</dt>
            <dd className="tabular text-2xl font-bold">{formatNumber(value)}</dd>
          </Link>
        ))}
      </dl>
    </Card>
  );
}

/** Ohne Aktivitäten erscheint gar keine Karte. */
function RecentActivities({ summaries }: { summaries: ProjectSummary[] }) {
  const activities = useActivities();
  const members = useMembers();
  if (activities.data?.length === 0) return null;
  return (
    <Card className="overflow-hidden">
      <SectionHeader title="Letzte Aktivitäten" className="px-5 pt-4.5 pb-2" />
      {activities.isError ? (
        <div className="px-5 pb-5">
          <LoadError error={activities.error} onRetry={() => void activities.refetch()} />
        </div>
      ) : activities.data ? (
        <ActivityList activities={groupActivities(activities.data).slice(0, ACTIVITIES)} members={members.data ?? []} projects={summaries.map(({ project }) => project)} />
      ) : (
        <Skeleton className="mx-5 mb-5 h-40" />
      )}
    </Card>
  );
}
