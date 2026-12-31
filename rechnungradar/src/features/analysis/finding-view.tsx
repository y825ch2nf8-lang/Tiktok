"use client";

import { ChevronDown, ChevronRight, FileX2, ListPlus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { confidenceLabel, confidenceLevel } from "@/domain/confidence";
import { documentTitle } from "@/domain/document-title";
import { engineLabel } from "@/domain/labels";
import type { Evidence, Finding, ProjectDocument } from "@/domain/types";
import { formatEuro } from "@/lib/format";
import { DocumentDialog } from "../documents/document-dialog";
import { DocumentIcon } from "../documents/document-parts";
import { TaskDialog } from "../tasks/task-dialog";
import { DecisionButtons, DecisionFields, DecisionSummary, useDecisionForm } from "./decision";

/**
 * Ein Hinweis mit den fünf Antworten und der Entscheidung. Wo beides steht, bestimmt der Rahmen:
 * im Projekt eine Karte mit fester Leiste, in der Hinweisliste ein Fenster.
 */
export function FindingView(props: {
  finding: Finding;
  documents: ProjectDocument[];
  onDecided: (finding: Finding) => void;
  children: (parts: { answers: ReactNode; decision: ReactNode; deciding: boolean }) => ReactNode;
}) {
  return <View key={`${props.finding.id}-${props.finding.status}`} {...props} />;
}

function View({ finding, documents, onDecided, children }: Parameters<typeof FindingView>[0]) {
  const [opened, setOpened] = useState<{ document: ProjectDocument; quote: string } | null>(null);
  const [addingTask, setAddingTask] = useState(false);
  const [changing, setChanging] = useState(false);
  const form = useDecisionForm(finding, (decided) => {
    setChanging(false);
    onDecided(decided);
  });
  const deciding = finding.status === "open" || changing;
  const overbilled = finding.direction === "overbilled";

  const answers = (
    <>
      <dl className="space-y-5">
        <Answer question="Was wurde gefunden?">{finding.whatFound}</Answer>
        <Answer question="In welchem Dokument steht es?">
          <EvidenceList finding={finding} documents={documents} onOpen={(document, quote) => setOpened({ document, quote })} />
        </Answer>
        <Answer question="Warum ist es auffällig?">{finding.whyNotable}</Answer>
        <Answer question="Welcher Betrag könnte betroffen sein?">
          <span className="tabular block font-bold">{finding.amount === null ? "Noch nicht bezifferbar" : `${formatEuro(Math.abs(finding.amount))} netto`}</span>
          {overbilled && <span className="block font-semibold text-amber-700">Möglicherweise wurde zu viel berechnet. Das wäre eine Korrektur zugunsten des Kunden.</span>}
          {finding.amountBasis && <span className="block text-ink-2">{finding.amountBasis}</span>}
        </Answer>
        <Answer question="Wie sicher ist die Einschätzung?">
          <Confidence value={finding.confidence} />
          <span className="mt-1 block text-ink-2">
            {finding.confidenceReason} Gefunden von: {engineLabel[finding.engine]}.
          </span>
        </Answer>
        {!deciding && finding.decisionNote && (
          <Answer question="Ihre Notiz">
            <span className="whitespace-pre-wrap">{finding.decisionNote}</span>
          </Answer>
        )}
      </dl>

      <div className="mt-5 border-t border-line pt-3">
        <div className="-mx-3 flex flex-wrap">
          {deciding && !form.open && (
            <Button variant="quiet" size="sm" className="px-3!" icon={<ChevronDown className="size-5" aria-hidden="true" />} onClick={() => form.setOpen(true)}>
              Betrag oder Notiz anpassen
            </Button>
          )}
          <Button variant="quiet" size="sm" className="px-3!" icon={<ListPlus className="size-5" aria-hidden="true" />} onClick={() => setAddingTask(true)}>
            Aufgabe daraus machen
          </Button>
        </div>
        {deciding && form.open && (
          <div className="mt-3">
            <DecisionFields form={form} finding={finding} />
          </div>
        )}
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
    </>
  );

  const decision = deciding ? (
    <div className="w-full">
      <p className="mb-2 flex items-baseline justify-between gap-3">
        <span className="font-bold max-sm:text-sm">{overbilled ? "Wurde hier zu viel berechnet?" : "Gehört das auf die Rechnung?"}</span>
        {changing ? (
          <button type="button" onClick={() => setChanging(false)} disabled={form.busy} className="text-sm font-semibold text-teal-700 underline underline-offset-3">
            Nicht ändern
          </button>
        ) : (
          form.amountLabel && <span className="tabular shrink-0 font-bold max-sm:text-sm">{form.amountLabel}</span>
        )}
      </p>
      <DecisionButtons form={form} current={changing ? finding.status : undefined} />
    </div>
  ) : (
    <DecisionSummary finding={finding} onChange={() => setChanging(true)} />
  );

  return children({ answers, decision, deciding });
}

function Answer({ question, children }: { question: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-ink-2">{question}</dt>
      <dd className="mt-0.5 max-w-[68ch] break-words">{children}</dd>
    </div>
  );
}

/** Belegstellen, und darunter die Rechnung, auf der die Leistung fehlt. So sieht man die Lücke auf einen Blick. */
function EvidenceList({ finding, documents, onOpen }: { finding: Finding; documents: ProjectDocument[]; onOpen: (document: ProjectDocument, quote: string) => void }) {
  const find = (id: string) => documents.find((document) => document.id === id) ?? null;
  const quotesInvoice = finding.evidence.some((evidence) => find(evidence.documentId)?.kind === "invoice");
  const isMissing = (finding.category === "unbilled_extra" || finding.category === "missing_position") && finding.direction !== "overbilled" && !quotesInvoice;
  const invoices = isMissing ? documents.filter((document) => document.kind === "invoice") : [];
  if (finding.evidence.length === 0) return "Zu diesem Hinweis gibt es keine Fundstelle.";
  return (
    <ul className="mt-1.5 space-y-2">
      {finding.evidence.map((evidence, index) => (
        <EvidenceItem key={`${evidence.documentId}-${index}`} evidence={evidence} document={find(evidence.documentId)} onOpen={onOpen} />
      ))}
      {invoices.map((invoice) => (
        <li key={invoice.id} className="flex items-center gap-2.5 rounded-inner border-2 border-dashed border-amber-500/50 px-3.5 py-2.5">
          <FileX2 className="size-5.5 shrink-0 text-amber-700" strokeWidth={1.8} aria-hidden="true" />
          <span className="min-w-0">
            <span className="block font-semibold break-words">{documentTitle(invoice)}</span>
            <span className="block text-sm font-semibold text-amber-700">Dort nicht gefunden</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function EvidenceItem({ evidence, document, onOpen }: { evidence: Evidence; document: ProjectDocument | null; onOpen: (document: ProjectDocument, quote: string) => void }) {
  const quote = (
    <blockquote className="mt-1 text-sm leading-relaxed whitespace-pre-line">
      <q className="marker">{evidence.quote}</q>
    </blockquote>
  );
  return (
    <li>
      {document ? (
        <button
          type="button"
          onClick={() => onOpen(document, evidence.quote)}
          className="group block w-full rounded-inner border border-line bg-sunken px-3.5 py-2.5 text-left transition-colors hover:border-teal-500"
        >
          <span className="flex min-h-6 items-center gap-2.5 font-semibold">
            <DocumentIcon fileName={document.fileName} className="size-5.5" />
            <span className="min-w-0 flex-1 break-words">{documentTitle(document)}</span>
            <ChevronRight className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
          {quote}
        </button>
      ) : (
        <div className="rounded-inner border border-line px-3.5 py-2.5">
          <p className="text-ink-2">Das Dokument wurde inzwischen gelöscht.</p>
          {quote}
        </div>
      )}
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
