/**
 * Erzeugt die Beispieldokumente der Demo:
 *   npm run beispiele
 * Schreibt echte Dateien nach public/beispiele und den ausgelesenen Text nach src/demo/beispiele.json.
 * Der Text kommt aus demselben Leser, den auch hochgeladene Dateien durchlaufen.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { extractDocument } from "../../src/extraction";
import { MIME_TYPES } from "../../src/extraction/file-check";
import { formatEuro, formatNumber, roundCents } from "../../src/lib/format";
import { SAMPLES, type Content, type Item, type PricedDocument, type SampleProject } from "./inhalte";
import { writeDocx, writeEml, writeTimesheet } from "./office";

const NOTE = "Muster: Firmen, Personen und Zahlen sind frei erfunden.";
const HEAD = ["Pos.", "Bezeichnung", "Menge", "Einheit", "Einzelpreis", "Gesamt"];

function tableRows(items: Item[]): { rows: string[][]; net: number } {
  let net = 0;
  const rows = items.map((item, index) => {
    if (item.length === 2) return [String(index + 1), item[0], "", "", "", item[1]];
    const [description, quantity, unit, price] = item;
    const total = roundCents(quantity * price);
    net = roundCents(net + total);
    return [String(index + 1), description, formatNumber(quantity), unit, formatEuro(price), formatEuro(total)];
  });
  return { rows, net };
}

const totals = (net: number): Array<[string, number]> => [
  ["Nettobetrag", net],
  ["zzgl. 19 % MwSt.", roundCents(net * 0.19)],
  ["Gesamtbetrag", roundCents(net + roundCents(net * 0.19))],
];

const styles = StyleSheet.create({
  page: { padding: 48, fontFamily: "Helvetica", fontSize: 9.5, color: "#0b2545", lineHeight: 1.35 },
  sender: { fontSize: 13, fontFamily: "Helvetica-Bold" },
  quiet: { color: "#48627a" },
  title: { fontSize: 20, fontFamily: "Helvetica-Bold", marginTop: 34, marginBottom: 10, lineHeight: 1.1 },
  row: { flexDirection: "row", paddingVertical: 5, borderBottomWidth: 0.6, borderBottomColor: "#dce9f2" },
  head: { fontFamily: "Helvetica-Bold", borderBottomColor: "#0b2545", borderBottomWidth: 1 },
  total: { flexDirection: "row", justifyContent: "flex-end", paddingTop: 5 },
  footer: { position: "absolute", left: 48, right: 48, bottom: 28, fontSize: 8, color: "#5a748b" },
});
const WIDTHS = [32, 232, 42, 42, 72, 79];

function PricedPdf({ project, content }: { project: SampleProject; content: PricedDocument }) {
  const { rows, net } = tableRows(content.items);
  return (
    <Document title={`${content.title} ${content.number}`} author={project.sender.name} creationDate={new Date(Date.UTC(2026, 0, 1))}>
      <Page size="A4" style={styles.page}>
        <Text style={styles.sender}>{project.sender.name}</Text>
        <Text style={styles.quiet}>{project.sender.line}</Text>
        <Text style={{ marginTop: 26 }}>{project.customer}</Text>
        <Text style={styles.title}>{content.title}</Text>
        <Text>{`Nummer: ${content.number}`}</Text>
        <Text>{`Datum: ${content.date}`}</Text>
        {content.intro && <Text style={{ marginTop: 10, marginBottom: 12 }}>{content.intro}</Text>}
        {[HEAD, ...rows].map((cells, rowIndex) => (
          <View key={rowIndex} style={rowIndex === 0 ? [styles.row, styles.head] : styles.row} wrap={false}>
            {cells.map((cell, index) => (
              <Text key={index} style={{ width: WIDTHS[index], textAlign: index > 1 ? "right" : "left", paddingRight: index === 1 ? 6 : 0 }}>
                {cell}
              </Text>
            ))}
          </View>
        ))}
        {totals(net).map(([label, value]) => (
          <View key={label} style={[styles.total, label === "Gesamtbetrag" ? { fontFamily: "Helvetica-Bold" } : {}]}>
            <Text style={{ width: 120 }}>{label}</Text>
            <Text style={{ width: 90, textAlign: "right" }}>{formatEuro(value)}</Text>
          </View>
        ))}
        <View style={{ marginTop: 22 }}>
          {content.closing.map((line) => (
            <Text key={line} style={{ marginBottom: 4 }}>{line}</Text>
          ))}
        </View>
        <Text style={styles.footer} fixed>{NOTE}</Text>
      </Page>
    </Document>
  );
}

async function build(project: SampleProject, content: Content): Promise<Uint8Array> {
  switch (content.format) {
    case "pdf":
      return new Uint8Array(await renderToBuffer(<PricedPdf project={project} content={content} />));
    case "docx": {
      const { rows, net } = tableRows(content.items);
      const table = rows.length ? [HEAD, ...rows, ...totals(net).map(([label, value]) => ["", label, "", "", "", formatEuro(value)])] : [];
      return writeDocx({
        header: `${project.sender.name}, ${project.sender.line}`,
        title: content.title,
        lines: [`Nummer: ${content.number}`, `Datum: ${content.date}`, `Kunde: ${project.customer}`, ...(content.intro ? [content.intro] : [])],
        table,
        closing: [...content.closing, NOTE],
      });
    }
    case "xlsx":
      return writeTimesheet({ title: content.title, rows: content.rows, footer: NOTE });
    case "eml":
      return writeEml(content);
  }
}

const target = new URL("../../public/beispiele/", import.meta.url);
rmSync(target, { recursive: true, force: true });

const entries = [];
for (const project of SAMPLES) {
  mkdirSync(new URL(`${project.key}/`, target), { recursive: true });
  for (const content of project.documents) {
    const data = await build(project, content);
    writeFileSync(new URL(`${project.key}/${content.file}`, target), data);
    const result = await extractDocument({ name: content.file, data });
    if (result.status !== "done") throw new Error(`${content.file}: ${result.note}`);
    entries.push({
      project: project.key,
      kind: content.kind,
      fileName: content.file,
      mimeType: MIME_TYPES[content.format],
      sizeBytes: data.length,
      text: result.text,
    });
  }
}
writeFileSync(new URL("../../src/demo/beispiele.json", import.meta.url), `${JSON.stringify(entries, null, 1)}\n`);
console.log(`${entries.length} Beispieldokumente erzeugt`);
