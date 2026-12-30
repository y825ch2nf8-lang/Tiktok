import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkReadiness, runAnalysis, type AiAnalyzer } from "@/analysis/run";
import type { ComparableFinding } from "@/analysis/merge";
import { DataError, type AnalysisOutcome } from "@/data/repository";
import { toDataError } from "@/data/supabase/errors";
import { RUN_COLUMNS, toRun, type RunRow } from "@/data/supabase/rows";
import type { DocumentKind, ExtractionStatus } from "@/domain/types";

interface DocumentTextRow {
  id: string;
  kind: DocumentKind;
  file_name: string;
  extraction_status: ExtractionStatus;
  extracted_text: string;
}

/** Holt das Ergebnis oder wirft eine verständliche Meldung. */
async function must<T>(request: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await request;
  if (error) throw toDataError(error);
  return data as T;
}

/**
 * Prüft ein Projekt mit der Sitzung des Nutzers. Die Zugriffsregeln der Datenbank gelten also auch hier:
 * Fremde Projekte sind nicht sichtbar, und nur die Datenbankfunktionen dürfen Hinweise anlegen.
 */
export async function analyzeProject(client: SupabaseClient, projectId: string, ai: AiAnalyzer | null): Promise<AnalysisOutcome> {
  const project = await must<{ hourly_rate: number | null } | null>(
    client.from("projects").select("hourly_rate").eq("id", projectId).maybeSingle(),
  );
  if (!project) throw new DataError("Dieses Projekt wurde nicht gefunden.", "not_found");

  const documents = await must<DocumentTextRow[]>(
    client
      .from("documents")
      .select("id, kind, file_name, extraction_status, extracted_text")
      .eq("project_id", projectId)
      .order("created_at")
      .limit(200),
  );
  const readiness = checkReadiness(documents.map((row) => ({ kind: row.kind, extractionStatus: row.extraction_status })));
  if (!readiness.ready) throw new DataError(readiness.missing.join(" "), "invalid");

  const runId = await must<string>(
    client.rpc("start_analysis_run", { target_project: projectId, run_engine: ai ? "openai" : "rules", run_model: ai?.model ?? null }),
  );
  try {
    const decided = await must<ComparableFinding[]>(
      client.from("findings").select("category, title, evidence, amount").eq("project_id", projectId).neq("status", "open"),
    );
    const readable = documents.filter((row) => row.extraction_status === "done");
    const result = await runAnalysis(
      {
        hourlyRate: project.hourly_rate,
        documents: readable.map((row) => ({ id: row.id, kind: row.kind, fileName: row.file_name, text: row.extracted_text })),
      },
      decided,
      ai,
    );
    const newFindings = await must<number>(
      client.rpc("store_analysis_result", {
        target_run: runId,
        final_engine: result.engine,
        final_model: result.model,
        documents: readable.length,
        result_notes: result.notes,
        result_findings: result.findings.map((finding) => ({
          engine: finding.engine,
          category: finding.category,
          title: finding.title.slice(0, 300),
          what_found: finding.whatFound.slice(0, 4000),
          why_notable: finding.whyNotable.slice(0, 4000),
          evidence: finding.evidence,
          amount: finding.amount,
          amount_basis: finding.amountBasis.slice(0, 2000),
          direction: finding.direction,
          confidence: Math.round(finding.confidence),
          confidence_reason: finding.confidenceReason.slice(0, 2000),
          fingerprint: finding.fingerprint,
        })),
      }),
    );
    const run = await must<RunRow>(client.from("analysis_runs").select(RUN_COLUMNS).eq("id", runId).single());
    return { run: toRun(run), newFindings, notice: result.notice };
  } catch (error) {
    // Den Lauf freigeben, sonst wäre das Projekt fünf Minuten lang gesperrt.
    await client.rpc("fail_analysis_run", { target_run: runId });
    throw error;
  }
}
