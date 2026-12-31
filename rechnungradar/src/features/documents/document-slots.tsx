"use client";

import { Check, ChevronRight, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { chainOf } from "@/domain/chain";
import { documentLine, documentTitle } from "@/domain/document-title";
import type { DocumentKind, ProjectDocument } from "@/domain/types";
import { cn } from "@/lib/cn";
import { DocumentIcon } from "./document-parts";

/**
 * Die Belegkette: Dokumente in der Reihenfolge, in der ein Auftrag entsteht.
 * Eine Lücke in der Kette ist sofort zu sehen und lässt sich gleich dort schließen.
 */
export function DocumentSlots({ documents, onOpen, onAdd }: { documents: ProjectDocument[]; onOpen: (document: ProjectDocument) => void; onAdd: (kind: DocumentKind) => void }) {
  const entries = chainOf(documents);
  const other = documents.filter((document) => document.kind === "other");
  return (
    <Card className="px-4 py-5 sm:px-6">
      <ol aria-label="Belegkette">
        {entries.map((entry, index) => {
          const empty = entry.documents.length === 0;
          const last = index === entries.length - 1 && other.length === 0;
          return (
            <li key={entry.key} className="relative pb-6 pl-10 last:pb-0">
              {!last && <span className={cn("absolute top-7 bottom-0 left-[11px] border-l-2", empty ? "border-dashed border-line-strong" : "border-teal-300")} aria-hidden="true" />}
              <span
                className={cn(
                  "absolute top-0.5 left-0 flex size-6 items-center justify-center rounded-full border-2",
                  empty ? "border-dashed border-line-strong bg-surface" : "border-teal-600 bg-teal-600 text-white",
                )}
                aria-hidden="true"
              >
                {!empty && <Check className="size-3.5" strokeWidth={3.5} />}
              </span>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h3 className="font-bold">
                  {entry.title}
                  {empty && entry.optional && <span className="font-normal text-ink-2"> (freiwillig)</span>}
                </h3>
                {entry.value && <p className="tabular font-semibold">{entry.value}</p>}
              </div>
              <p className="text-sm text-ink-2">{entry.question}</p>
              {empty ? (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
                  <p className="max-w-[48ch] text-sm text-ink-2">{entry.missing}</p>
                  <Button variant="secondary" icon={<Plus className="size-5" aria-hidden="true" />} aria-label={`${entry.title} hinzufügen`} onClick={() => onAdd(entry.add)}>
                    Hinzufügen
                  </Button>
                </div>
              ) : (
                <DocumentRows documents={entry.documents} onOpen={onOpen} />
              )}
            </li>
          );
        })}
        {other.length > 0 && (
          <li className="relative pl-10">
            <span className="absolute top-0.5 left-0 size-6 rounded-full border-2 border-line-strong bg-page" aria-hidden="true" />
            <h3 className="font-bold">Sonstige Dokumente</h3>
            <DocumentRows documents={other} onOpen={onOpen} />
          </li>
        )}
      </ol>
    </Card>
  );
}

function DocumentRows({ documents, onOpen }: { documents: ProjectDocument[]; onOpen: (document: ProjectDocument) => void }) {
  return (
    <ul className="mt-2 space-y-2">
      {documents.map((document) => (
        <li key={document.id}>
          <button
            type="button"
            onClick={() => onOpen(document)}
            className="flex min-h-14 w-full items-center gap-3 rounded-inner border border-line bg-sunken px-3 py-2 text-left transition-colors hover:border-teal-500"
          >
            <DocumentIcon fileName={document.fileName} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold break-words">{documentTitle(document)}</span>
              {document.extractionStatus === "done" ? (
                <span className="block text-sm break-words text-ink-2">{documentLine(document)}</span>
              ) : (
                <span className="flex items-start gap-1.5 text-sm font-semibold text-amber-700">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  Kein Text gefunden. Antippen und von Hand ergänzen.
                </span>
              )}
            </span>
            <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
