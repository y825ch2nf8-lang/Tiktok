import { walkXml } from "./xml";
import { readZipTexts } from "./zip";

interface Cell {
  text: string[];
  span: number;
}

/** Liest ein Word-Teildokument: Absätze als Zeilen, Tabellenzeilen mit Tabulator zwischen den Zellen. */
function readPart(xml: string): string {
  const lines: string[] = [];
  let paragraph = "";
  let inText = false;
  /** Word legt Textfelder doppelt ab (neu und als Ersatz für alte Versionen). */
  let fallbackDepth = 0;
  const rows: Cell[][] = [];

  const endParagraph = () => {
    const text = paragraph.replace(/[ \u00a0]+/g, " ").trim();
    paragraph = "";
    const cell = rows.at(-1)?.at(-1);
    if (cell) {
      if (text) cell.text.push(text);
    } else {
      lines.push(text);
    }
  };

  walkXml(xml, {
    open(name, attributes) {
      if (name === "Fallback") fallbackDepth += 1;
      if (fallbackDepth > 0) return;
      if (name === "t") inText = true;
      else if (name === "tab") paragraph += "   ";
      else if (name === "br" || name === "cr") paragraph += " ";
      else if (name === "noBreakHyphen") paragraph += "-";
      else if (name === "tr") rows.push([]);
      else if (name === "tc") rows.at(-1)?.push({ text: [], span: 1 });
      else if (name === "gridSpan") {
        const cell = rows.at(-1)?.at(-1);
        if (cell) cell.span = Math.min(Number(attributes.val) || 1, 50);
      }
    },
    close(name) {
      if (name === "Fallback") {
        fallbackDepth -= 1;
        return;
      }
      if (fallbackDepth > 0) return;
      if (name === "t") inText = false;
      else if (name === "p") endParagraph();
      else if (name === "tr") {
        const row = rows.pop() ?? [];
        const cells = row.flatMap((cell) => [cell.text.join(" "), ...Array<string>(cell.span - 1).fill("")]);
        const text = cells.join("\t").replace(/\t+$/, "");
        const outer = rows.at(-1)?.at(-1);
        if (outer) outer.text.push(text.replace(/\t/g, " "));
        else lines.push(text);
      } else if (name === "tbl" && rows.length === 0) lines.push("");
    },
    text(value) {
      if (inText && fallbackDepth === 0) paragraph += value;
    },
  });
  return lines.join("\n");
}

export function readDocx(data: Uint8Array): string {
  const parts = readZipTexts(data, (name) => /^word\/(?:document|header\d*|footer\d*)\.xml$/.test(name));
  const pick = (pattern: RegExp) =>
    [...parts].filter(([name]) => pattern.test(name)).map(([, xml]) => readPart(xml));
  // Kopfzeilen zuerst: Dort stehen oft Belegnummer und Absender.
  return [...new Set(pick(/header/)), ...pick(/document/), ...new Set(pick(/footer/))]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
