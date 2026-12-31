import { describe, expect, it } from "vitest";
import { runRules } from "@/analysis/rules";
import { locateQuote } from "@/analysis/quotes";
import type { AnalysisDocument, AnalysisResult } from "@/analysis/types";
import type { DocumentKind } from "@/domain/types";
import { formatEuro } from "@/lib/format";

let counter = 0;
function doc(kind: DocumentKind, text: string, fileName = `${kind}.pdf`): AnalysisDocument {
  counter += 1;
  return { id: `doc-${counter}`, kind, fileName, text };
}

function check(documents: AnalysisDocument[], hourlyRate: number | null = null): AnalysisResult {
  const result = runRules({ hourlyRate, documents });
  // Jede Aussage muss belegbar sein: Jedes Zitat steht wörtlich im genannten Dokument.
  for (const finding of result.findings) {
    expect(finding.evidence.length, finding.title).toBeGreaterThan(0);
    for (const evidence of finding.evidence) {
      const source = documents.find((candidate) => candidate.id === evidence.documentId);
      expect(source, finding.title).toBeDefined();
      expect(locateQuote(source?.text ?? "", evidence.quote), `${finding.title}: ${evidence.quote}`).not.toBeNull();
    }
    expect(finding.whatFound).not.toBe("");
    expect(finding.whyNotable).not.toBe("");
    expect(finding.confidenceReason).not.toBe("");
    expect(finding.confidence).toBeGreaterThanOrEqual(5);
    expect(finding.confidence).toBeLessThanOrEqual(97);
  }
  return result;
}

const find = (result: AnalysisResult, text: string) =>
  result.findings.find((finding) => `${finding.title} ${finding.whatFound}`.includes(text));

const OFFER = `Angebot
Angebotsnummer: AN-2026-041
Datum: 14.07.2026
Pos.\tBezeichnung\tMenge\tEinheit\tEinzelpreis\tGesamt
1\tDemontage Altbad inkl. Entsorgung\t1\tpsch\t1.850,00 €\t1.850,00 €
2\tWandfliesen verlegen 30x60\t28\tm²\t64,00 €\t1.792,00 €
3\tHandtuchheizkörper liefern und anschließen\t1\tStk\t540,00 €\t540,00 €
4\tMalerarbeiten Decke\t9\tm²\t18,50 €\t166,50 €
Nettobetrag\t4.348,50 €
Regiestunden werden mit 58,00 €/Std. berechnet.`;

const INVOICE_HEAD = `Schlussrechnung
Rechnungsnummer: RE-2026-087
Datum: 18.09.2026
Pos.\tBezeichnung\tMenge\tEinheit\tEinzelpreis\tGesamt
1\tDemontage Altbad inkl. Entsorgung\t1\tpsch\t1.850,00 €\t1.850,00 €
2\tWandfliesen verlegen 30x60\t28\tm²\t64,00 €\t1.792,00 €`;

