import type { TextItem } from "pdfjs-dist/types/src/display/api";

export const MAX_PDF_PAGES = 200;

export class PdfPasswordError extends Error {}

interface Piece {
  text: string;
  x: number;
  end: number;
  y: number;
  size: number;
}

/** Ein PDF kennt keine Zeilen, nur Textstücke mit Koordinaten. Hier entstehen daraus wieder Zeilen. */
function toLines(pieces: Piece[]): string[] {
  const rows: Array<{ y: number; size: number; pieces: Piece[] }> = [];
  for (const piece of pieces) {
    const row = rows.find((candidate) => Math.abs(candidate.y - piece.y) <= Math.max(candidate.size, piece.size) * 0.4);
    if (row) row.pieces.push(piece);
    else rows.push({ y: piece.y, size: piece.size, pieces: [piece] });
  }
  rows.sort((a, b) => b.y - a.y);

  const lines: string[] = [];
  let previous: { y: number; size: number } | null = null;
  for (const row of rows) {
    // Größerer Abstand bedeutet neuer Absatz.
    if (previous && previous.y - row.y > Math.max(previous.size, row.size) * 2.7) lines.push("");
    previous = row;

    row.pieces.sort((a, b) => a.x - b.x);
    let line = "";
    let end: number | null = null;
    for (const piece of row.pieces) {
      if (end !== null) {
        const gap = piece.x - end;
        // Drei Leerzeichen stehen für einen Spaltenabstand.
        if (gap > piece.size * 0.9) line += "   ";
        else if (gap > piece.size * 0.12 && !line.endsWith(" ") && !piece.text.startsWith(" ")) line += " ";
      }
      line += piece.text;
      end = piece.end;
    }
    lines.push(line.replace(/\u00a0/g, " ").trimEnd());
  }
  return lines;
}

/** pdf.js ist groß und wird darum erst mit dem ersten PDF geladen. */
export const loadPdfReader = () =>
  Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    // Direkt eingebunden statt als eigene Datei: läuft so in Browser, Node und Vorschau gleich.
    // @ts-expect-error pdf.js liefert für den Worker keine Typen mit.
    import("pdfjs-dist/legacy/build/pdf.worker.mjs"),
  ]);

export async function readPdf(data: Uint8Array): Promise<{ text: string; pages: number; readPages: number }> {
  const [pdfjs, worker] = await loadPdfReader();
  (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;

  const task = pdfjs.getDocument({
    // pdf.js übernimmt den Speicher. Mit einer Kopie bleibt das Original für den Upload erhalten.
    data: data.slice(),
    disableFontFace: true,
    useSystemFonts: false,
    verbosity: 0,
  });
  try {
    const document = await task.promise;
    const readPages = Math.min(document.numPages, MAX_PDF_PAGES);
    const pages: string[] = [];
    for (let number = 1; number <= readPages; number += 1) {
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const pieces = content.items
        .filter((item): item is TextItem => "str" in item && item.str.trim() !== "")
        .map((item) => {
          const [, , c = 0, d = 0, x = 0, y = 0] = item.transform as number[];
          return { text: item.str, x, end: x + item.width, y, size: Math.hypot(c, d) || item.height || 10 };
        });
      pages.push(toLines(pieces).join("\n"));
      page.cleanup();
    }
    return { text: pages.join("\n\n").trim(), pages: document.numPages, readPages };
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") throw new PdfPasswordError();
    throw error;
  } finally {
    await task.destroy();
  }
}
