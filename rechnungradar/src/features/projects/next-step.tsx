import type { ReactNode } from "react";
import { checkReadiness } from "@/analysis/run";
import { Button } from "@/components/ui/button";
import { isOutdated, type ProjectSummary } from "@/domain/stats";
import type { ProjectTab } from "@/lib/routes";
import { count, formatEuro } from "@/lib/format";

/** Sagt in jedem Zustand des Projekts, was als Nächstes sinnvoll ist. */
export function NextStep({ summary, onAdd, onTab, onCheck }: { summary: ProjectSummary; onAdd: () => void; onTab: (tab: ProjectTab) => void; onCheck: () => void }) {
  const { project, documents, totals } = summary;
  const readiness = checkReadiness(documents);

  if (documents.length === 0 && !project.lastReviewedAt) {
    return (
      <Step title="Laden Sie zuerst Angebot und Rechnung hoch" action={<Button onClick={onAdd}>Dokumente hinzufügen</Button>}>
        Dazu passen E-Mails, Änderungswünsche und Stundennachweise. Je mehr da ist, desto genauer wird die Prüfung.
      </Step>
    );
  }
  if (!project.lastReviewedAt) {
    return readiness.ready ? (
      <Step title="Alles da für die erste Prüfung" action={<Button onClick={onCheck}>Prüfung starten</Button>}>
        {count(documents.length, "Dokument ist", "Dokumente sind")} ausgelesen und {documents.length === 1 ? "kann" : "können"} verglichen werden.
      </Step>
    ) : (
      <Step title="Für die Prüfung fehlt noch etwas" action={<Button onClick={onAdd}>Dokumente hinzufügen</Button>}>
        {readiness.missing.join(" ")}
      </Step>
    );
  }
  if (isOutdated(project, documents) && readiness.ready) {
    return (
      <Step title="Neue Dokumente seit der letzten Prüfung" action={<Button onClick={onCheck}>Erneut prüfen</Button>}>
        Bereits getroffene Entscheidungen bleiben erhalten.
      </Step>
    );
  }
  if (totals.open > 0) {
    return (
      <Step title={`${count(totals.open, "Hinweis wartet", "Hinweise warten")} auf Ihre Entscheidung`} action={<Button onClick={() => onTab("pruefung")}>Hinweise ansehen</Button>}>
        {totals.openAmount > 0 ? `Möglicher Zusatzbetrag: ${formatEuro(totals.openAmount)} netto.` : "Zu diesen Hinweisen ließ sich kein Betrag beziffern."}
      </Step>
    );
  }
  if (totals.confirmed + totals.corrections > 0) {
    return (
      <Step title="Alle Hinweise sind entschieden" action={<Button onClick={() => onTab("rechnung")}>Ergebnis exportieren</Button>}>
        Bestätigt sind {formatEuro(totals.confirmedAmount)} netto. Als Nächstes können Sie den Prüfbericht erstellen.
      </Step>
    );
  }
  return null;
}

function Step({ title, children, action }: { title: string; children: ReactNode; action: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-card bg-teal-50 px-5 py-4 sm:px-6">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-bold">{title}</p>
        <p className="max-w-[62ch] text-sm text-ink-2">{children}</p>
      </div>
      {action}
    </div>
  );
}
