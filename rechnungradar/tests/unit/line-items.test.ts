import { describe, expect, it } from "vitest";
import { parseAgreedHourlyRates, parseLineItems, parseNetTotal } from "@/analysis/line-items";

describe("parseLineItems", () => {
  it("liest Tabellen mit Kopfzeile (Word und Excel liefern Tabulatoren)", () => {
    const items = parseLineItems(
      [
        "Pos.\tBezeichnung\tMenge\tEinheit\tEinzelpreis\tGesamt",
        "1\tDemontage Altbad inkl. Entsorgung\t1\tpsch\t1.850,00 €\t1.850,00 €",
        "2\tWandfliesen verlegen 30x60\t28\tm²\t64,00 €\t1.792,00 €",
      ].join("\n"),
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      position: "1",
      description: "Demontage Altbad inkl. Entsorgung",
      quantity: 1,
      unit: "psch",
      unitPrice: 1850,
      total: 1850,
    });
    expect(items[1]).toMatchObject({ quantity: 28, unit: "m²", unitPrice: 64, total: 1792 });
  });

  it("liest Excel-Zahlen ohne Nachkommastellen über die Kopfzeile", () => {
    const items = parseLineItems(
      ["Position\tLeistung\tMenge\tEinheit\tEP\tGP", "3\tAkustikdecke\t62\tm²\t58\t3596"].join("\n"),
    );
    expect(items[0]).toMatchObject({
      description: "Akustikdecke",
      quantity: 62,
      unitPrice: 58,
      total: 3596,
    });
  });

  it("liest PDF-Zeilen ohne Tabulatoren und verwechselt Maße nicht mit Mengen", () => {
    const items = parseLineItems(
      "4   Trockenbauwand Gipskarton 12,5 mm   45,00 m²   38,50 €   1.732,50 €",
    );
    expect(items[0]).toMatchObject({
      position: "4",
      description: "Trockenbauwand Gipskarton 12,5 mm",
      quantity: 45,
      unit: "m²",
      unitPrice: 38.5,
      total: 1732.5,
    });
  });

  it("liest Belege, in denen die Menge vor der Bezeichnung steht", () => {
    const items = parseLineItems("1  14,00 Stk  Netzwerkdose Cat 7  48,00  672,00");
    expect(items[0]).toMatchObject({
      description: "Netzwerkdose Cat 7",
      quantity: 14,
      unit: "Stk",
      unitPrice: 48,
      total: 672,
    });
  });

  it("liest Pauschalen ohne Menge", () => {
    const items = parseLineItems("Baustelleneinrichtung pauschal 450,00 €");
    expect(items[0]).toMatchObject({
      description: "Baustelleneinrichtung pauschal",
      total: 450,
      unitPrice: null,
    });
  });

  it("überspringt Summen, Steuer, Skonto und Abschläge", () => {
    const items = parseLineItems(
      [
        "1  Malerarbeiten  80 m²  9,50 €  760,00 €",
        "Zwischensumme  760,00 €",
        "Nettobetrag  760,00 €",
        "zzgl. 19 % MwSt.  144,40 €",
        "Gesamtbetrag  904,40 €",
        "abzgl. Abschlagszahlung vom 01.09.2026  -500,00 €",
        "Zahlbar bis 14.10.2026 mit 2 % Skonto  886,31 €",
        "Übertrag  760,00 €",
      ].join("\n"),
    );
    expect(items).toHaveLength(1);
  });

  it("hängt Beschreibungszeilen ohne Betrag an die Position darüber", () => {
    const items = parseLineItems(
      [
        "5  Montage Walk-in-Dusche  1 Stk  2.480,00 €  2.480,00 €",
        "   inkl. Glaswand 8 mm und bodengleicher Rinne",
        "6  Montage WC wandhängend  1 Stk  890,00 €  890,00 €",
      ].join("\n"),
    );
    expect(items).toHaveLength(2);
    expect(items[0]?.details).toContain("Glaswand 8 mm");
  });

  it("merkt sich die Originalzeile als Beleg", () => {
    const line = "8  Handtuchheizkörper liefern und anschließen  1 Stk  540,00 €  540,00 €";
    expect(parseLineItems(`Angebot\n${line}\n`)[0]?.raw).toBe(line);
  });

  it("hält Datum, Telefonnummer und Kontoverbindung nicht für Positionen", () => {
    const items = parseLineItems(
      [
        "Rechnungsdatum 18.09.2026",
        "Telefon 030 1234567",
        "IBAN DE12 5001 0517 0648 4898 90",
        "Leistungszeitraum 01.08.2026 bis 12.09.2026",
      ].join("\n"),
    );
    expect(items).toEqual([]);
  });

  it("kennzeichnet optionale Positionen und Positionen nach Aufwand", () => {
    const items = parseLineItems(
      [
        "7  Optional: Spiegelschrank mit Beleuchtung  1 Stk  620,00 €  620,00 €",
        "8  Kernbohrungen  nach Aufwand",
      ].join("\n"),
    );
    expect(items[0]).toMatchObject({ optional: true, total: 620 });
    expect(items[1]).toMatchObject({ onDemand: true, total: null, description: "Kernbohrungen" });
  });

  it("liest negative Beträge als Gutschrift", () => {
    const items = parseLineItems("9  Gutschrift Fliesenbruch  1 psch  -120,00 €  -120,00 €");
    expect(items[0]).toMatchObject({ total: -120 });
  });
});

describe("parseNetTotal", () => {
  it.each([
    ["Nettobetrag  9.658,50 €\nzzgl. 19 % MwSt. 1.835,12 €\nGesamtbetrag 11.493,62 €", 9658.5],
    ["Summe netto: 9.658,50 €", 9658.5],
    ["Gesamt netto\t9.658,50", 9658.5],
    ["Zwischensumme (netto) 100,00 €\nNettosumme 250,00 €", 250],
    ["Netto 480,00 EUR", 480],
  ])("findet die Nettosumme in %j", (text, expected) => {
    expect(parseNetTotal(text)).toBe(expected);
  });

  it("nimmt nicht versehentlich den Bruttobetrag", () => {
    expect(parseNetTotal("Gesamtbetrag brutto 11.493,62 €")).toBeNull();
  });
});

describe("parseAgreedHourlyRates", () => {
  it.each([
    ["Regiestunden werden mit 58,00 €/Std. berechnet.", 58],
    ["Stundensatz: 62,50 EUR pro Stunde", 62.5],
    ["Verrechnungssatz 95 € je Stunde netto", 95],
  ])("liest %j", (text, expected) => {
    expect(parseAgreedHourlyRates(text)[0]?.rate).toBe(expected);
  });
});
