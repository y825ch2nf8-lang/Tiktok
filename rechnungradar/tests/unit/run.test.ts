import { describe, expect, it } from "vitest";
import { AiUnavailableError, isReplacedBy, runAnalysis, type AiAnalyzer, type ExistingFinding } from "@/analysis/run";
import type { AnalysisInput, DraftFinding } from "@/analysis/types";
import { checkReadiness } from "@/domain/readiness";
import type { DocumentKind, ExtractionStatus } from "@/domain/types";

const quote = "zusätzlich eine zweite Steckdose am Waschtisch. Der Aufpreis von 180,00 € ist in Ordnung";
const input: AnalysisInput = {
  hourlyRate: null,
  documents: [
    { id: "angebot", kind: "offer", fileName: "Angebot.pdf", text: "Pos. 1 Fliesen verlegen 10 m² 50,00 € 500,00 €\nNettobetrag 500,00 €" },
    { id: "mail", kind: "email", fileName: "Mail.eml", text: `Guten Tag,\nbitte setzen Sie ${quote}.\nViele Grüße` },
    { id: "rechnung", kind: "invoice", fileName: "Rechnung.pdf", text: "Pos. 1 Fliesen verlegen 10 m² 50,00 € 500,00 €\nNettobetrag 500,00 €" },
  ],
};
const fromAi: DraftFinding = {
  category: "unbilled_extra", title: "Zweite Steckdose am Waschtisch", whatFound: "", whyNotable: "", evidence: [{ documentId: "mail", quote, verified: true }],
  amount: 180, amountBasis: "", direction: "underbilled", confidence: 90, confidenceReason: "",
};
const working: AiAnalyzer = { model: "test", analyze: async () => ({ findings: [fromAi], notes: [] }) };
const broken: AiAnalyzer = { model: "test", analyze: () => Promise.reject(new AiUnavailableError("Die KI ist gerade nicht erreichbar.")) };
const earlier: ExistingFinding = { ...fromAi, engine: "openai", status: "open" };

describe("Prüfung ohne erreichbare KI", () => {
  it("die Regeln finden die Steckdose auch allein", async () => {
    const result = await runAnalysis(input, [], null);
    expect(result).toMatchObject({ engine: "rules", model: null, notice: null });
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ engine: "rules", amount: 180 });
  });

  it("behält frühere KI-Hinweise und meldet sie nicht doppelt", async () => {
    const result = await runAnalysis(input, [earlier], broken);
    expect(result.engine).toBe("rules");
    expect(result.findings).toEqual([]);
    expect(isReplacedBy(result.engine, earlier)).toBe(false);
    expect(result.notice).toBe("Die KI ist gerade nicht erreichbar. Sie sehen das Ergebnis der eingebauten Regelprüfung. Frühere KI-Hinweise bleiben stehen.");
  });

  it("ersetzt offene Hinweise, sobald die KI wieder mitprüft, entschiedene nie", async () => {
    const result = await runAnalysis(input, [earlier], working);
    expect(result).toMatchObject({ engine: "openai", model: "test", notice: null });
    expect(result.findings.map(({ engine, title }) => [engine, title])).toEqual([["openai", fromAi.title]]);
    expect(isReplacedBy("openai", earlier)).toBe(true);

    const decided: ExistingFinding = { ...earlier, status: "rejected" };
    expect((await runAnalysis(input, [decided], working)).findings).toEqual([]);
    expect(isReplacedBy("openai", decided)).toBe(false);
  });
});

describe("Ist ein Projekt bereit für die Prüfung?", () => {
  const check = (...kinds: Array<DocumentKind | [DocumentKind, ExtractionStatus]>) =>
    checkReadiness(kinds.map((entry) => (Array.isArray(entry) ? { kind: entry[0], extractionStatus: entry[1] } : { kind: entry, extractionStatus: "done" })));

  it("braucht zwei Seiten zum Vergleichen", () => {
    expect(check()).toMatchObject({ ready: false, missing: [expect.stringContaining("Angebot"), expect.stringContaining("Rechnung")] });
    expect(check("offer").missing).toEqual([expect.stringContaining("Es fehlt eine Rechnung")]);
    expect(check("invoice").missing).toEqual([expect.stringContaining("Es fehlt ein Angebot")]);
    expect(check("offer", "invoice")).toEqual({ ready: true, gaps: [], missing: [], hints: [] });
  });

  it("sagt, wenn etwas nur eingeschränkt geht", () => {
    expect(check("offer", "email").hints).toEqual([expect.stringContaining("Vorprüfung")]);
    expect(check("invoice", "timesheet").hints).toEqual([expect.stringContaining("Ohne Angebot oder Auftrag")]);
    expect(check("offer", "invoice", ["email", "no_text"]).hints).toEqual(["1 Dokument ohne lesbaren Text wird nicht geprüft."]);
  });

  it("zählt unlesbare Dokumente nicht mit", () => {
    expect(check("offer", ["invoice", "no_text"]).ready).toBe(false);
  });
});
