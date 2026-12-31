import { strToU8, zipSync } from "fflate";

/** Schreibt einfache, gültige Word- und Excel-Dateien für die Beispiele. */

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const TYPES = "http://schemas.openxmlformats.org/package/2006/content-types";
const RELATIONS = "http://schemas.openxmlformats.org/package/2006/relationships";
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

// Festes Datum: Bei gleichem Inhalt entsteht immer dieselbe Datei.
const zip = (files: Record<string, string>) =>
  zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(XML + text)])), { mtime: new Date(2026, 0, 1) });

export function writeDocx(input: { header: string; title: string; lines: string[]; table: string[][]; closing: string[] }): Uint8Array {
  const run = (text: string, style = "") => `<w:r>${style ? `<w:rPr>${style}</w:rPr>` : ""}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
  const paragraph = (text: string, style = "") => `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr>${run(text, style)}</w:p>`;
  const widths = [700, 4300, 900, 900, 1300, 1400];
  const border = ["top", "bottom", "insideH"].map((side) => `<w:${side} w:val="single" w:sz="4" w:color="BFD4E3"/>`).join("");
  const table =
    input.table.length === 0
      ? ""
      : `<w:tbl><w:tblPr><w:tblW w:w="9500" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders></w:tblPr><w:tblGrid>${widths
          .map((width) => `<w:gridCol w:w="${width}"/>`)
          .join("")}</w:tblGrid>${input.table
          .map(
            (row, rowIndex) =>
              `<w:tr>${row
                .map(
                  (cell, index) =>
                    `<w:tc><w:tcPr><w:tcW w:w="${widths[index]}" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:before="60" w:after="60"/>${
                      index > 1 ? '<w:jc w:val="right"/>' : ""
                    }</w:pPr>${run(cell, rowIndex === 0 ? "<w:b/>" : "")}</w:p></w:tc>`,
                )
                .join("")}</w:tr>`,
          )
          .join("")}</w:tbl><w:p/>`;
  const body = [
    paragraph(input.header, '<w:color w:val="48627A"/><w:sz w:val="18"/>'),
    paragraph(input.title, '<w:b/><w:sz w:val="34"/>'),
    ...input.lines.map((line) => paragraph(line)),
    table,
    ...input.closing.map((line) => paragraph(line)),
  ].join("");
  return zip({
    "[Content_Types].xml": `<Types xmlns="${TYPES}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${RELATIONS}"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/document.xml": `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  });
}

/** Tage seit dem 30.12.1899, so zählt Excel. */
const excelDate = (german: string) => {
  const [day = 1, month = 1, year = 2026] = german.split(".").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000 + 25_569;
};

export function writeTimesheet(input: { title: string; footer: string; rows: Array<[string, string, string, number]> }): Uint8Array {
  const text = (ref: string, value: string, style = 0) => `<c r="${ref}" s="${style}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
  const first = 4;
  const last = first + input.rows.length - 1;
  const total = input.rows.reduce((sum, row) => sum + row[3], 0);
  const rows = [
    `<row r="1">${text("A1", input.title, 1)}</row>`,
    `<row r="3">${["Datum", "Mitarbeiter", "Tätigkeit", "Stunden"].map((label, index) => text(`${"ABCD"[index]}3`, label, 1)).join("")}</row>`,
    ...input.rows.map(([date, person, activity, hours], index) => {
      const row = first + index;
      return `<row r="${row}"><c r="A${row}" s="2"><v>${excelDate(date)}</v></c>${text(`B${row}`, person)}${text(`C${row}`, activity)}<c r="D${row}" s="3"><v>${hours}</v></c></row>`;
    }),
    `<row r="${last + 1}">${text(`A${last + 1}`, "Summe", 1)}<c r="D${last + 1}" s="4"><f>SUM(D${first}:D${last})</f><v>${total}</v></c></row>`,
    `<row r="${last + 3}">${text(`A${last + 3}`, input.footer)}</row>`,
  ].join("");
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  return zip({
    "[Content_Types].xml": `<Types xmlns="${TYPES}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${RELATIONS}"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${RELATIONS}"><Relationship Id="rId1" Type="${OFFICE}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${OFFICE}/styles" Target="styles.xml"/></Relationships>`,
    "xl/workbook.xml": `<workbook xmlns="${main}" xmlns:r="${OFFICE}"><sheets><sheet name="Regie" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/styles.xml": `<styleSheet xmlns="${main}"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/><numFmt numFmtId="165" formatCode="0.0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0"/><xf numFmtId="0" fontId="1" applyFont="1"/><xf numFmtId="164" fontId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="1" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": `<worksheet xmlns="${main}"><cols><col min="1" max="1" width="13" customWidth="1"/><col min="2" max="2" width="16" customWidth="1"/><col min="3" max="3" width="46" customWidth="1"/><col min="4" max="4" width="10" customWidth="1"/></cols><sheetData>${rows}</sheetData></worksheet>`,
  });
}

const toBase64 = (value: string) => btoa(String.fromCharCode(...strToU8(value)));

/** E-Mail-Datei mit UTF-8-Text. Unkodiert, damit sie auch in einem Texteditor lesbar ist. */
export function writeEml(input: { from: string; to: string; date: string; subject: string; body: string }): Uint8Array {
  const encoded = (value: string) => (/^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${toBase64(value)}?=`);
  return strToU8(
    [
      `From: ${input.from}`,
      `To: ${input.to}`,
      `Subject: ${encoded(input.subject)}`,
      `Date: ${new Date(input.date).toUTCString().replace("GMT", "+0000")}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      input.body.replace(/\n/g, "\r\n"),
      "",
    ].join("\r\n"),
  );
}
