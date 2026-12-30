"use client";

import { ListPlus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { confidenceLabel, confidenceLevel } from "@/domain/confidence";
import { documentKindLabel, engineLabel, findingCategoryLabel } from "@/domain/labels";
import type { Evidence, Finding, ProjectDocument } from "@/domain/types";
import { formatEuro } from "@/lib/format";
import { DocumentDialog } from "../documents/document-dialog";
import { DocumentIcon } from "../documents/document-parts";
import { TaskDialog } from "../tasks/task-dialog";
import { DecisionForm } from "./decision-form";

/** Beantwortet zu jedem Hinweis dieselben fünf Fragen. Wird im Projekt und in der Rechnungsprüfung benutzt. */
export function FindingDetail({ finding, documents, onDecided }: { finding: Finding; documents: ProjectDocument[]; onDecided?: (finding: Finding) => void }) {
  const [opened, setOpened] = useState<{ document: ProjectDocument; quote: string } | null>(null);
  const [addingTask, setAddingTask] = useState(false);
  const overbilled = finding.direction === "overbilled";

  return (
    <div className="@container">
      <div className="grid gap-6 @2xl:grid-cols-[minmax(0,1fr)_15.5rem] @2xl:gap-8">
        <dl className="space-y-4.5">
          <Answer question="Was wurde gefunden?">{finding.whatFound}</Answer>
          <Answer question="In welchem Dokument steht es?">
            {finding.evidence.length === 0 ? (
              "Zu diesem Hinweis gibt es keine Fundstelle."
            ) : (
              <ul className="mt-1 space-y-2.5">
                {finding.evidence.map((evidence, index) => (
                  <EvidenceItem
                    key={`${evidence.documentId}-${index}`}
                    evidence={evidence}
                    document={documents.find((document) => document.id === evidence.documentId) ?? null}
                    onOpen={(document) => setOpened({ document, quote: evidence.quote })}
                  />
                ))}
              </ul>
            )}
          </Answer>
          <Answer question="Warum ist es auffällig?">{finding.whyNotable}</Answer>
          <Answer question="Welcher Betrag könnte betroffen sein?">
            <span className="tabular block text-lg font-bold">
              {finding.amount === null ? "Noch nicht bezifferbar" : `${formatEuro(Math.abs(finding.amount))} netto`}
            </span>
            {overbilled && <span className="block font-semibold text-amber-700">Möglicherweise wurde zu viel berechnet. Das wäre eine Korrektur zugunsten des Kunden.</span>}
            {finding.amountBasis && <span className="block text-ink-2">{finding.amountBasis}</span>}
          </Answer>
          <Answer question="Wie sicher ist die Einschätzung?">
            <Confidence value={finding.confidence} />
            <span className="mt-1.5 block text-ink-2">{finding.confidenceReason}</span>
          </Answer>
        </dl>

        <div className="space-y-4 border-t border-line pt-5 @2xl:border-t-0 @2xl:border-l @2xl:pt-0 @2xl:pl-6">
          <DecisionForm key={`${finding.id}-${finding.status}`} finding={finding} onDecided={onDecided} />
          <div className="border-t border-line pt-3">
            <Button variant="quiet" size="sm" className="-ml-3" icon={<ListPlus className="size-5" aria-hidden="true" />} onClick={() => setAddingTask(true)}>
              Aufgabe daraus machen
            </Button>
            <p className="mt-1 text-sm text-ink-2">
              {findingCategoryLabel[finding.category]}, gefunden von: {engineLabel[finding.engine]}
            </p>
          </div>
        </div>
      </div>

      {opened && <DocumentDialog document={opened.document} quote={opened.quote} onClose={() => setOpened(null)} />}
      {addingTask && (
        <TaskDialog
          preset={{
            projectId: finding.projectId,
            findingId: finding.id,
            chooseProject: false,
            title: `Klären: ${finding.title}`.slice(0, 200),
            description: finding.amount === null ? "" : `Möglicher Betrag: ${formatEuro(Math.abs(finding.amount))} netto`,
          }}
          onClose={() => setAddingTask(false)}
        />
      )}
    </div>
  );
}

function Answer({ question, children }: { question: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-ink-2">{question}</dt>
      <dd className="mt-0.5 max-w-[68ch] break-words">{children}</dd>
    </div>
  );
}

function EvidenceItem({ evidence, document, onOpen }: { evidence: Evidence; document: ProjectDocument | null; onOpen: (document: ProjectDocument) => void }) {
  return (
    <li>
      {document ? (
        <button
          type="button"
          onClick={() => onOpen(document)}
          className="-mx-2 flex min-h-11 max-w-full items-center gap-2 rounded-control px-2 text-left font-semibold text-teal-700 hover:bg-teal-50"
        >
          <DocumentIcon fileName={document.fileName} className="size-5" />
          <span className="min-w-0 break-words underline underline-offset-3">{document.fileName}</span>
          <span className="shrink-0 font-normal text-ink-2 max-sm:hidden">{documentKindLabel[document.kind]}</span>
        </button>
      ) : (
        <p className="text-ink-2">Das Dokument wurde inzwischen gelöscht.</p>
      )}
      <blockquote className="text-sm leading-relaxed whitespace-pre-line">
        <q className="marker">{evidence.quote}</q>
      </blockquote>
      {!evidence.verified && <p className="mt-1 text-sm font-semibold text-amber-700">Dieses Zitat steht nicht wörtlich im Dokument. Bitte dort selbst nachsehen.</p>}
    </li>
  );
}

function Confidence({ value }: { value: number }) {
  const percent = Math.round(value);
  return (
    <span className="flex items-center gap-3">
      <span className="h-2 w-28 shrink-0 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <span className="block h-full rounded-full bg-teal-500" style={{ width: `${percent}%` }} />
      </span>
      <span>
        <span className="tabular font-bold">{percent} %</span>, {confidenceLabel[confidenceLevel(value)]}
      </span>
    </span>
  );
}
