"use client";

import { ScanSearch } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { LinkButton } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { EmptyState, ListSkeleton } from "@/components/ui/feedback";
import { Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { byUrgency } from "@/domain/stats";
import { replaceUrl } from "@/lib/replace-url";
import { useProjectSummaries } from "../projects/use-summaries";
import { InvoiceCheck } from "./invoice-check";

export function InvoiceCheckPage() {
  const params = useSearchParams();
  const { summaries, error, retry } = useProjectSummaries();
  const withFindings = (summaries ?? []).filter(({ findings }) => findings.length > 0).sort(byUrgency);
  const requested = params.get("projekt");
  const chosen = withFindings.find(({ project }) => project.id === requested) ?? null;

  return (
    <>
      <PageHeader title="Rechnungsprüfung" description="Was in den Projekten gefunden wurde und noch auf eine Rechnung gehören könnte." />
      {error ? (
        <LoadError error={error} onRetry={retry} />
      ) : !summaries ? (
        <ListSkeleton />
      ) : withFindings.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ScanSearch className="size-10" strokeWidth={1.5} aria-hidden="true" />}
            title="Noch keine Hinweise"
            action={<LinkButton href="/projekte">Zu den Projekten</LinkButton>}
          >
            Öffnen Sie ein Projekt, laden Sie Angebot und Rechnung hoch und starten Sie die KI-Prüfung.
          </EmptyState>
        </Card>
      ) : (
        <>
          <Select
            aria-label="Projekt auswählen"
            className="mb-5 sm:max-w-sm"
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
          <InvoiceCheck key={chosen?.project.id ?? "alle"} summaries={chosen ? [chosen] : withFindings} showProject={!chosen} />
        </>
      )}
    </>
  );
}
