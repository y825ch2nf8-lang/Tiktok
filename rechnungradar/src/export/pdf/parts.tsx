import { Circle, Document, Font, Page, Path, Rect, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

const INK = "#0b2545";
const INK_2 = "#48627a";
const LINE = "#dce9f2";
const TEAL = "#0b7c85";

let registered = false;

/** Eigene Schrift wie in der App. Ohne sie würde der Bericht in Helvetica gesetzt. */
export function registerFonts(source: (fileName: string) => string): void {
  if (registered) return;
  registered = true;
  Font.register({
    family: "Sofia Sans",
    fonts: [
      { src: source("sofia-sans-400.ttf"), fontWeight: 400 },
      { src: source("sofia-sans-700.ttf"), fontWeight: 700 },
    ],
  });
  // Die eingebaute Silbentrennung kennt nur Englisch. Getrennt wird daher nur, was sonst nicht in die Spalte passt.
  Font.registerHyphenationCallback((word) => (word.length <= 28 ? [word] : (word.match(/.{1,16}/gu) ?? [word])));
}

export const styles = StyleSheet.create({
  page: { paddingTop: 44, paddingBottom: 64, paddingHorizontal: 48, fontFamily: "Sofia Sans", fontSize: 10, color: INK },
  // Nicht auf der Seite selbst: react-pdf zeichnet sonst Texte mit render (Seitenzahl) nicht.
  body: { fontSize: 10, lineHeight: 1.4 },
  brand: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 26 },
  title: { fontSize: 24, fontWeight: 700, lineHeight: 1.15 },
  subtitle: { fontSize: 12, color: INK_2, marginTop: 3 },
  quiet: { color: INK_2 },
  bold: { fontWeight: 700 },
  heading: { fontSize: 13, fontWeight: 700, marginTop: 22, marginBottom: 6, lineHeight: 1.2 },
  facts: { flexDirection: "row", flexWrap: "wrap", marginTop: 14, rowGap: 6 },
  fact: { width: "33%", paddingRight: 10 },
  stats: { flexDirection: "row", marginTop: 18, borderWidth: 1, borderColor: LINE, borderRadius: 8 },
  stat: { flex: 1, paddingVertical: 10, paddingHorizontal: 12, borderLeftWidth: 1, borderLeftColor: LINE },
  statValue: { fontSize: 16, fontWeight: 700, lineHeight: 1.2 },
  head: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: INK, paddingBottom: 4, fontWeight: 700 },
  row: { flexDirection: "row", borderBottomWidth: 0.7, borderBottomColor: LINE, paddingVertical: 6 },
  sum: { flexDirection: "row", paddingTop: 6, fontWeight: 700, fontSize: 11 },
  footnote: { position: "absolute", left: 48, bottom: 28, width: 400, fontSize: 8, color: INK_2 },
  pageNumber: { position: "absolute", right: 48, bottom: 28, width: 90, fontSize: 8, color: INK_2, textAlign: "right" },
});

function BrandMark() {
  return (
    <Svg width={22} height={22} viewBox="0 0 40 40">
      <Rect x={0} y={0} width={40} height={40} rx={11} fill={INK} />
      <Path d="M7 28a13 13 0 0 1 26 0" stroke="#7dd6d3" strokeWidth={2.6} fill="none" strokeLinecap="round" />
      <Path d="M13.5 28a6.5 6.5 0 0 1 13 0" stroke="#0fa3a3" strokeWidth={2.6} fill="none" strokeLinecap="round" />
      <Path d="M20 28L27.6 17" stroke="#ffffff" strokeWidth={2.6} strokeLinecap="round" />
      <Circle cx={28.6} cy={15.4} r={3.6} fill="#ee7a12" />
    </Svg>
  );
}

export function ReportDocument({ title, author, children }: { title: string; author: string; children: ReactNode }) {
  return (
    <Document title={title} author={author} creator="RechnungRadar AI" producer="RechnungRadar AI" language="de">
      {children}
    </Document>
  );
}

export function ReportPage({ children }: { children: ReactNode }) {
  return (
    <Page size="A4" style={styles.page}>
      <View style={styles.brand}>
        <BrandMark />
        <Text style={{ fontWeight: 700, fontSize: 11 }}>RechnungRadar AI</Text>
      </View>
      <View style={styles.body}>{children}</View>
      <Text style={styles.footnote} fixed>
        Hinweise zur eigenen Prüfung. Dieser Bericht ist keine Rechnung und ersetzt keine Rechts- oder Steuerberatung.
      </Text>
      <Text style={styles.pageNumber} fixed render={({ pageNumber, totalPages }) => `Seite ${pageNumber} von ${totalPages}`} />
    </Page>
  );
}

export function Facts({ items }: { items: Array<[label: string, value: string]> }) {
  return (
    <View style={styles.facts}>
      {items.map(([label, value]) => (
        <View key={label} style={styles.fact}>
          <Text style={styles.quiet}>{label}</Text>
          <Text>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function Stats({ items }: { items: Array<{ value: string; label: string; accent?: boolean }> }) {
  return (
    <View style={styles.stats} wrap={false}>
      {items.map(({ value, label, accent }, index) => (
        <View key={label} style={index === 0 ? [styles.stat, { borderLeftWidth: 0 }] : styles.stat}>
          <Text style={accent ? [styles.statValue, { color: TEAL }] : styles.statValue}>{value}</Text>
          <Text style={styles.quiet}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

export interface Column {
  title: string;
  /** Feste Breite in Punkt. Ohne Angabe füllt die Spalte den Rest. */
  width?: number;
  right?: boolean;
}

/** Tabelle, deren Kopf auf jeder Folgeseite wiederkehrt. */
export function Table({ columns, rows, sum }: { columns: Column[]; rows: Array<{ key: string; cells: ReactNode[] }>; sum?: ReactNode[] }) {
  const cellStyle = ({ width, right }: Column) => ({
    ...(width ? { width } : { flex: 1 }),
    paddingRight: right ? 0 : 10,
    textAlign: right ? ("right" as const) : ("left" as const),
  });
  const line = (cells: ReactNode[]) =>
    columns.map((column, index) => (
      <View key={column.title} style={cellStyle(column)}>
        {typeof cells[index] === "string" ? <Text>{cells[index]}</Text> : cells[index]}
      </View>
    ));
  return (
    <View>
      <View style={styles.head} fixed>
        {line(columns.map((column) => column.title))}
      </View>
      {rows.map(({ key, cells }) => (
        <View key={key} style={styles.row} wrap={false}>
          {line(cells)}
        </View>
      ))}
      {sum && (
        <View style={styles.sum} wrap={false}>
          {line(sum)}
        </View>
      )}
    </View>
  );
}