describe("runRules: fehlende Positionen", () => {
  it("meldet eine vergessene Position mit Betrag und Beleg", () => {
    const result = check([
      doc("offer", OFFER),
      doc("invoice", `${INVOICE_HEAD}\n3\tMalerarbeiten Decke\t9\tm²\t18,50 €\t166,50 €`),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      category: "missing_position",
      amount: 540,
      direction: "underbilled",
    });
    expect(result.findings[0]?.title).toContain("Handtuchheizkörper");
    expect(result.findings[0]?.confidence).toBeGreaterThanOrEqual(80);
  });

  it("meldet nichts, wenn alles abgerechnet ist", () => {
    const result = check([
      doc("offer", OFFER),
      doc(
        "invoice",
        `${INVOICE_HEAD}\n3\tHandtuchheizkörper\t1\tStk\t540,00 €\t540,00 €\n4\tMalerarbeiten Decke\t9\tm²\t18,50 €\t166,50 €\nNettobetrag\t4.348,50 €`,
      ),
    ]);
    expect(result.findings).toEqual([]);
  });

  it("meldet entfallene Leistungen nicht, sondern nennt den Grund", () => {
    const result = check([
      doc("offer", OFFER),
      doc("email", "Datum: 20.08.2026\n\nDie Decke streichen wir doch selbst, das können Sie weglassen."),
      doc("invoice", `${INVOICE_HEAD}\n3\tHandtuchheizkörper\t1\tStk\t540,00 €\t540,00 €`),
    ]);
    expect(result.findings).toEqual([]);
    expect(result.notes.join(" ")).toContain("Malerarbeiten Decke");
    expect(result.notes.join(" ")).toContain("20.08.2026");
  });

  it("meldet, wenn eine entfallene Leistung trotzdem berechnet wurde", () => {
    const result = check([
      doc("offer", OFFER),
      doc("email", "Die Decke streichen wir doch selbst, das können Sie weglassen."),
      doc(
        "invoice",
        `${INVOICE_HEAD}\n3\tHandtuchheizkörper\t1\tStk\t540,00 €\t540,00 €\n4\tMalerarbeiten Decke\t9\tm²\t18,50 €\t166,50 €`,
      ),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ category: "unclear", direction: "overbilled", amount: 166.5 });
  });

  it("akzeptiert eine Pauschale, die sich auf das Angebot bezieht", () => {
    const result = check([
      doc("offer", OFFER),
      doc("invoice", "Rechnung RE-2026-088\n1  Leistungen gemäß Angebot AN-2026-041  1 psch  4.348,50 €  4.348,50 €"),
    ]);
    expect(result.findings).toEqual([]);
  });

  it("meldet die Differenz, wenn die Pauschale niedriger ist als das Angebot", () => {
    const result = check([
      doc("offer", OFFER),
      doc("invoice", "Rechnung RE-2026-088\n1  Leistungen gemäß Angebot AN-2026-041  1 psch  4.000,00 €  4.000,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ category: "offer_invoice_deviation", amount: 348.5 });
  });

  it("erkennt zusammengefasste Positionen", () => {
    const result = check([
      doc(
        "offer",
        "Angebot\n1  Wandfliesen verlegen  28 m²  64,00 €  1.792,00 €\n2  Bodenfliesen verlegen  9 m²  72,00 €  648,00 €",
      ),
      doc("invoice", "Rechnung\n1  Wand- und Bodenfliesen verlegt  1 psch  2.440,00 €  2.440,00 €"),
    ]);
    expect(result.findings).toEqual([]);
    expect(result.notes.join(" ")).toContain("zusammengefasst");
  });

  it("meldet optionale Positionen nicht als vergessen", () => {
    const result = check([
      doc(
        "offer",
        "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €\n2  Optional: Spiegelschrank  1 Stk  620,00 €  620,00 €",
      ),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
    ]);
    expect(result.findings).toEqual([]);
    expect(result.notes.join(" ")).toContain("Spiegelschrank");
  });

  it("ist vorsichtiger, wenn es nur eine Abschlagsrechnung gibt", () => {
    const partial = check([
      doc("offer", OFFER),
      doc("invoice", "Abschlagsrechnung 1\n1  Demontage Altbad inkl. Entsorgung  1 psch  1.850,00 €  1.850,00 €"),
    ]);
    expect(partial.findings.length).toBeGreaterThan(0);
    for (const finding of partial.findings) expect(finding.confidence).toBeLessThan(55);
  });

  it("zählt Abschlags- und Schlussrechnung zusammen", () => {
    const result = check([
      doc("offer", "Angebot\n1  Kabel verlegen  100 m  4,00 €  400,00 €"),
      doc("invoice", "Abschlagsrechnung\n1  Kabel verlegen  60 m  4,00 €  240,00 €"),
      doc("invoice", "Rechnung\n1  Kabel verlegen  40 m  4,00 €  160,00 €"),
    ]);
    expect(result.findings).toEqual([]);
  });
});

describe("runRules: Mengen und Preise", () => {
  it("schreibt Mengen in richtigem Deutsch", () => {
    const offer = "Angebot\n1  Schallschutztüren liefern und einbauen  4 Stk  1.180,00 €  4.720,00 €";
    const reasonFor = (billed: number) =>
      check([doc("offer", offer), doc("invoice", `Rechnung RE-1\n1  Schallschutztüren liefern und einbauen  ${billed} Stk  1.180,00 €  ${formatEuro(billed * 1180)}`)]).findings[0];
    expect(reasonFor(3)).toMatchObject({ whyNotable: "In der Rechnung fehlt 1 Stk.", whatFound: "Vereinbart waren 4 Stk, berechnet wurden 3 Stk." });
    expect(reasonFor(1)).toMatchObject({ whyNotable: "In der Rechnung fehlen 3 Stk.", whatFound: "Vereinbart waren 4 Stk, berechnet wurde 1 Stk." });
    expect(reasonFor(5)?.whyNotable).toMatch(/^Es wurde 1 Stk mehr berechnet/);
  });

  it("meldet zu wenig berechnete Mengen", () => {
    const result = check([
      doc("offer", "Angebot\n1  Schallschutztüren liefern und einbauen  3 Stk  1.180,00 €  3.540,00 €"),
      doc("invoice", "Rechnung\n1  Schallschutztüren  2 Stk  1.180,00 €  2.360,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      category: "offer_invoice_deviation",
      amount: 1180,
      direction: "underbilled",
    });
  });

  it("meldet einen niedrigeren Einzelpreis", () => {
    const result = check([
      doc("offer", "Angebot\n1  Vinylboden verlegen  124 m²  42,00 €  5.208,00 €"),
      doc("invoice", "Rechnung\n1  Vinylboden verlegt  124 m²  39,50 €  4.898,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ amount: 310, direction: "underbilled" });
  });

  it("zählt zu viel Berechnetes nicht als mögliches Zusatzvolumen", () => {
    const result = check([
      doc("offer", "Angebot\n1  Vinylboden verlegen  100 m²  42,00 €  4.200,00 €"),
      doc("invoice", "Rechnung\n1  Vinylboden verlegt  110 m²  42,00 €  4.620,00 €"),
    ]);
    expect(result.findings[0]).toMatchObject({ direction: "overbilled", amount: 420 });
  });

  it("verbindet eine geänderte Stückzahl aus der E-Mail mit dem Einzelpreis", () => {
    const result = check([
      doc("offer", "Angebot\n1  Netzwerkdose Cat 7 setzen  12 Stk  48,00 €  576,00 €"),
      doc("email", "Statt 12 brauchen wir bitte 16 Netzwerkdosen im Empfang."),
      doc("invoice", "Rechnung\n1  Netzwerkdosen Cat 7  12 Stk  48,00 €  576,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ category: "scope_change", amount: 192 });
  });

  it("schweigt, wenn die geänderte Stückzahl schon berechnet ist", () => {
    const result = check([
      doc("offer", "Angebot\n1  Netzwerkdose Cat 7 setzen  12 Stk  48,00 €  576,00 €"),
      doc("email", "Statt 12 brauchen wir bitte 16 Netzwerkdosen im Empfang."),
      doc("invoice", "Rechnung\n1  Netzwerkdosen Cat 7  16 Stk  48,00 €  768,00 €"),
    ]);
    expect(result.findings).toEqual([]);
  });
});

describe("runRules: Zusatzleistungen", () => {
  const change = `Nachtrag 1
Nachtragsnummer: NT-2026-01
Datum: 12.08.2026
1  Beleuchtete Wandnische in der Dusche  1 Stk  480,00 €  480,00 €
2  Elektrische Fußbodenheizung  6 m²  95,00 €  570,00 €`;

  it("findet einen Nachtrag, der in der Rechnung fehlt", () => {
    const result = check([
      doc("offer", OFFER),
      doc("change", change),
      doc(
        "invoice",
        `${INVOICE_HEAD}\n3\tHandtuchheizkörper\t1\tStk\t540,00 €\t540,00 €\n4\tMalerarbeiten Decke\t9\tm²\t18,50 €\t166,50 €\n5\tFußbodenheizung elektrisch\t6\tm²\t95,00 €\t570,00 €`,
      ),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ category: "unbilled_extra", amount: 480 });
    expect(result.findings[0]?.title).toContain("Wandnische");
  });

  it("meldet einen Zusatzwunsch aus einer E-Mail ohne Betrag als Änderung am Umfang", () => {
    const result = check([
      doc("offer", OFFER),
      doc("email", "Könnten Sie bitte zusätzlich eine zweite Steckdose am Waschtisch setzen?"),
      doc(
        "invoice",
        `${INVOICE_HEAD}\n3\tHandtuchheizkörper\t1\tStk\t540,00 €\t540,00 €\n4\tMalerarbeiten Decke\t9\tm²\t18,50 €\t166,50 €`,
      ),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ category: "scope_change", amount: null });
    expect(result.findings[0]?.title).toContain("Steckdose");
  });

  it("meldet dieselbe Zusatzleistung nicht doppelt, wenn sie in E-Mail und Nachtrag steht", () => {
    const result = check([
      doc("offer", "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
      doc("email", "Bitte noch eine beleuchtete Wandnische in der Dusche dazunehmen, 480,00 € sind in Ordnung."),
      doc("change", "Nachtrag 1\n1  Beleuchtete Wandnische in der Dusche  1 Stk  480,00 €  480,00 €"),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
  });

  it("meldet Kulanz nicht als vergessen", () => {
    const result = check([
      doc("offer", "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
      doc("change", "Nachtrag 1\n1  Türblatt nachlackieren  1 Stk  90,00 €  90,00 €"),
      doc("email", "Das Nachlackieren vom Türblatt machen wir auf Kulanz."),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
    ]);
    expect(result.findings).toEqual([]);
    expect(result.notes.join(" ")).toContain("Türblatt");
  });

  it("stuft unverbindliche Anfragen als unsicher ein", () => {
    const result = check([
      doc("offer", "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
      doc("email", "Was würde eine zusätzliche Glastrennwand kosten?"),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
    ]);
    expect(result.findings[0]?.confidence).toBeLessThan(45);
  });
});

describe("runRules: Stunden", () => {
  const sheet = `Stundennachweis Regie
Datum\tMitarbeiter\tTätigkeit\tStunden
18.08.2026\tM. Krüger\tEstrich ausgleichen\t4,5
19.08.2026\tM. Krüger\tRohrleitung versetzen\t7
Summe\t\t\t11,5`;

  it("rechnet nicht berechnete Stunden mit dem Satz aus der Rechnung aus", () => {
    const result = check([
      doc("offer", "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
      doc("timesheet", sheet),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  760,00 €\n2  Regiestunden  8 Std  58,00 €  464,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ category: "extra_hours", amount: 203 });
  });

  it("nimmt den vereinbarten Satz aus dem Angebot, wenn die Rechnung keine Stunden enthält", () => {
    const result = check([
      doc("offer", "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €\nRegiestunden werden mit 58,00 €/Std. berechnet."),
      doc("timesheet", sheet),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
    ]);
    expect(find(result, "11,5")).toMatchObject({ category: "extra_hours", amount: 667 });
  });

  it("nimmt sonst den Satz aus dem Projekt und lässt den Betrag offen, wenn es keinen gibt", () => {
    const documents = [
      doc("offer", "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
      doc("timesheet", sheet),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
    ];
    expect(check(documents, 60).findings[0]?.amount).toBe(690);
    expect(check(documents, null).findings[0]?.amount).toBeNull();
  });

  it("ist vorsichtig, wenn der Nachweis nicht sagt, ob die Stunden im Festpreis stecken", () => {
    const result = check(
      [
        doc("offer", "Angebot\n1  Wände stellen  1 psch  4.000,00 €  4.000,00 €"),
        doc("timesheet", "Datum\tTätigkeit\tStunden\n01.10.2026\tWände stellen\t8\n02.10.2026\tWände stellen\t8"),
        doc("invoice", "Rechnung\n1  Wände stellen  1 psch  4.000,00 €  4.000,00 €"),
      ],
      58,
    );
    expect(result.findings[0]?.confidence).toBeLessThan(55);
  });
});

describe("runRules: zugesagter Festbetrag und Stundenzettel", () => {
  it("verliert einen zugesagten Betrag nicht, nur weil der Stundenzettel denselben Ort nennt", () => {
    const result = check([
      doc("offer", "Angebot\n1  Theke liefern und montieren  1 psch  6.900,00 €  6.900,00 €\nRegiestunden werden mit 57,00 €/Std. berechnet."),
      doc("email", "Bitte nehmen Sie noch eine Beleuchtung über der Theke dazu, die 620,00 € sind in Ordnung."),
      doc("timesheet", "Regiearbeiten\nDatum\tTätigkeit\tStunden\n01.12.2026\tAltboden ausgleichen\t5\n02.12.2026\tUnterkonstruktion Theke\t4"),
    ]);
    expect(result.findings.map((finding) => finding.amount).sort()).toEqual([513, 620]);
  });
});

describe("runRules: Widersprüche", () => {
  it("findet Rechenfehler in der Rechnung", () => {
    const result = check([
      doc("offer", "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  706,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ category: "unclear", amount: 54, direction: "underbilled" });
  });

  it("findet widersprüchliche Stundensätze", () => {
    const result = check([
      doc("offer", "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €\nStundensatz für Zusatzarbeiten 62,00 €/Std."),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  760,00 €\n2  Regiestunden  10 Std  58,00 €  580,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ amount: 40, direction: "underbilled" });
    expect(result.findings[0]?.whatFound).toContain("62,00");
  });

  it("weist auf Positionen ohne Grundlage hin", () => {
    const result = check([
      doc("offer", "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  760,00 €\n2  Gerüst aufstellen  1 psch  890,00 €  890,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      category: "offer_invoice_deviation",
      direction: "overbilled",
      amount: 890,
    });
  });

  it("fragt bei „nach Aufwand“ nach, wenn nichts berechnet wurde", () => {
    const result = check([
      doc("offer", "Angebot\n1  Malerarbeiten  80 m²  9,50 €  760,00 €\n2  Kernbohrungen  nach Aufwand"),
      doc("invoice", "Rechnung\n1  Malerarbeiten  80 m²  9,50 €  760,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ category: "unclear", amount: null });
    expect(result.findings[0]?.title).toContain("Kernbohrungen");
  });
});

describe("runRules: ohne Rechnung", () => {
  it("listet Zusatzleistungen für die Schlussrechnung und verdächtigt keine Angebotspositionen", () => {
    const result = check([
      doc("offer", OFFER),
      doc("change", "Nachtrag 1\n1  Beleuchtete Wandnische  1 Stk  480,00 €  480,00 €"),
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ category: "unbilled_extra", amount: 480 });
    expect(result.findings[0]?.whyNotable).toContain("noch keine Rechnung");
    expect(result.notes.join(" ")).toContain("Rechnung");
  });

  it("kommt mit leeren und unlesbaren Dokumenten zurecht", () => {
    expect(check([]).findings).toEqual([]);
    expect(check([doc("offer", ""), doc("invoice", "   ")]).findings).toEqual([]);
    expect(check([doc("offer", "%%%% \u0000 @@"), doc("invoice", "#####")]).findings).toEqual([]);
  });
});
