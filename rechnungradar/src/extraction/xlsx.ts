import { walkXml } from "./xml";
import { readZipTexts } from "./zip";

const MAX_ROWS = 20_000;

/** „AB12“ → Spalte 27 (ab 0 gezählt) */
function columnIndex(reference: string): number {
  let index = 0;
  for (const char of /^[A-Z]+/.exec(reference)?.[0] ?? "A") index = index * 26 + char.charCodeAt(0) - 64;
  return index - 1;
}

type CellFormat = "number" | "date" | "time" | "percent";

function formatFromCode(code: string): CellFormat {
  const plain = code.replace(/"[^"]*"|\\.|\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, "").toLowerCase();
  if (plain.includes("%")) return "percent";
  if (/[dy]/.test(plain) || /m{3,}/.test(plain)) return "date";
  if (/h|\[m|s{1,2}\b/.test(plain)) return "time";
  return "number";
}

function builtInFormat(id: number): CellFormat {
  if (id === 9 || id === 10) return "percent";
  if ((id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 36) || (id >= 50 && id <= 58)) return "date";
  if ((id >= 18 && id <= 21) || (id >= 45 && id <= 47)) return "time";
  return "number";
}

function readStyles(xml: string | undefined): CellFormat[] {
  if (!xml) return [];
  const custom = new Map<number, string>();
  const formats: CellFormat[] = [];
  let inCellFormats = false;
  walkXml(xml, {
    open(name, attributes) {
      if (name === "numFmt") custom.set(Number(attributes.numFmtId), attributes.formatCode ?? "");
      else if (name === "cellXfs") inCellFormats = true;
      else if (name === "xf" && inCellFormats) {
        const id = Number(attributes.numFmtId ?? 0);
        const code = custom.get(id);
        formats.push(code !== undefined ? formatFromCode(code) : builtInFormat(id));
      }
    },
    close(name) {
      if (name === "cellXfs") inCellFormats = false;
    },
  });
  return formats;
}

function readSharedStrings(xml: string | undefined): string[] {
  if (!xml) return [];
  const strings: string[] = [];
  let current = "";
  let inText = false;
  let inPhonetic = false;
  walkXml(xml, {
    open(name) {
      if (name === "si") current = "";
      else if (name === "rPh") inPhonetic = true;
      else if (name === "t") inText = true;
    },
    close(name) {
      if (name === "si") strings.push(current);
      else if (name === "rPh") inPhonetic = false;
      else if (name === "t") inText = false;
    },
    text(value) {
      if (inText && !inPhonetic) current += value;
    },
  });
  return strings;
}

function formatNumberCell(raw: string, format: CellFormat, date1904: boolean): string {
  const value = Number(raw);
  if (!Number.isFinite(value)) return raw;
  if (format === "date") {
    // Excel zählt Tage ab dem 30.12.1899 (alte Mac-Dateien ab 1904).
    const days = value + (date1904 ? 1462 : 0);
    const date = new Date(Math.round((days - 25_569) * 86_400_000));
    if (days < 1 || Number.isNaN(date.getTime())) return raw;
    return `${String(date.getUTCDate()).padStart(2, "0")}.${String(date.getUTCMonth() + 1).padStart(2, "0")}.${date.getUTCFullYear()}`;
  }
  if (format === "time") {
    const minutes = Math.round(value * 24 * 60);
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
  }
  const rounded = Math.round((format === "percent" ? value * 100 : value) * 10_000) / 10_000;
  return `${String(rounded).replace(".", ",")}${format === "percent" ? " %" : ""}`;
}

function readSheet(xml: string, strings: string[], formats: CellFormat[], date1904: boolean): string {
  const lines: string[] = [];
  let lastRow = 0;
  let row: string[] = [];
  let column = 0;
  let type = "";
  let style = 0;
  let value = "";
  let capture = false;
  let hidden = false;

  walkXml(xml, {
    open(name, attributes) {
      if (name === "row") {
        const number = Number(attributes.r) || lastRow + 1;
        // Leerzeilen trennen Tabellen voneinander. Mehr als eine davon sagt nichts Neues.
        if (number > lastRow + 1 && lines.length > 0) lines.push("");
        lastRow = number;
        hidden = attributes.hidden === "1";
        row = [];
        column = 0;
      } else if (name === "c") {
        if (attributes.r) column = columnIndex(attributes.r);
        type = attributes.t ?? "";
        style = Number(attributes.s ?? 0);
        value = "";
      } else if (name === "v" || name === "t") capture = true;
    },
    close(name) {
      if (name === "v" || name === "t") capture = false;
      else if (name === "c") {
        let text = value;
        if (type === "s") text = strings[Number(value)] ?? "";
        else if (type === "b") text = value === "1" ? "Ja" : "Nein";
        else if (type === "e") text = "";
        else if (type === "" || type === "n") text = value === "" ? "" : formatNumberCell(value, formats[style] ?? "number", date1904);
        if (column < 200) row[column] = text.replace(/\s+/g, " ").trim();
        column += 1;
      } else if (name === "row" && !hidden && lines.length < MAX_ROWS) {
        lines.push(Array.from(row, (cell) => cell ?? "").join("\t").replace(/\t+$/, ""));
      }
    },
    text(content) {
      if (capture) value += content;
    },
  });
  return lines.join("\n").trim();
}

export function readXlsx(data: Uint8Array): { text: string; hiddenSheets: number } {
  const parts = readZipTexts(data, (name) =>
    /^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/.test(name),
  );

  const targets = new Map<string, string>();
  walkXml(parts.get("xl/_rels/workbook.xml.rels") ?? "", {
    open(name, attributes) {
      if (name === "Relationship" && attributes.Id && attributes.Target) {
        targets.set(attributes.Id, attributes.Target.replace(/^\/?(?:xl\/)?/, "xl/"));
      }
    },
  });

  const sheets: Array<{ name: string; path: string }> = [];
  let hiddenSheets = 0;
  let date1904 = false;
  walkXml(parts.get("xl/workbook.xml") ?? "", {
    open(name, attributes) {
      if (name === "workbookPr") date1904 = attributes.date1904 === "1" || attributes.date1904 === "true";
      if (name !== "sheet") return;
      if (attributes.state && attributes.state !== "visible") {
        hiddenSheets += 1;
        return;
      }
      const path = targets.get(attributes.id ?? "");
      if (path) sheets.push({ name: attributes.name ?? "", path });
    },
  });

  const strings = readSharedStrings(parts.get("xl/sharedStrings.xml"));
  const formats = readStyles(parts.get("xl/styles.xml"));
  const contents = sheets
    .map(({ name, path }) => ({ name, text: readSheet(parts.get(path) ?? "", strings, formats, date1904) }))
    .filter((sheet) => sheet.text);

  return {
    text: contents
      .map((sheet) => (contents.length > 1 ? `Tabellenblatt ${sheet.name}\n${sheet.text}` : sheet.text))
      .join("\n\n"),
    hiddenSheets,
  };
}
