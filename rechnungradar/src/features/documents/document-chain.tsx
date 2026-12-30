"use client";

import { ChevronRight, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { chainLink } from "@/domain/stats";
import { documentKindLabel } from "@/domain/labels";
import type { DocumentKind, ProjectDocument } from "@/domain/types";
import { cn } from "@/lib/cn";
import { formatEuro, formatNumber } from "@/lib/format";
import { DocumentIcon, factsLine } from "./document-parts";

const LINKS: Array<{ title: string; kinds: DocumentKind[]; add: DocumentKind; missing: string }> = [
  { title: "Angebot und Auftrag", kinds: ["offer", "order"], add: "offer", missing: "Was war vereinbart? Ohne Angebot oder Auftrag fehlt der Vergleich." },
  { title: "Änderungen und E-Mails", kinds: ["change", "email"], add: "change", missing: "Nachträge, Änderungswünsche oder E-Mails mit Zusatzaufträgen." },
  { title: "Stundennachweise", kinds: ["timesheet"], add: "timesheet", missing: "Nur nötig, wenn Stunden extra berechnet werden." },
  { title: "Rechnung", kinds: ["invoice"], add: "invoice", missing: "Mit der Schlussrechnung findet die Prüfung auch fehlende Positionen." },
];

/**
 * Die Belegkette: Dokumente in der Reihenfolge, in der ein Auftrag entsteht.
 * Eine Lücke in der Kette ist sofort sichtbar und führt direkt zum Hochladen.
 */
export function DocumentChain({
  documents,
  onOpen,
  onAdd,
}: {
  documents: ProjectDocument[];
  onOpen: (document: ProjectDocument) => void;
  onAdd: (kind: DocumentKind | null) => void;
}) {
  const other = documents.filter((document) => document.kind === "other");
  return (
    <Card className="px-4 py-5 sm:px-6">
      <ol>
        {LINKS.map((link, index) => {
          // Ein Auftrag wiederholt meist nur die Angebotssumme. Beides zu addieren wäre falsch.
          const own = chainLink(documents, link.kinds).documents;
          const offers = chainLink(documents, ["offer"]);
          const { net, hours } = link.add === "offer" ? (offers.documents.length > 0 ? offers : chainLink(documents, ["order"])) : chainLink(documents, link.kinds);
          const empty = own.length === 0;
          const value = net !== null ? formatEuro(net) : hours !== null ? `${formatNumber(hours)} Std.` : null;
          return (
            <li key={link.title} className="relative pb-6 pl-9 last:pb-0">
              {(index < LINKS.length - 1 || other.length > 0) && (
                <span className={cn("absolute top-6 bottom-0 left-[9px] border-l-2", empty ? "border-dashed border-line-strong" : "border-teal-300")} aria-hidden="true" />
              )}
              <span
                className={cn("absolute top-1 left-0 size-5 rounded-full border-2", empty ? "border-dashed border-line-strong bg-surface" : "border-teal-500 bg-teal-500")}
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h3 className="font-bold">{link.title}</h3>
                {value && <p className="tabular font-semibold">{value}</p>}
              </div>
              {empty ? (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                  <p className="max-w-[52ch] text-sm text-ink-2">{link.missing}</p>
                  <Button size="sm" variant="secondary" icon={<Plus className="size-4.5" aria-hidden="true" />} onClick={() => onAdd(link.add)}>
                    {documentKindLabel[link.add]}
                  </Button>
                </div>
              ) : (
                <DocumentRows documents={own} onOpen={onOpen} />
              )}
            </li>
          );
        })}
        {other.length > 0 && (
          <li className="relative pl-9">
            <span className="absolute top-1 left-0 size-5 rounded-full border-2 border-line-strong bg-page" aria-hidden="true" />
            <h3 className="font-bold">Sonstiges</h3>
            <DocumentRows documents={other} onOpen={onOpen} />
          </li>
        )}
      </ol>
    </Card>
  );
}

function DocumentRows({ documents, onOpen }: { documents: ProjectDocument[]; onOpen: (document: ProjectDocument) => void }) {
  return (
    <ul className="mt-1.5 -ml-2 space-y-0.5">
      {documents.map((document) => {
        const unread = document.extractionStatus !== "done";
        return (
          <li key={document.id}>
            <button
              type="button"
              onClick={() => onOpen(document)}
              className="flex min-h-12 w-full items-center gap-3 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-page"
            >
              <DocumentIcon fileName={document.fileName} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{document.fileName}</span>
                {unread ? (
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-amber-700">
                    <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
                    Kein Text gefunden, bitte von Hand ergänzen
                  </span>
                ) : (
                  <span className="block text-sm text-ink-2">{factsLine(document.facts) || documentKindLabel[document.kind]}</span>
                )}
              </span>
              <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
