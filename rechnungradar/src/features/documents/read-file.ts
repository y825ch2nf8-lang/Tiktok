import { classifyDocument, extractFacts } from "@/analysis/facts";
import type { DocumentInput } from "@/data/repository";
import type { DocumentKind, Id } from "@/domain/types";
import { formatBytes } from "@/lib/format";
import { MAX_FILE_BYTES, MIME_TYPES } from "@/extraction/file-check";

/** Dokument, das ausgelesen, aber noch nicht gespeichert ist. */
export type DraftDocument = Omit<DocumentInput, "projectId">;

export type ReadResult = { ok: true; draft: DraftDocument } | { ok: false; message: string };

/** Liest eine Datei auf dem Gerät aus. Abgelehnte Dateien werden nie hochgeladen. */
export async function readFile(file: File, presetKind: DocumentKind | null): Promise<ReadResult> {
  if (file.size > MAX_FILE_BYTES) return { ok: false, message: `Die Datei ist ${formatBytes(file.size)} groß. Erlaubt sind höchstens 20 MB.` };
  let data: Uint8Array;
  try {
    data = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, message: "Die Datei konnte nicht geöffnet werden. Liegt sie noch in der Cloud? Dann bitte zuerst laden." };
  }
  // Erst bei Bedarf laden: Der PDF-Leser ist groß.
  const extraction = await import("@/extraction").catch(() => null);
  if (!extraction) return { ok: false, message: "Das Programmteil zum Lesen von Dateien konnte nicht geladen werden. Bitte prüfen Sie die Internetverbindung und laden Sie die Seite neu." };
  const result = await extraction.extractDocument({ name: file.name, data });
  if (result.status === "failed") return { ok: false, message: result.note ?? "Die Datei konnte nicht gelesen werden." };

  const extension = (file.name.split(".").pop() ?? "").toLowerCase() as keyof typeof MIME_TYPES;
  const kind = presetKind ?? classifyDocument(file.name, result.text);
  const mimeType = MIME_TYPES[extension];
  return {
    ok: true,
    draft: {
      kind, fileName: file.name, mimeType, sizeBytes: data.length, file: new Blob([data as BlobPart], { type: mimeType }),
      text: result.text, extractionStatus: result.status, extractionNote: result.note, facts: extractFacts(kind, result.text),
    },
  };
}

/** Eingefügter Text, zum Beispiel eine E-Mail vom Handy. */
export function draftFromText(title: string, text: string, presetKind: DocumentKind | null): DraftDocument {
  const clean = text.replace(/\r\n?/g, "\n").trim();
  const kind = presetKind ?? classifyDocument(title, clean);
  return {
    kind, fileName: title.trim(), mimeType: "text/plain", sizeBytes: new TextEncoder().encode(clean).length, file: null,
    text: clean, extractionStatus: "done", extractionNote: null, facts: extractFacts(kind, clean),
  };
}

export const withKind = (draft: DraftDocument, kind: DocumentKind): DraftDocument => ({ ...draft, kind, facts: extractFacts(kind, draft.text) });

export const toInput = (draft: DraftDocument, projectId: Id): DocumentInput => ({ ...draft, projectId });
