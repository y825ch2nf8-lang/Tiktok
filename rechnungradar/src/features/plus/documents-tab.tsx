"use client";

import { ChevronRight, Files } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState, ListSkeleton } from "@/components/ui/feedback";
import { SearchField, Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { documentTitle } from "@/domain/document-title";
import { documentKindLabel } from "@/domain/labels";
import { DOCUMENT_KINDS, type DocumentKind, type ProjectDocument } from "@/domain/types";
import { count, formatDate } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import { matchesSearch } from "@/lib/search";
import { DocumentDialog } from "../documents/document-dialog";
import { DocumentIcon } from "../documents/document-parts";
import { useProjectSummaries } from "../projects/use-summaries";

const PAGE = 40;

/** Alle Dokumente aller Projekte, dazu eine Liste, welche Belege für eine Prüfung noch fehlen. */
export function DocumentsTab() {
  const { summaries, error, retry } = useProjectSummaries();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<DocumentKind | "">("");
  const [limit, setLimit] = useState(PAGE);
  const [viewing, setViewing] = useState<ProjectDocument | null>(null);
  const term = useDeferredValue(search);

  if (error) return <LoadError error={error} onRetry={retry} />;
  if (!summaries) return <ListSkeleton />;

  const all = summaries
    .flatMap(({ project, documents }) => documents.map((document) => ({ project, document })))
    .sort((a, b) => b.document.createdAt.localeCompare(a.document.createdAt));
  if (all.length === 0) {
    return (
      <Card>
        <EmptyState icon={<Files className="size-10" strokeWidth={1.5} aria-hidden="true" />} title="Noch keine Dokumente" action={<LinkButton href="/projekte">Zu den Projekten</LinkButton>}>
          Dokumente laden Sie im jeweiligen Projekt hoch. Hier finden Sie dann alle an einem Ort.
        </EmptyState>
      </Card>
    );
  }

  const visible = all.filter(
    ({ project, document }) => (!kind || document.kind === kind) && matchesSearch(`${document.fileName} ${project.name} ${project.customerName} ${document.facts.documentNumber ?? ""}`, term),
  );
  const incomplete = summaries
    .filter(({ project }) => project.status === "active")
    .flatMap(({ project, documents }) => {
      const has = (...kinds: DocumentKind[]) => documents.some((document) => kinds.includes(document.kind));
      const missing = [!has("offer", "order") && "Angebot oder Auftrag", !has("invoice") && "Rechnung"].filter((entry) => entry !== false);
      return missing.length > 0 ? [{ project, missing }] : [];
    });
  const shownDocument = viewing && (all.find(({ document }) => document.id === viewing.id)?.document ?? null);

  return (
    <div className="space-y-5">
      {incomplete.length > 0 && (
        <Card className="overflow-hidden">
          <SectionHeader title="Hier fehlt noch etwas" description="In diesen Projekten fehlt ein Dokument für die Prüfung." className="px-5 pt-4 pb-2" />
          <ul className="divide-y divide-line">
            {incomplete.map(({ project, missing }) => (
              <li key={project.id}>
                <Link href={projectPath(project.id)} className="group flex min-h-14 items-center gap-3 px-5 py-2.5 hover:bg-sunken">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{project.name}</span>
                    <span className="block text-sm text-ink-2">Es fehlt: {missing.join(" und ")}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchField value={search} onChange={setSearch} label="Dokument oder Projekt suchen" className="sm:w-80" />
        <Select aria-label="Art filtern" className="sm:w-56" value={kind} onChange={(event) => setKind(event.target.value as DocumentKind | "")}>
          <option value="">Alle Arten</option>
          {DOCUMENT_KINDS.filter((entry) => all.some(({ document }) => document.kind === entry)).map((entry) => (
            <option key={entry} value={entry}>
              {documentKindLabel[entry]}
            </option>
          ))}
        </Select>
      </div>

      <Card className="overflow-hidden">
        <SectionHeader title={count(visible.length, "Dokument", "Dokumente")} className="px-5 pt-4 pb-2" />
        {visible.length === 0 ? (
          <EmptyState
            className="pt-2"
            title="Kein passendes Dokument"
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setKind("");
                }}
              >
                Alle Dokumente zeigen
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {visible.slice(0, limit).map(({ project, document }) => (
              <li key={document.id}>
                <button type="button" onClick={() => setViewing(document)} className="flex min-h-15 w-full items-center gap-3.5 px-5 py-2.5 text-left transition-colors hover:bg-sunken">
                  <DocumentIcon fileName={document.fileName} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{documentTitle(document)}</span>
                    <span className="block text-sm break-words text-ink-2">{project.name}</span>
                  </span>
                  <span className="tabular shrink-0 text-sm text-ink-2 max-sm:hidden">{formatDate(document.createdAt)}</span>
                  <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {visible.length > limit && (
          <div className="border-t border-line p-3 text-center">
            <Button variant="quiet" onClick={() => setLimit((current) => current + PAGE)}>
              Weitere zeigen
            </Button>
          </div>
        )}
      </Card>
      {shownDocument && <DocumentDialog document={shownDocument} onClose={() => setViewing(null)} />}
    </div>
  );
}
