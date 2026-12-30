import { formatBytes } from "@/lib/format";
import { listZipEntries } from "./zip";

export type FileType = "pdf" | "docx" | "xlsx" | "eml" | "txt";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;

export const MIME_TYPES: Record<FileType, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  eml: "message/rfc822",
  txt: "text/plain",
};

/** Für das accept-Attribut der Dateiauswahl. */
export const ACCEPT = Object.entries(MIME_TYPES)
  .map(([extension, mime]) => `.${extension},${mime}`)
  .join(",");

export type FileCheck =
  | { ok: true; type: FileType; mimeType: string }
  | { ok: false; message: string };

const startsWith = (data: Uint8Array, text: string) =>
  [...text].every((char, index) => data[index] === char.charCodeAt(0));

const isOldOffice = (data: Uint8Array) =>
  data[0] === 0xd0 && data[1] === 0xcf && data[2] === 0x11 && data[3] === 0xe0;

/** Entscheidet nach Inhalt, nicht nach Dateiendung. Beides muss zusammenpassen. */
export function checkFile(fileName: string, data: Uint8Array): FileCheck {
  const reject = (message: string): FileCheck => ({ ok: false, message });
  const extension = /\.([a-z0-9]{1,5})$/i.exec(fileName)?.[1]?.toLowerCase();

  if (data.length === 0) return reject("Die Datei ist leer.");
  if (data.length > MAX_FILE_BYTES) {
    return reject(`Die Datei ist ${formatBytes(data.length)} groß. Erlaubt sind höchstens 20 MB.`);
  }
  if (!extension) return reject("Die Datei hat keine Endung. Erlaubt sind PDF, Word (.docx) und Excel (.xlsx).");
  if (extension === "doc") return reject("Das alte Word-Format .doc wird nicht unterstützt. Bitte als .docx oder PDF speichern.");
  if (extension === "xls") return reject("Das alte Excel-Format .xls wird nicht unterstützt. Bitte als .xlsx oder PDF speichern.");
  if (["docm", "xlsm", "dotm", "xltm", "xlsb"].includes(extension)) {
    return reject("Dateien mit Makros werden aus Sicherheitsgründen nicht angenommen. Bitte als .docx, .xlsx oder PDF speichern.");
  }

  if (extension === "pdf") {
    // Manche Programme schreiben ein paar Zeichen vor die Kennung.
    const head = new TextDecoder("latin1").decode(data.slice(0, 1024));
    if (!head.includes("%PDF-")) return reject("Die Datei heißt .pdf, enthält aber kein PDF.");
    return { ok: true, type: "pdf", mimeType: MIME_TYPES.pdf };
  }

  if (extension === "docx" || extension === "xlsx") {
    const label = extension === "docx" ? "Word-Dokument" : "Excel-Dokument";
    if (isOldOffice(data)) return reject("Die Datei ist mit einem Passwort geschützt oder hat ein altes Format. Bitte ohne Passwort speichern.");
    if (!startsWith(data, "PK")) return reject(`Die Datei heißt .${extension}, enthält aber kein ${label}.`);
    const required = extension === "docx" ? "word/document.xml" : "xl/workbook.xml";
    const names = listZipEntries(data);
    if (!names) return reject("Die Datei ist beschädigt und lässt sich nicht öffnen.");
    if (!names.includes(required)) return reject(`Die Datei heißt .${extension}, enthält aber kein ${label}.`);
    if (names.some((name) => /vbaProject\.bin$/i.test(name))) {
      return reject("Dateien mit Makros werden aus Sicherheitsgründen nicht angenommen.");
    }
    return { ok: true, type: extension, mimeType: MIME_TYPES[extension] };
  }

  if (extension === "eml" || extension === "txt") {
    if (data.slice(0, 4096).includes(0)) return reject("Die Datei enthält keinen lesbaren Text.");
    return { ok: true, type: extension, mimeType: MIME_TYPES[extension] };
  }

  return reject(`Dateien vom Typ .${extension} werden nicht unterstützt. Erlaubt sind PDF, Word (.docx), Excel (.xlsx) und E-Mail (.eml).`);
}

/** Dateiname für den Speicher: ohne Pfade, Steuerzeichen und Sonderzeichen. */
export function safeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const extension = /\.([a-z0-9]{1,5})$/i.exec(base)?.[1]?.toLowerCase() ?? "bin";
  const stem = base
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, 80);
  return `${stem || "dokument"}.${extension}`;
}
