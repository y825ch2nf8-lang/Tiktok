"use client";

import { ClipboardPaste, FileUp, RotateCcw, Trash2 } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog, DialogCancel } from "@/components/ui/dialog";
import { Notice, Spinner } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useAction } from "@/data/queries";
import { errorMessage } from "@/data/repository";
import { documentKindLabel } from "@/domain/labels";
import type { DocumentKind, Id, ProjectDocument } from "@/domain/types";
import { ACCEPT } from "@/extraction/file-check";
import { cn } from "@/lib/cn";
import { count } from "@/lib/format";
import { newId } from "@/lib/id";
import { DocumentIcon, factsLine, KindSelect } from "./document-parts";
import { draftFromText, readFile, toInput, withKind, type DraftDocument } from "./read-file";

interface Item {
  id: string;
  name: string;
  state: "reading" | "rejected" | "ready" | "saving" | "failed";
  draft: DraftDocument | null;
  message: string | null;
}

interface Props {
  projectId: Id;
  existing: ProjectDocument[];
  /** Vorauswahl, wenn in der Belegkette auf ein fehlendes Glied getippt wurde. */
  presetKind: DocumentKind | null;
  onClose: () => void;
}

/** Dateien auswählen, auslesen lassen, Art prüfen, speichern. Gespeichert wird erst nach Bestätigung. */
export function UploadDialog({ projectId, existing, presetKind, onClose }: Props) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const [pasting, setPasting] = useState(false);
  const save = useAction((repository, draft: DraftDocument, companyId) => repository.addDocument(companyId, toInput(draft, projectId)), ["documents"], { silent: true });

  const patch = (id: string, change: Partial<Item>) => setItems((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));
  const remove = (id: string) => setItems((current) => current.filter((item) => item.id !== id));

  const addFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const added = files.map((file) => ({ file, item: { id: newId(), name: file.name, state: "reading", draft: null, message: null } satisfies Item }));
    setItems((current) => [...current, ...added.map(({ item }) => item)]);
    // Nacheinander, damit große PDFs ein Handy nicht überfordern.
    for (const { file, item } of added) {
      const result = await readFile(file, presetKind);
      patch(item.id, result.ok ? { state: "ready", draft: result.draft, message: result.draft.extractionNote } : { state: "rejected", message: result.message });
    }
  };

  const saveAll = async () => {
    let saved = 0;
    for (const item of items) {
      if (!item.draft || (item.state !== "ready" && item.state !== "failed")) continue;
      patch(item.id, { state: "saving", message: null });
      try {
        await save.mutateAsync(item.draft);
        remove(item.id);
        saved += 1;
      } catch (cause) {
        patch(item.id, { state: "failed", message: errorMessage(cause) });
      }
    }
    if (saved > 0) toast.success(`${count(saved, "Dokument", "Dokumente")} gespeichert`);
    setItems((current) => {
      // Nur schließen, wenn nichts mehr offen ist. Abgelehnte Dateien soll man noch lesen können.
      if (current.length === 0) window.setTimeout(onClose, 0);
      return current;
    });
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void addFiles([...event.dataTransfer.files]);
  };

  const pending = items.filter((item) => item.state === "ready" || item.state === "failed").length;
  const busy = items.some((item) => item.state === "saving");
  const reading = items.some((item) => item.state === "reading");

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={presetKind ? `${documentKindLabel[presetKind]} hinzufügen` : "Dokumente hinzufügen"}
      description="PDF, Word (.docx), Excel (.xlsx), E-Mail (.eml) oder Text, höchstens 20 MB je Datei."
      size="lg"
      dismissable={!busy}
      footer={
        items.length > 0 && !pasting ? (
          <>
            <DialogCancel onClick={onClose} disabled={busy} />
            <Button onClick={() => void saveAll()} busy={busy} disabled={pending === 0 || reading}>
              {pending === 0 && !busy ? "Speichern" : `${count(Math.max(pending, busy ? 1 : 0), "Dokument", "Dokumente")} speichern`}
            </Button>
          </>
        ) : undefined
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
          void addFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      {pasting ? (
        <PasteForm
          presetKind={presetKind}
          onCancel={() => setPasting(false)}
          onAdd={(draft) => {
            setItems((current) => [...current, { id: newId(), name: draft.fileName, state: "ready", draft, message: null }]);
            setPasting(false);
          }}
        />
      ) : (
        <>
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              "flex flex-col items-center gap-3 rounded-inner border-2 border-dashed px-4 text-center transition-colors",
              items.length > 0 ? "py-4" : "py-8",
              dragging ? "border-teal-500 bg-teal-50" : "border-line-strong bg-sunken",
            )}
          >
            {items.length === 0 && <FileUp className="size-9 text-teal-500" strokeWidth={1.5} aria-hidden="true" />}
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button variant={items.length > 0 ? "secondary" : "primary"} size={items.length > 0 ? "sm" : "md"} onClick={() => input.current?.click()} disabled={busy}>
                {items.length > 0 ? "Weitere Dateien" : "Dateien auswählen"}
              </Button>
              <Button
                variant="secondary"
                size={items.length > 0 ? "sm" : "md"}
                icon={<ClipboardPaste className="size-4.5" aria-hidden="true" />}
                onClick={() => setPasting(true)}
                disabled={busy}
              >
                Text einfügen
              </Button>
            </div>
            {items.length === 0 && <p className="text-sm text-ink-2 max-sm:hidden">Oder Dateien hierher ziehen</p>}
          </div>

          {items.length > 0 && (
            <ul className="mt-4 space-y-2.5">
              {items.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  duplicate={existing.some((document) => document.fileName === item.name && document.sizeBytes === item.draft?.sizeBytes)}
                  onKind={(kind) => item.draft && patch(item.id, { draft: withKind(item.draft, kind) })}
                  onRemove={() => remove(item.id)}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </Dialog>
  );
}

function ItemRow({ item, duplicate, onKind, onRemove }: { item: Item; duplicate: boolean; onKind: (kind: DocumentKind) => void; onRemove: () => void }) {
  const { draft, state } = item;
  const facts = draft ? factsLine(draft.facts) : "";
  return (
    <li className="rounded-inner border border-line px-3.5 py-3">
      <div className="flex items-start gap-3">
        <DocumentIcon fileName={item.name} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">{item.name}</p>
          <p className="text-sm text-ink-2" role="status">
            {state === "reading" && "Wird ausgelesen"}
            {state === "saving" && "Wird gespeichert"}
            {(state === "ready" || state === "failed") && (facts || (draft?.extractionStatus === "done" ? "Text gelesen" : ""))}
          </p>
        </div>
        {state === "reading" || state === "saving" ? (
          <Spinner className="m-3 size-5 text-teal-700" />
        ) : (
          <IconButton label={`${item.name} entfernen`} onClick={onRemove} className="-mt-1.5 -mr-1.5">
            <Trash2 className="size-5" aria-hidden="true" />
          </IconButton>
        )}
      </div>
      {draft && state !== "saving" && (
        <div className="mt-2.5 sm:ml-9 sm:max-w-64">
          <KindSelect label={`Art von ${item.name}`} value={draft.kind} onChange={onKind} />
        </div>
      )}
      {duplicate && state === "ready" && <p className="mt-2 text-sm text-amber-700 sm:ml-9">Diese Datei gibt es in diesem Projekt schon.</p>}
      {item.message && (
        <Notice tone={state === "rejected" || state === "failed" ? "error" : "warning"} className="mt-2.5">
          {item.message}
          {state === "failed" && (
            <span className="mt-1 flex items-center gap-1.5 font-semibold">
              <RotateCcw className="size-4" aria-hidden="true" /> Mit „Speichern“ erneut versuchen
            </span>
          )}
        </Notice>
      )}
    </li>
  );
}

function PasteForm({ presetKind, onAdd, onCancel }: { presetKind: DocumentKind | null; onAdd: (draft: DraftDocument) => void; onCancel: () => void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<{ title?: string; text?: string }>({});

  const add = () => {
    const problems = {
      ...(title.trim() ? {} : { title: "Bitte einen Namen eingeben, zum Beispiel „E-Mail vom 02.10.“" }),
      ...(text.trim().length >= 10 ? {} : { text: "Bitte den Text einfügen." }),
    };
    setError(problems);
    if (Object.keys(problems).length === 0) onAdd(draftFromText(title, text, presetKind));
  };

  return (
    <div className="space-y-4">
      <Field label="Name" error={error.title}>
        {(props) => <Input {...props} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="E-Mail vom 02.10." />}
      </Field>
      <Field label="Text" hint="Zum Beispiel eine E-Mail oder eine Nachricht des Kunden, komplett kopiert." error={error.text}>
        {(props) => <Textarea {...props} rows={9} value={text} onChange={(event) => setText(event.target.value)} maxLength={400_000} />}
      </Field>
      <div className="flex flex-wrap gap-2.5">
        <Button onClick={add}>Text übernehmen</Button>
        <Button variant="secondary" onClick={onCancel}>
          Zurück
        </Button>
      </div>
    </div>
  );
}
