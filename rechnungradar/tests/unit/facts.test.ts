import { describe, expect, it } from "vitest";
import { classifyDocument, extractFacts } from "@/analysis/facts";

describe("classifyDocument", () => {
  it.each([
    ["AN-2026-041.pdf", "Angebot Nr. AN-2026-041\nWir bieten Ihnen an", "offer"],
    ["scan.pdf", "Schlussrechnung\nRechnungsnummer RE-2026-087\nauf Grundlage Ihres Auftrags", "invoice"],
    ["AB_Lindner.docx", "Auftragsbestätigung\nbezugnehmend auf unser Angebot AN-2026-041", "order"],
    ["Nachtrag 1.docx", "Nachtrag 1 zum Angebot AN-2026-041", "change"],
    ["mail.txt", "Von: Sabine Lindner\nAn: info@example.com\nBetreff: Bad\nGesendet: 20.08.2026", "email"],
    ["Stunden KW34.xlsx", "Datum\tMitarbeiter\tTätigkeit\tStunden", "timesheet"],
    ["Grundriss.pdf", "Erdgeschoss Maßstab 1:50", "other"],
  ])("erkennt %s", (fileName, text, expected) => {
    expect(classifyDocument(fileName, text)).toBe(expected);
  });
});

describe("extractFacts", () => {
  it("liest Nummer, Datum, Summe und Anzahl der Positionen", () => {
    expect(
      extractFacts(
        "invoice",
        [
          "Schlussrechnung",
          "Rechnungsnummer: RE-2026-087",
          "Datum: 18.09.2026",
          "1  Malerarbeiten  80 m²  9,50 €  760,00 €",
          "Nettobetrag 760,00 €",
        ].join("\n"),
      ),
    ).toEqual({
      documentNumber: "RE-2026-087",
      documentDate: "2026-09-18",
      netTotal: 760,
      itemCount: 1,
      hours: null,
    });
  });

  it("rechnet die Summe aus den Positionen, wenn keine Nettosumme dasteht", () => {
    const facts = extractFacts("change", "1  Wandnische  1 Stk  480,00 €  480,00 €\n2  Heizung  6 m²  95,00 €  570,00 €");
    expect(facts.netTotal).toBe(1050);
  });

  it("liest Stunden aus Nachweisen", () => {
    expect(extractFacts("timesheet", "Tätigkeit\tStunden\nA montieren\t4\nB montieren\t3,5").hours).toBe(7.5);
  });

  it("liest ausgeschriebene Monate", () => {
    expect(extractFacts("offer", "Berlin, den 14. Juli 2026").documentDate).toBe("2026-07-14");
  });

  it("weist unmögliche Kalendertage zurück", () => {
    expect(extractFacts("offer", "Datum: 31.02.2026").documentDate).toBeNull();
  });
});
