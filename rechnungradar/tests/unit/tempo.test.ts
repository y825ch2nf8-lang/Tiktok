import { describe, expect, it } from "vitest";
import { classifyDocument, extractFacts } from "@/analysis/facts";
import { runRules } from "@/analysis/rules";
import { DOCUMENT_KINDS } from "@/domain/types";
import { createRedactor } from "@/server/redact";

/**
 * Hochgeladene Dokumente sind fremder Text. Ein Suchmuster, das bei ungewöhnlichen Texten minutenlang rechnet,
 * würde Browser oder Server blockieren. Darum muss auch Unsinn schnell durchlaufen.
 */
const LENGTH = 60_000;
const fill = (part: string) => part.repeat(Math.ceil(LENGTH / part.length)).slice(0, LENGTH);
const ODD_TEXTS: Record<string, string> = {
  "eine lange Zeichenkette": fill("a"),
  "nur Ziffern": fill("7"),
  "nur Leerzeichen": `x${fill(" ")}x`,
  "Tausenderpunkte": fill("1.000."),
  "Beträge ohne Umbruch": fill("12,50 € "),
  "Stunden ohne Umbruch": fill("8,5 Std. "),
  "lauter At-Zeichen": fill("a@"),
  "Bindestriche": `${fill("-")}x`,
  "Tabulatoren": fill("a\t"),
  "Doppelpunkte und Leerzeichen": `x${fill(" : ")}x`,
  "Summen ohne Betrag": fill("gesamt "),
  "Zahlenwechsel": fill("von 3 auf statt 4 "),
  "Großbuchstaben mit Ziffern": fill("DE89 AAAA "),
  "ein Satz ohne Punkt": fill("bitte zusätzlich noch eine Steckdose "),
  "viele kurze Zeilen": fill("1\n"),
  "viele Bestellungen": fill("Bitte noch 2 Stk Regal für 45,00 € liefern.\n"),
};

describe("Tempo bei ungewöhnlichen Texten", () => {
  it.each(Object.entries(ODD_TEXTS))("%s", (_, text) => {
    const slow: string[] = [];
    const measure = (name: string, run: () => unknown) => {
      const start = performance.now();
      run();
      const duration = performance.now() - start;
      if (duration > 2000) slow.push(`${name}: ${Math.round(duration)} ms`);
    };
    measure("Schwärzen", () => createRedactor().redact(text));
    measure("Art erkennen", () => classifyDocument("datei.txt", text));
    for (const kind of DOCUMENT_KINDS) measure(`Eckdaten ${kind}`, () => extractFacts(kind, text));
    const offer = { id: "a", kind: "offer" as const, fileName: "Angebot.pdf", text: "Pos. Bezeichnung Menge Einheit Einzelpreis Gesamt\n1   Regal   2 Stk   45,00 €   90,00 €\nNettobetrag   90,00 €" };
    for (const kind of ["email", "change", "timesheet", "invoice", "offer"] as const) {
      measure(`Regeln ${kind}`, () => runRules({ hourlyRate: 60, documents: [offer, { id: "b", kind, fileName: "x.txt", text }] }));
    }
    expect(slow).toEqual([]);
  });
});
