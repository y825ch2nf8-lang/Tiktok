"use client";

import { Download, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { extractFacts } from "@/analysis/facts";
import { locateQuote } from "@/analysis/quotes";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Notice, Skeleton } from "@/components/ui/feedback";
import { Field, Textarea } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { useToast } from "@/components/ui/toast";
import { useAction, useDocumentText, useFindings, useProjects } from "@/data/queries";
import { errorMessage, type DocumentChange } from "@/data/repository";
import { useWorkspace } from "@/data/workspace";
import type { DocumentKind, ProjectDocument } from "@/domain/types";
import { count, formatBytes, formatDate } from "@/lib/format";
import { saveFile } from "@/lib/save-file";
import { factsLine, KindSelect } from "./document-parts";

/** Ausgelesener Text eines Dokuments, auf Wunsch mit markierter Fundstelle. */
export function DocumentDialog({ document, quote, onClose }: { document: ProjectDocument; quote?: string | null; onClose: () => void }) {
  const { repository, user, canManage } = useWorkspace();
  const toast = useToast();
  const text = useDocumentText(document.id);
  const findings = useFindings();
  const project = useProjects().data?.find((entry) => entry.id === document.projectId);
  const [draft, setDraft] = useState<string | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const change = useAction((repo, input: DocumentChange) => repo.updateDocument(document.id, input), ["documents"]);
  const remove = useAction((repo, _: void) => repo.deleteDocument(document.id), ["documents", "findings"]);
  const mayDelete = canManage || document.uploadedBy === user.id || project?.createdBy === user.id;
  const affected = findings.data?.filter((finding) => finding.status === "open" && finding.evidence.some((entry) => entry.documentId === document.id)).length ?? 0;

  const setKind = async (kind: DocumentKind) => {
    if (text.data === undefined) return;
    try {
      await change.mutateAsync({ kind, facts: extractFacts(kind, text.data) });
      toast.success("Art geändert. Bitte danach erneut prüfen.");
    } catch {
      // Die Meldung erscheint als Hinweis am Rand.
    }
  };

  const saveText = async () => {
    if (draft === null) return;
    try {
      await change.mutateAsync({ kind: document.kind, text: draft.trim(), facts: extractFacts(document.kind, draft) });
      await text.refetch();
      setDraft(null);
      toast.success("Text gespeichert. Bitte danach erneut prüfen.");
    } catch {
      // Die Meldung erscheint als Hinweis am Rand.
    }
  };

  const openFile = async () => {
    setLoadingFile(true);
    try {
      await saveFile(await repository.getDocumentFile(document.id), document.fileName);
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
    setLoadingFile(false);
  };

  return (
    <>
      <Dialog
        open={!confirming}
        onOpenChange={(open) => !open && onClose()}
        title={document.fileName}
        description={`${factsLine(document.facts) || (document.hasFile ? formatBytes(document.sizeBytes) : "Eingefügter Text")}. Hinzugefügt am ${formatDate(document.createdAt)}.`}
        size="lg"
        dismissable={!change.isPending}
        footer={
          draft !== null ? (
            <>
              <Button variant="secondary" onClick={() => setDraft(null)} disabled={change.isPending}>
                Verwerfen
              </Button>
              <Button onClick={() => void saveText()} busy={change.isPending}>
                Text speichern
              </Button>
            </>
          ) : undefined
        }
      >
        {draft !== null ? (
          <Field label="Ausgelesener Text" hint="Eine Position pro Zeile, Spalten mit mindestens zwei Leerzeichen trennen. Das Original bleibt unverändert.">
            {(props) => <Textarea {...props} rows={16} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={400_000} />}
          </Field>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-end gap-2.5">
              <Field label="Art des Dokuments" className="w-full sm:w-60">
                {({ id }) => <KindSelect id={id} value={document.kind} onChange={(kind) => void setKind(kind)} />}
              </Field>
              {document.hasFile && (
                <Button variant="secondary" icon={<Download className="size-4.5" aria-hidden="true" />} onClick={() => void openFile()} busy={loadingFile}>
                  Original
                </Button>
              )}
              <Button
                variant="secondary"
                icon={<Pencil className="size-4.5" aria-hidden="true" />}
                onClick={() => setDraft(text.data ?? "")}
                disabled={text.data === undefined}
              >
                Text bearbeiten
              </Button>
              {mayDelete && (
                <Button variant="quiet" icon={<Trash2 className="size-4.5" aria-hidden="true" />} onClick={() => setConfirming(true)}>
                  Löschen
                </Button>
              )}
            </div>
            {document.extractionNote && (
              <Notice tone="warning" className="mb-4">
                {document.extractionNote}
              </Notice>
            )}
            {text.isError ? (
              <LoadError error={text.error} onRetry={() => void text.refetch()} />
            ) : text.data === undefined ? (
              <Skeleton className="h-64 w-full" />
            ) : text.data === "" ? (
              <Notice tone="warning" title="Kein Text vorhanden">
                Ohne Text kann dieses Dokument nicht geprüft werden. Tippen Sie auf „Text bearbeiten“, um die wichtigsten Zeilen von Hand einzutragen.
              </Notice>
            ) : (
              <TextView text={text.data} quote={quote ?? null} />
            )}
          </>
        )}
      </Dialog>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Dokument löschen?"
        confirmLabel="Dokument löschen"
        busy={remove.isPending}
        onConfirm={async () => {
          try {
            await remove.mutateAsync();
            toast.success("Dokument gelöscht");
            onClose();
          } catch {
            setConfirming(false);
          }
        }}
      >
        <p>
          <strong className="text-ink">{document.fileName}</strong> wird endgültig gelöscht.
          {affected > 0 && ` ${count(affected, "offener Hinweis", "offene Hinweise")} aus diesem Dokument ${affected === 1 ? "verschwindet" : "verschwinden"} ebenfalls.`} Bereits
          entschiedene Hinweise bleiben erhalten.
        </p>
      </ConfirmDialog>
    </>
  );
}

function TextView({ text, quote }: { text: string; quote: string | null }) {
  const mark = useRef<HTMLElement>(null);
  const range = quote ? locateQuote(text, quote) : null;
  useEffect(() => {
    // Erst nach dem Öffnen des Fensters, sonst springt die Seite dahinter mit.
    const timer = window.setTimeout(() => mark.current?.scrollIntoView({ block: "center" }), 60);
    return () => window.clearTimeout(timer);
  }, [quote]);
  return (
    <>
      {quote && !range && (
        <Notice tone="warning" className="mb-3">
          Die Fundstelle steht nicht mehr wörtlich im Text. Vielleicht wurde er nach der Prüfung geändert.
        </Notice>
      )}
      <div className="rounded-inner border border-line bg-sunken px-4 py-3.5 text-sm leading-relaxed break-words whitespace-pre-wrap">
        {range ? (
          <>
            {text.slice(0, range.start)}
            <mark ref={mark} className="marker font-semibold">
              {text.slice(range.start, range.end)}
            </mark>
            {text.slice(range.end)}
          </>
        ) : (
          text
        )}
      </div>
    </>
  );
}
