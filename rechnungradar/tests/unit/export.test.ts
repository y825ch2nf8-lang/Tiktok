import { describe, expect, it } from "vitest";
import { createDemoState } from "@/demo/create-state";
import { summarizeProjects } from "@/domain/stats";
import { toCsv } from "@/export/csv";
import { exportFileName, findingsCsv, positionsText } from "@/export/findings";

const lines = (csv: string) => csv.replace(/^\ufeff/, "").trimEnd().split("\r\n");

describe("CSV", () => {
  it("öffnet sich in deutschem Excel richtig", () => {
    const csv = toCsv(["Name", "Betrag"], [["Müller", 1234.5], ["Schmidt", -80], ["ohne", null], ["null", -0.001]]);
    expect(csv.startsWith("\ufeff")).toBe(true);
    expect(lines(csv)).toEqual(["Name;Betrag", "Müller;1234,50", "Schmidt;-80,00", "ohne;", "null;0,00"]);
  });

  it("setzt Trennzeichen, Anführungszeichen und Umbrüche in Anführungszeichen", () => {
    expect(toCsv(["a"], [['12 m²; "extra"'], ["Zeile 1\nZeile 2"]])).toBe('\ufeffa\r\n"12 m²; ""extra"""\r\n"Zeile 1\nZeile 2"\r\n');
  });

  it("lässt keine Formeln durch", () => {
    for (const evil of ["=HYPERLINK(1)", "+49 40 1", "-2+3", "@SUM(A1)", "\t=1"]) {
      const cell = lines(toCsv(["a"], [[evil]]))[1] ?? "";
      expect(cell.replace(/^"/, "").startsWith("'")).toBe(true);
    }
  });
});

describe("Export der Hinweise", () => {
  const state = createDemoState(new Date("2026-12-30T10:00:00Z"));
  const summaries = summarizeProjects(state.projects, state.documents, state.findings);
  const kontor = summaries.filter(({ project }) => project.id === "demo-kontor");

  it("enthält nur ausgewählte Hinweise mit Fundstelle, Betrag und Entscheidung", () => {
    const rows = lines(findingsCsv(kontor, state.members, (finding) => finding.status === "confirmed"));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain("Betrag netto (EUR)");
    expect(rows[1]).toMatch(/;480,00;Bestätigt;/);
    expect(rows[2]).toMatch(/;312,00;Bestätigt;/);
    expect(rows[1]).toMatch(/\.(?:pdf|docx|xlsx|eml)/);
  });

  it("schreibt Positionen zum Einfügen, größter Betrag zuerst", () => {
    const text = positionsText(kontor.flatMap(({ findings }) => findings.filter((finding) => finding.status === "confirmed")));
    expect(text.split("\n")).toHaveLength(2);
    expect(text).toMatch(/\t480,00 €\n.*\t312,00 €$/);
  });

  it("vergibt sprechende Dateinamen ohne Sonderzeichen", () => {
    expect(exportFileName("Prüfbericht", "Büroausbau Kontor 7", "pdf", new Date(2026, 11, 30))).toBe("Pruefbericht-Bueroausbau-Kontor-7-2026-12-30.pdf");
  });
});
