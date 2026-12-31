"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useAction } from "@/data/queries";
import type { AnalysisOutcome } from "@/data/repository";
import { usePublicConfig, useWorkspace } from "@/data/workspace";
import type { Id } from "@/domain/types";
import { count } from "@/lib/format";

/** So lange ist der Vergleich mindestens zu sehen. Die Regelprüfung allein wäre schneller vorbei, als man lesen kann, was verglichen wird. */
const SHOWN_MS = 2600;

const pause = () => {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return new Promise((resolve) => window.setTimeout(resolve, calm ? 500 : SHOWN_MS));
};

/** true, wenn ein KI-Dienst verbunden ist. Sonst arbeitet die eingebaute Regelprüfung, und das sagt die Oberfläche auch. */
export function useAiAvailable(): boolean {
  const { mode } = useWorkspace();
  const { aiAvailable, demoAiAvailable } = usePublicConfig();
  return mode === "demo" ? demoAiAvailable : aiAvailable;
}

/**
 * Liegt in der Projektseite, damit eine laufende Prüfung beim Wechsel des Schritts weiterläuft.
 * watching = false meldet das Ergebnis zusätzlich am Rand, weil man gerade woanders ist.
 */
export function useAnalysis(projectId: Id, watching: boolean) {
  const toast = useToast();
  const ai = useAiAvailable();
  const [outcome, setOutcome] = useState<AnalysisOutcome | null>(null);
  const [running, setRunning] = useState(false);
  const run = useAction((repository, id: Id) => repository.runAnalysis(id), ["findings", "runs", "projects"], { silent: true });
  const isWatching = useRef(watching);
  useEffect(() => {
    isWatching.current = watching;
  }, [watching]);

  const start = async () => {
    setOutcome(null);
    setRunning(true);
    try {
      // Die Regelprüfung startet nach der Anzeige, sonst springt die Zahl im Menü schon vor dem Ergebnis.
      if (!ai) await pause();
      const result = await run.mutateAsync(projectId);
      setOutcome(result);
      if (!isWatching.current) toast.success(result.newFindings > 0 ? `Prüfung fertig: ${count(result.newFindings, "Hinweis", "Hinweise")}` : "Prüfung fertig: keine neuen Hinweise");
    } catch {
      if (!isWatching.current) toast.error("Die Prüfung hat nicht geklappt. Den Grund sehen Sie im Schritt „KI-Prüfung“.");
    }
    setRunning(false);
  };
  return { start: () => void start(), running, error: run.error, outcome };
}

export type Analysis = ReturnType<typeof useAnalysis>;
