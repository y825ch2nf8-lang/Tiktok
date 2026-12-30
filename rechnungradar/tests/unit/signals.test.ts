import { describe, expect, it } from "vitest";
import { detectSignals, splitSentences } from "@/analysis/signals";

describe("splitSentences", () => {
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
