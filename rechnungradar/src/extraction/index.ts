import type { ExtractionStatus } from "@/domain/types";
import { count } from "@/lib/format";
import { checkFile } from "./file-check";
import { UnpackedTooLargeError } from "./zip";

/** Obergrenze für gespeicherten Text. Das sind mehrere hundert Seiten. */
export const MAX_TEXT_LENGTH = 400_000;

export interface ExtractionResult {
  status: ExtractionStatus;
  text: string;
  /** Hinweis in verständlichem Deutsch, null wenn alles glatt lief. */
  note: string | null;
}

class ReaderMissingError extends Error {}

/** Die Leser werden erst bei Bedarf geladen. Fehlt dann das Netz, ist nicht die Datei schuld. */
async function load<T>(reader: Promise<T>): Promise<T> {
  try {
    return await reader;
  } catch {
    throw new ReaderMissingError();
  }
}

function decodeText(data: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder("windows-1252").decode(data);
  }
}

async function readEmail(data: Uint8Array): Promise<string> {
  const { default: PostalMime } = await load(import("postal-mime"));
  const mail = await PostalMime.parse(data);
  const person = (address?: { name?: string; address?: string }) =>
    [address?.name, address?.address ? `<${address.address}>` : ""].filter(Boolean).join(" ");
  const body = mail.text ?? (mail.html ?? "").replace(/<(?:br|\/p|\/div|\/tr)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ");
  const date = mail.date ? new Date(mail.date) : null;
  return [
    `Von: ${person(mail.from)}`,
    `An: ${(mail.to ?? []).map((entry) => person(entry)).join(", ")}`,
    date && !Number.isNaN(date.getTime())
      ? `Datum: ${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`
      : "",
    `Betreff: ${mail.subject ?? ""}`,
    "",
    body.trim(),
  ]
    .filter((line, index) => line !== "" || index === 4)
    .join("\n");
}

/** Prüft eine Datei und liest ihren Text aus. Wirft nie, sondern erklärt, was nicht ging. */
export async function extractDocument(file: { name: string; data: Uint8Array }): Promise<ExtractionResult> {
  const failed = (note: string): ExtractionResult => ({ status: "failed", text: "", note });
  const check = checkFile(file.name, file.data);
  if (!check.ok) return failed(check.message);

  let text = "";
  const notes: string[] = [];
  try {
    if (check.type === "pdf") {
      const { readPdf, loadPdfReader, PdfPasswordError } = await load(import("./pdf"));
      await load(loadPdfReader());
      try {
        const result = await readPdf(file.data);
        text = result.text;
        if (result.readPages < result.pages) notes.push(`Nur die ersten ${result.readPages} von ${result.pages} Seiten wurden gelesen.`);
      } catch (error) {
        if (error instanceof PdfPasswordError) return failed("Das PDF ist mit einem Passwort geschützt. Bitte ohne Passwort speichern und erneut hochladen.");
        throw error;
      }
      if (text.replace(/\s/g, "").length < 20) {
        return {
          status: "no_text",
          text: "",
          note: "Das PDF ist ein Scan ohne lesbaren Text. Sie können den Text von Hand ergänzen oder ein PDF mit Text hochladen.",
        };
      }
    } else if (check.type === "docx") {
      const { readDocx } = await load(import("./docx"));
      text = readDocx(file.data);
    } else if (check.type === "xlsx") {
      const { readXlsx } = await load(import("./xlsx"));
      const result = readXlsx(file.data);
      text = result.text;
      if (result.hiddenSheets > 0) {
        notes.push(`${count(result.hiddenSheets, "ausgeblendetes Tabellenblatt wurde", "ausgeblendete Tabellenblätter wurden")} nicht gelesen.`);
      }
    } else if (check.type === "eml") {
      text = await readEmail(file.data);
    } else {
      text = decodeText(file.data);
    }
  } catch (error) {
    if (error instanceof UnpackedTooLargeError) return failed(error.message);
    if (error instanceof ReaderMissingError) return failed("Das Programmteil zum Lesen dieser Datei konnte nicht geladen werden. Bitte prüfen Sie die Internetverbindung und wählen Sie die Datei noch einmal aus.");
    return failed("Die Datei ist beschädigt und lässt sich nicht lesen. Bitte öffnen und neu speichern.");
  }

  // Steuerzeichen stören Anzeige und Datenbank (Postgres lehnt \u0000 ab).
  text = text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (!text) return { status: "no_text", text: "", note: "In der Datei wurde kein Text gefunden." };
  if (text.length > MAX_TEXT_LENGTH) {
    text = text.slice(0, MAX_TEXT_LENGTH);
    notes.push("Der Text war sehr lang und wurde gekürzt.");
  }
  return { status: "done", text, note: notes.join(" ") || null };
}
