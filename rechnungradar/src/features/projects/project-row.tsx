import { ChevronRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { Badge, type Tone } from "@/components/ui/badge";
import { projectStatusLabel } from "@/domain/labels";
import { isOutdated, type ProjectSummary } from "@/domain/stats";
import type { ProjectStatus } from "@/domain/types";
import { count, formatEuro } from "@/lib/format";
import { projectPath } from "@/lib/routes";

const statusTone: Record<ProjectStatus, Tone> = { active: "teal", paused: "amber", completed: "mint", archived: "neutral" };

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge tone={statusTone[status]}>{projectStatusLabel[status]}</Badge>;
}

/** Ein Satz dazu, wo die Prüfung steht. */
export function reviewState({ project, documents, totals }: ProjectSummary): string {
  if (documents.length === 0 && totals.open + totals.confirmed + totals.rejected + totals.unclear === 0) return "Noch keine Dokumente";
  if (!project.lastReviewedAt) return "Noch nicht geprüft";
  if (totals.open > 0) return count(totals.open, "offener Hinweis", "offene Hinweise");
  if (isOutdated(project, documents)) return "Neue Dokumente seit der Prüfung";
  if (totals.unclear > 0) return `${totals.unclear} unklar`;
  return "Alles entschieden";
}

/** Zeile in Übersicht und Projektliste. Die ganze Zeile führt zum Projekt. */
export function ProjectRow({ summary }: { summary: ProjectSummary }) {
  const { project, totals } = summary;
  const state = reviewState(summary);
  const done = state === "Alles entschieden";
  return (
    <Link
      href={projectPath(project.id, totals.open > 0 ? { tab: "pruefung" } : {})}
      className="group flex min-h-18 items-center gap-3 px-5 py-3.5 transition-colors hover:bg-sunken"
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-4">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="min-w-0 font-semibold break-words">{project.name}</span>
            {project.status !== "active" && <ProjectStatusBadge status={project.status} />}
          </span>
          {totals.openAmount > 0 && <span className="tabular shrink-0 font-semibold">{formatEuro(totals.openAmount)}</span>}
        </span>
        <span className="flex items-center justify-between gap-4 text-sm text-ink-2">
          <span className="min-w-0 truncate">{project.customerName}</span>
          <span className="flex shrink-0 items-center gap-1">
            {done && <CircleCheck className="size-4 shrink-0 text-mint-700" aria-hidden="true" />}
            {state}
          </span>
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}
