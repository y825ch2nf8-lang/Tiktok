import { describe, expect, it } from "vitest";
import { detectSignals, splitSentences } from "@/analysis/signals";

describe("splitSentences", () => {
  it("trennt die Anrede ab, auch ohne Leerzeile", () => {
    expect(splitSentences("Sehr geehrte Frau Berger,\nbitte rufen Sie an.\nLieber wäre uns Montag.")).toEqual([
      "Sehr geehrte Frau Berger,", "bitte rufen Sie an.", "Lieber wäre uns Montag.",
    ]);
  });

  it("fügt umbrochene Zeilen zusammen und trennt nicht an Abkürzungen", () => {
    const sentences = splitSentences(
      "Hallo Herr Berger,\n\nbitte setzen Sie ca. 4 Std. später\nnoch eine Steckdose. Danke, z. B. am Freitag.\n",
    );
    expect(sentences).toEqual([
      "Hallo Herr Berger,",
      "bitte setzen Sie ca. 4 Std. später noch eine Steckdose.",
      "Danke, z. B. am Freitag.",
    ]);
  });
});

describe("detectSignals", () => {
  it("erkennt einen Zusatzwunsch", () => {
    const [signal] = detectSignals(
      "Könnten Sie bitte zusätzlich eine zweite Steckdose am Waschtisch setzen?",
    );
    expect(signal).toMatchObject({ kind: "extra", topics: ["Steckdose", "Waschtisch"], amount: null });
  });

  it("liest Betrag und Freigabe mit", () => {
    const [signal] = detectSignals(
      "Die beleuchtete Wandnische nehmen wir zusätzlich dazu, 480,00 € sind in Ordnung.",
    );
    expect(signal).toMatchObject({ kind: "extra", amount: 480, approved: true });
  });

  it("findet Preis und Zusage auch im nächsten Satz", () => {
    const wish = "Bitte setzen Sie zusätzlich eine zweite Steckdose am Waschtisch.";
    const price = (next: string) => detectSignals(`Guten Tag,\n${wish} ${next}\nViele Grüße`)[0];
    expect(price("Der Aufpreis von 180,00 € ist in Ordnung.")).toMatchObject({
      sentence: wish, amount: 180, approved: true, priceSentence: "Der Aufpreis von 180,00 € ist in Ordnung.",
    });
    expect(price("Mit 1.180 Euro sind wir einverstanden.")).toMatchObject({ amount: 1180, approved: true });
    expect(price("Das kostet 180 Euro netto.")).toMatchObject({ amount: 180, approved: false });
    expect(price("Dafür rechnen wir mit 3 Stunden.")).toMatchObject({ amount: null, hours: 3 });
  });

  it.each([
    "Ihre Rechnung über 500,00 € haben wir bezahlt.",
    "Die Abschlagszahlung von 2.000 € ist unterwegs, der Preis passt.",
    "Insgesamt kostet das Projekt nun 12.500 €.",
    "Außerdem nehmen wir die Beleuchtung für 320,00 € dazu.",
    "Wir sind ab 10 Uhr vor Ort und haben 180 Fotos gemacht.",
  ])("hält den nächsten Satz nicht für den Preis: %j", (next) => {
    expect(detectSignals(`Bitte setzen Sie zusätzlich eine zweite Steckdose am Waschtisch. ${next}`)[0]).toMatchObject({ amount: null, hours: null, priceSentence: null });
  });

  it("erkennt eine geänderte Stückzahl", () => {
    const [signal] = detectSignals("Statt 12 brauchen wir bitte 16 Netzwerkdosen im Empfang.");
    expect(signal).toMatchObject({ kind: "quantity", from: 12, to: 16 });
    expect(signal?.topics).toContain("Netzwerkdosen");
  });

  it.each([
    ["Bitte erhöhen Sie von 12 auf 16 Netzwerkdosen.", 12, 16],
    ["Es sollen jetzt 16 statt 12 Netzwerkdosen werden.", 12, 16],
  ])("versteht %j", (text, from, to) => {
    expect(detectSignals(text)[0]).toMatchObject({ kind: "quantity", from, to });
  });

  it("erkennt zusätzliche Stückzahlen", () => {
    const [signal] = detectSignals("Wir brauchen noch vier weitere Doppelsteckdosen im Flur.");
    expect(signal).toMatchObject({ kind: "quantity", from: null, additional: 4 });
  });

  it("erkennt, dass etwas wegfällt", () => {
    for (const text of [
      "Die Decke streichen wir doch selbst, das können Sie weglassen.",
      "Der Handtuchheizkörper entfällt.",
      "Auf die Akustikdecke verzichten wir.",
      "Die Baureinigung wird nicht mehr benötigt.",
    ]) {
      expect(detectSignals(text)[0]?.kind, text).toBe("cancelled");
    }
  });

  it("erkennt kostenlose Leistungen", () => {
    for (const text of [
      "Die zusätzliche Silikonfuge machen wir Ihnen auf Kulanz.",
      "Der Austausch der Blende erfolgt kostenlos.",
      "Die Umplanung der Wand ist ohne Mehrkosten für Sie.",
    ]) {
      expect(detectSignals(text)[0]?.kind, text).toBe("free");
    }
  });

  it("liest zusätzliche Stunden", () => {
    const [signal] = detectSignals(
      "Für die Bleieinlage im Röntgenraum entsteht ein Mehraufwand von ca. 6 Stunden.",
    );
    expect(signal).toMatchObject({ kind: "extra", hours: 6 });
    expect(signal?.topics).toContain("Bleieinlage");
  });

  it("kennzeichnet unverbindliche Anfragen", () => {
    const [signal] = detectSignals("Was würde eine zusätzliche Glastrennwand kosten?");
    expect(signal).toMatchObject({ kind: "extra", pending: true });
  });

  it.each([
    "Vielen Dank für die schnelle Arbeit.",
    "Außerdem möchte ich mich für den Termin am Montag bedanken.",
    "Zusätzliche Kosten entstehen Ihnen dadurch nicht.",
    "Mit freundlichen Grüßen\nSabine Lindner",
    "Die Rechnung schicken Sie bitte an die neue Adresse.",
    "Wir melden uns nächste Woche noch einmal.",
  ])("schlägt bei Alltagssätzen nicht an: %j", (text) => {
    expect(detectSignals(text)).toEqual([]);
  });
});

describe("detectSignals: Umlaute am Wortanfang", () => {
  // \b kennt in JavaScript keine Umlaute. Ohne Sonderbehandlung gingen diese Fälle verloren.
  it("erkennt „über der Theke“ als Ort, nicht als Gegenstand", () => {
    const [signal] = detectSignals("Bitte nehmen Sie noch eine Beleuchtung über der Theke dazu, die 620,00 € sind in Ordnung.");
    expect(signal).toMatchObject({ kind: "extra", amount: 620, approved: true, objects: ["Beleuchtung"] });
  });

  it("erkennt „übernehmen wir selbst“ und „überlegen wir noch“", () => {
    expect(detectSignals("Die Endreinigung übernehmen wir jetzt selbst.")[0]?.kind).toBe("cancelled");
    expect(detectSignals("Eine zusätzliche Markise überlegen wir noch, bitte erst einmal nur einplanen.")[0]?.pending).toBe(true);
  });

  it("hält Fragewörter nicht für eine Leistung", () => {
    expect(detectSignals("Was würde eine zusätzliche Markise kosten?")[0]?.objects).toEqual(["Markise"]);
    expect(detectSignals("Wie teuer wäre noch eine Glastür, bitte?")[0]?.objects).toEqual(["Glastür"]);
  });
});
