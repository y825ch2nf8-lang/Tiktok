"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useAction } from "@/data/queries";
import type { AnalysisOutcome } from "@/data/repository";
import type { Id } from "@/domain/types";
import { count } from "@/lib/format";

/** Liegt in der Projektseite, damit eine laufende Prüfung beim Wechsel des Reiters sichtbar bleibt. */
export function useAnalysis(projectId: Id) {
  const toast = useToast();
  const [outcome, setOutcome] = useState<AnalysisOutcome | null>(null);
  const run = useAction((repository, id: Id) => repository.runAnalysis(id), ["findings", "runs", "projects"], { silent: true });
  const start = async () => {
    setOutcome(null);
    try {
      const result = await run.mutateAsync(projectId);
      setOutcome(result);
      toast.success(result.newFindings > 0 ? `Prüfung fertig: ${count(result.newFindings, "Hinweis", "Hinweise")}` : "Prüfung fertig: keine neuen Hinweise");
    } catch {
      // Die Meldung steht im Reiter „KI-Prüfung“.
    }
  };
  return { start: () => void start(), running: run.isPending, error: run.error, outcome };
}

export type Analysis = ReturnType<typeof useAnalysis>;
