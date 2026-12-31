import type { AnalysisEngine, FindingStatus } from "@/domain/types";
import { prepareFindings, type ComparableFinding, type PreparedFinding } from "./merge";
import { runRules } from "./rules";
import type { AnalysisInput, AnalysisResult } from "./types";

/** KI-Prüfung, wie sie src/server/openai.ts bereitstellt. */
export interface AiAnalyzer {
  model: string;
  analyze(input: AnalysisInput): Promise<AnalysisResult>;
}

export interface CombinedResult {
  engine: AnalysisEngine;
  model: string | null;
  findings: PreparedFinding[];
  notes: string[];
  /** Verständlicher Hinweis, wenn die KI nicht genutzt werden konnte. */
  notice: string | null;
}

/** Fehler der KI mit einer Meldung, die Nutzer verstehen. */
export class AiUnavailableError extends Error {}

/** Hinweis aus einer früheren Prüfung. */
export type ExistingFinding = ComparableFinding & { engine: AnalysisEngine; status: FindingStatus };

/** Ein neues Ergebnis ersetzt offene Hinweise. Hat die KI nicht mitgeprüft, bleiben ihre früheren Hinweise stehen. */
export const isReplacedBy = (engine: AnalysisEngine, finding: Pick<ExistingFinding, "engine" | "status">): boolean =>
  finding.status === "open" && (engine === "openai" || finding.engine === "rules");

/**
 * Die eingebaute Regelprüfung läuft immer, weil sie beim Rechnen nichts übersieht.
 * Die KI ergänzt, was zwischen den Zeilen steht. Fällt sie aus, bleibt das Regelergebnis.
 */
export async function runAnalysis(input: AnalysisInput, existing: ExistingFinding[], ai: AiAnalyzer | null): Promise<CombinedResult> {
  const texts = new Map(input.documents.map((document) => [document.id, document.text]));
  const rules = runRules(input);
  let aiResult: AnalysisResult | null = null;
  let notice: string | null = null;

  if (ai) {
    try {
      aiResult = await ai.analyze(input);
    } catch (error) {
      notice = `${error instanceof AiUnavailableError ? error.message : "Die KI-Prüfung ist fehlgeschlagen."} Sie sehen das Ergebnis der eingebauten Regelprüfung.`;
      if (existing.some((finding) => finding.engine === "openai" && finding.status === "open")) notice += " Frühere KI-Hinweise bleiben stehen.";
      if (!(error instanceof AiUnavailableError)) console.error("KI-Prüfung fehlgeschlagen", error);
    }
  }

  const engine = aiResult ? "openai" : "rules";
  return {
    engine,
    model: aiResult && ai ? ai.model : null,
    findings: prepareFindings(
      [...(aiResult ? [{ engine: "openai" as const, findings: aiResult.findings }] : []), { engine: "rules", findings: rules.findings }],
      existing.filter((finding) => !isReplacedBy(engine, finding)),
      texts,
    ),
    notes: [...new Set([...(aiResult?.notes ?? []), ...rules.notes])],
    notice,
  };
}
