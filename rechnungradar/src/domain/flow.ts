import { count, formatEuro } from "@/lib/format";
import { checkReadiness, type Gap, type Readiness } from "./readiness";
import { byUrgency, isOutdated, type ProjectSummary } from "./stats";

/**
 * Der Weg eines Projekts in vier Schritten. Diese Datei weiß als einzige, wo es weitergeht.
 * Startseite, Projektliste und Projektseite zeigen deshalb immer denselben nächsten Schritt.
 */
export const STEPS = ["projekt", "dokumente", "pruefung", "hinweise"] as const;
export type Step = (typeof STEPS)[number];

export const stepLabel: Record<Step, string> = {
  projekt: "Projekt",
  dokumente: "Dokumente",
  pruefung: "KI-Prüfung",
  hinweise: "Hinweise",
};

export const stepNumber = (step: Step): number => STEPS.indexOf(step) + 1;

export type Todo = "add_documents" | "complete_documents" | "start_check" | "repeat_check" | "review" | "finished";

export interface Flow {
  /** Der Schritt, in dem es weitergeht. */
  step: Step;
  todo: Todo;
  done: Record<Step, boolean>;
  readiness: Readiness;
}

export function flowOf({ project, documents, totals }: ProjectSummary): Flow {
  const readiness = checkReadiness(documents);
  const reviewed = project.lastReviewedAt !== null;
  const outdated = readiness.ready && isOutdated(project, documents);
  const at = (step: Step, todo: Todo): Flow => ({
    step,
    todo,
    done: { projekt: true, dokumente: readiness.ready || reviewed, pruefung: reviewed && !outdated, hinweise: todo === "finished" },
    readiness,
  });

  if (!reviewed) {
    if (readiness.ready) return at("pruefung", "start_check");
    return at("dokumente", documents.length === 0 ? "add_documents" : "complete_documents");
  }
  if (outdated) return at("pruefung", "repeat_check");
  return at("hinweise", totals.open > 0 ? "review" : "finished");
}

export interface NextAction {
  /** Was zu tun ist, als Überschrift. */
  title: string;
  /** Warum, in ein oder zwei Sätzen. */
  text: string;
  /** Beschriftung für den Weg dorthin, zum Beispiel auf der Startseite. */
  button: string;
  /** Stand in wenigen Worten, für Listen. */
  short: string;
}

const gapShort: Record<Gap, string> = { baseline: "Angebot fehlt noch", counterpart: "Rechnung fehlt noch" };

export function nextActionOf(summary: ProjectSummary): NextAction {
  const { documents, findings, totals } = summary;
  const { todo, readiness } = flowOf(summary);

  switch (todo) {
    case "add_documents":
      return {
        title: "Dokumente hinzufügen",
        text: "Angebot und Rechnung genügen für den Anfang. Mit E-Mails, Nachträgen und Stunden wird die Prüfung genauer.",
        button: "Dokumente hinzufügen",
        short: "Dokumente fehlen noch",
      };
    case "complete_documents": {
      const [gap] = readiness.gaps;
      return {
        title: "Fehlende Dokumente hinzufügen",
        text: [...readiness.missing, ...readiness.hints].join(" "),
        button: "Dokumente hinzufügen",
        short: gap && readiness.gaps.length === 1 ? gapShort[gap] : "Angebot und Rechnung fehlen noch",
      };
    }
    case "start_check":
      return {
        title: "KI-Prüfung starten",
        text: `${count(documents.length, "Dokument liegt", "Dokumente liegen")} bereit. Die Prüfung vergleicht sie und zeigt, was auf der Rechnung fehlen könnte.`,
        button: "Zur KI-Prüfung",
        short: "Bereit zur KI-Prüfung",
      };
    case "repeat_check":
      return {
        title: "Mit den neuen Dokumenten erneut prüfen",
        text: "Seit der letzten Prüfung sind Dokumente dazugekommen. Ihre Entscheidungen bleiben erhalten.",
        button: "Zur KI-Prüfung",
        short: "Neue Dokumente, noch nicht geprüft",
      };
    case "review":
      return {
        title: `${count(totals.open, "Hinweis", "Hinweise")} prüfen`,
        text: totals.openAmount > 0 ? `Auf der Rechnung könnten ${formatEuro(totals.openAmount)} fehlen.` : "Ein Betrag ließ sich dazu nicht beziffern.",
        button: "Hinweise prüfen",
        short: `${count(totals.open, "Hinweis", "Hinweise")} zu prüfen`,
      };
    case "finished":
      return {
        title: "Fertig geprüft",
        text:
          findings.length === 0
            ? "In den Dokumenten wurde nichts Auffälliges gefunden."
            : totals.confirmedAmount > 0
              ? `Sie haben ${formatEuro(totals.confirmedAmount)} als fehlende Leistung bestätigt.`
              : "Alle Hinweise sind entschieden, Sie haben nichts bestätigt, was auf die Rechnung gehört.",
        button: "Ergebnis ansehen",
        short: totals.unclear > 0 ? `Fertig geprüft, ${totals.unclear} unklar` : "Fertig geprüft",
      };
  }
}

const RANK: Record<Exclude<Todo, "finished">, number> = { review: 0, repeat_check: 1, start_check: 1, complete_documents: 2, add_documents: 3 };

/** Das Projekt, bei dem es sich am meisten lohnt weiterzumachen. null, wenn nichts zu tun ist. */
export function nextProject(summaries: ProjectSummary[]): ProjectSummary | null {
  const rank = (summary: ProjectSummary) => {
    const { todo } = flowOf(summary);
    return (todo === "finished" ? 9 : RANK[todo]) + (summary.project.status === "paused" ? 5 : 0);
  };
  const waiting = summaries.filter((summary) => summary.project.status !== "archived" && flowOf(summary).todo !== "finished");
  return waiting.sort((a, b) => rank(a) - rank(b) || byUrgency(a, b))[0] ?? null;
}
