import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Badge, type Tone } from "@/components/ui/badge";
import { flowOf, nextActionOf } from "@/domain/flow";
import { projectStatusLabel } from "@/domain/labels";
import type { ProjectSummary } from "@/domain/stats";
import type { ProjectStatus } from "@/domain/types";
import { formatEuro } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import { StepTrack } from "../flow/stepper";

const statusTone: Record<ProjectStatus, Tone> = { active: "teal", paused: "amber", completed: "mint", archived: "neutral" };

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge tone={statusTone[status]}>{projectStatusLabel[status]}</Badge>;
}

/** Zeile auf der Startseite und in der Projektliste: Name, Betrag und wo es weitergeht. Die ganze Zeile führt zum Projekt. */
export function ProjectRow({ summary }: { summary: ProjectSummary }) {
  const { project, totals } = summary;
  return (
    <Link href={projectPath(project.id)} className="group flex min-h-20 items-center gap-3 px-5 py-3.5 transition-colors hover:bg-sunken">
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-4">
          <span className="min-w-0 font-semibold break-words">{project.name}</span>
          {totals.openAmount > 0 && <span className="tabular shrink-0 font-semibold">{formatEuro(totals.openAmount)}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-2">
          <span className="min-w-0 break-words">{project.customerName}</span>
          {project.status !== "active" && <ProjectStatusBadge status={project.status} />}
        </span>
        <span className="mt-1.5 flex items-center gap-2.5 text-sm">
          <StepTrack flow={flowOf(summary)} />
          <span className="min-w-0 text-ink-2">{nextActionOf(summary).short}</span>
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}
