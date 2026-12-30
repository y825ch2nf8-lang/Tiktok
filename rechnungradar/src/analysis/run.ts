import { documentKindLabel } from "@/domain/labels";
import type { AnalysisEngine, DocumentKind, ExtractionStatus, FindingStatus } from "@/domain/types";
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

export interface Readiness {
  ready: boolean;
  /** Was für eine Prüfung noch fehlt, in ganzen Sätzen. */
  missing: string[];
  /** Hinweise, die die Prüfung nicht verhindern. */
  hints: string[];
}

const BASELINE: DocumentKind[] = ["offer", "order"];
const WORK: DocumentKind[] = ["change", "email", "timesheet"];

/** Lohnt sich eine Prüfung schon? Verglichen werden kann nur, was mindestens zwei Seiten hat. */
export function checkReadiness(documents: Array<{ kind: DocumentKind; extractionStatus: ExtractionStatus }>): Readiness {
  const readable = documents.filter((document) => document.extractionStatus === "done");
  const has = (kinds: DocumentKind[]) => readable.some((document) => kinds.includes(document.kind));
  const missing: string[] = [];
  const hints: string[] = [];

  const hasInvoice = has(["invoice"]);
  const hasBaseline = has(BASELINE);
  const hasWork = has(WORK);
  if (readable.length < 2 || (!hasBaseline && !hasWork)) {
    if (!hasBaseline) missing.push(`Es fehlt ein ${documentKindLabel.offer} oder ein ${documentKindLabel.order}.`);
    if (!hasInvoice && !hasWork) missing.push("Es fehlt eine Rechnung, eine E-Mail, ein Änderungswunsch oder ein Stundennachweis.");
  } else if (!hasInvoice) {
    hints.push("Ohne Rechnung ist das eine Vorprüfung: Sie sehen, was in die Schlussrechnung gehört.");
  } else if (!hasBaseline) {
    hints.push("Ohne Angebot oder Auftrag lassen sich vereinbarte Positionen nicht vergleichen.");
  }
  const unread = documents.length - readable.length;
  if (unread > 0) {
    hints.push(unread === 1 ? "1 Dokument ohne lesbaren Text wird nicht geprüft." : `${unread} Dokumente ohne lesbaren Text werden nicht geprüft.`);
  }
  return { ready: missing.length === 0, missing, hints };
}
