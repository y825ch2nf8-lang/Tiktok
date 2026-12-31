"use client";

import { ScanSearch } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { LinkButton } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { EmptyState, ListSkeleton } from "@/components/ui/feedback";
import { Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { nextActionOf, nextProject } from "@/domain/flow";
import { byUrgency } from "@/domain/stats";
import { replaceUrl } from "@/lib/replace-url";
import { projectPath } from "@/lib/routes";
import { useProjectSummaries } from "../projects/use-summaries";
import { InvoiceCheck } from "./invoice-check";

export function InvoiceCheckPage() {
  const params = useSearchParams();
  const { summaries, error, retry } = useProjectSummaries();
  const withFindings = (summaries ?? []).filter(({ findings }) => findings.length > 0).sort(byUrgency);
  const requested = params.get("projekt");
  const chosen = withFindings.find(({ project }) => project.id === requested) ?? null;
  const next = nextProject(summaries ?? []);

  return (
    <>
      <PageHeader title="Hinweise" description="Was auf Ihren Rechnungen fehlen könnte. Tippen Sie auf einen Hinweis, um zu entscheiden." />
      {error ? (
        <LoadError error={error} onRetry={retry} />
      ) : !summaries ? (
        <ListSkeleton />
      ) : withFindings.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ScanSearch className="size-10" strokeWidth={1.5} aria-hidden="true" />}
            title="Noch keine Hinweise"
            action={
              next ? (
                <LinkButton size="lg" href={projectPath(next.project.id)}>
                  {nextActionOf(next).button}
                </LinkButton>
              ) : (
                <LinkButton size="lg" href="/projekte">
                  Zu den Projekten
                </LinkButton>
              )
            }
          >
            {next
              ? `Weiter geht es bei „${next.project.name}“. Nach der KI-Prüfung stehen hier alle Stellen, an denen auf der Rechnung etwas fehlen könnte.`
              : "Legen Sie ein Projekt an, fügen Sie Angebot und Rechnung hinzu und starten Sie die KI-Prüfung."}
          </EmptyState>
        </Card>
      ) : (
        <>
          {withFindings.length > 1 && (
            <Select
              aria-label="Projekt auswählen"
              className="mb-4 sm:max-w-sm"
              value={chosen?.project.id ?? ""}
              onChange={(event) => replaceUrl(event.target.value ? `/rechnungspruefung?projekt=${event.target.value}` : "/rechnungspruefung")}
            >
              <option value="">Alle Projekte</option>
              {withFindings.map(({ project }) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </Select>
          )}
          <InvoiceCheck key={chosen?.project.id ?? "alle"} summaries={chosen ? [chosen] : withFindings} />
        </>
      )}
    </>
  );
}
