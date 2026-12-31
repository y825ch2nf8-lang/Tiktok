"use client";

import { ClipboardPaste, FileUp, Plus, Sparkles } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { useWorkspace } from "@/data/workspace";
import type { Flow, Step } from "@/domain/flow";
import { documentKindLabel } from "@/domain/labels";
import type { ProjectSummary } from "@/domain/stats";
import type { DocumentKind, ProjectDocument } from "@/domain/types";
import { ACCEPT } from "@/extraction/file-check";
import { cn } from "@/lib/cn";
import { count } from "@/lib/format";
import { DocumentDialog } from "../documents/document-dialog";
import { DocumentSlots } from "../documents/document-slots";
import { loadSampleDocuments } from "../documents/sample-documents";
import { FORMATS, UploadDialog } from "../documents/upload-dialog";
import { ActionBar, StepFrame } from "../flow/step-frame";

interface Upload {
  kind: DocumentKind | null;
  files?: File[];
  text?: boolean;
}

/** Schritt 2: Angebot, Auftrag, Änderungen, Stunden und Rechnung hinzufügen. */
export function DocumentsStep({ summary, flow, onStep }: { summary: ProjectSummary; flow: Flow; onStep: (step: Step) => void }) {
  const { project, documents } = summary;
  const { readiness } = flow;
  const { mode } = useWorkspace();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [viewing, setViewing] = useState<ProjectDocument | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const empty = documents.length === 0;
  const missingKind: DocumentKind | null = readiness.gaps.length === 1 ? (readiness.gaps[0] === "baseline" ? "offer" : "invoice") : null;

  const addSamples = async () => {
    setLoadingSamples(true);
    const files = await loadSampleDocuments().catch(() => null);
    setLoadingSamples(false);
    if (files) setUpload({ kind: null, files });
    else toast.error("Die Beispieldokumente konnten nicht geladen werden. Bitte prüfen Sie die Internetverbindung und tippen Sie noch einmal.");
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const files = [...event.dataTransfer.files];
    if (files.length > 0) setUpload({ kind: null, files });
  };

  return (
    <StepFrame
      step="dokumente"
      title={readiness.ready ? "Die Dokumente sind da" : "Dokumente hinzufügen"}
      description={
        readiness.ready
          ? "Tippen Sie auf ein Dokument, um zu sehen, was daraus gelesen wurde."
          : "Wählen Sie einfach alle Dateien auf einmal aus. RechnungRadar erkennt selbst, was Angebot, Nachtrag oder Rechnung ist."
      }
      action={
        readiness.ready ? (
          <ActionBar status={`${count(documents.length, "Dokument liegt", "Dokumente liegen")} bereit.`}>
            <Button size="lg" onClick={() => onStep("pruefung")}>
              Weiter zur KI-Prüfung
            </Button>
          </ActionBar>
        ) : (
          !empty && (
            <ActionBar status={readiness.missing.join(" ")}>
              <Button size="lg" icon={<Plus className="size-5.5" aria-hidden="true" />} onClick={() => (missingKind ? setUpload({ kind: missingKind }) : input.current?.click())}>
                {missingKind ? `${documentKindLabel[missingKind]} hinzufügen` : "Dateien auswählen"}
              </Button>
            </ActionBar>
          )
        )
      }
    >
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Dateien auswählen"
        data-testid="dateien"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length > 0) setUpload({ kind: null, files });
        }}
      />
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "transition-colors",
          empty && "rounded-card border-2 border-dashed px-5 py-7 text-center",
          empty && (dragging ? "border-teal-500 bg-teal-50" : "border-line-strong bg-surface"),
        )}
      >
        {empty ? (
          <>
            <FileUp className="mx-auto size-11 text-teal-500" strokeWidth={1.5} aria-hidden="true" />
            <div className="mx-auto mt-4 grid max-w-sm gap-2.5">
              <Button size="lg" onClick={() => input.current?.click()}>
                Dateien auswählen
              </Button>
              <Button variant="secondary" icon={<ClipboardPaste className="size-5" aria-hidden="true" />} onClick={() => setUpload({ kind: null, text: true })}>
                Text einfügen
              </Button>
            </div>
            <p className="mt-3.5 text-sm text-ink-2">{FORMATS}, höchstens 20 MB je Datei</p>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:flex">
            <Button variant="secondary" className="max-sm:px-2!" icon={<Plus className="size-5" aria-hidden="true" />} onClick={() => input.current?.click()}>
              Weitere Dateien
            </Button>
            <Button variant="secondary" className="max-sm:px-2!" icon={<ClipboardPaste className="size-5" aria-hidden="true" />} onClick={() => setUpload({ kind: null, text: true })}>
              Text einfügen
            </Button>
          </div>
        )}
      </div>

      {empty && mode === "demo" && (
        <div className="flex flex-col gap-3 rounded-card bg-mint-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <p className="text-sm">
            <strong className="block text-base">Gerade nichts zur Hand?</strong>
            Probieren Sie es mit fünf erfundenen Dokumenten eines Kita-Umbaus.
          </p>
          <Button variant="secondary" icon={<Sparkles className="size-5" aria-hidden="true" />} busy={loadingSamples} onClick={() => void addSamples()}>
            Beispieldokumente nehmen
          </Button>
        </div>
      )}

      {readiness.ready &&
        readiness.hints.map((hint) => <Notice key={hint}>{hint}</Notice>)}

      <DocumentSlots documents={documents} onOpen={setViewing} onAdd={(kind) => setUpload({ kind })} />
      <p className="px-1 text-sm text-ink-2">
        {mode === "demo" ? "In der Demo bleiben Ihre Dateien in diesem Browser. Sie werden nicht hochgeladen." : "Die Dateien sehen nur Mitglieder Ihres Unternehmens."}
      </p>

      {upload && <UploadDialog projectId={project.id} existing={documents} presetKind={upload.kind} files={upload.files} startWithText={upload.text} onClose={() => setUpload(null)} />}
      {viewing && <DocumentDialog document={documents.find((document) => document.id === viewing.id) ?? viewing} onClose={() => setViewing(null)} />}
    </StepFrame>
  );
}
