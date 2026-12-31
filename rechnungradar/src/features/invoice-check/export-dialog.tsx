"use client";

import { ClipboardCopy, FileSpreadsheet, FileText } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ExportOption } from "@/components/ui/export-option";
import { Notice } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { useMembers, useRuns } from "@/data/queries";
import { useWorkspace } from "@/data/workspace";
import type { ProjectSummary } from "@/domain/stats";
import type { Finding } from "@/domain/types";
import { csvBlob } from "@/export/csv";
import { exportFileName, findingsCsv, positionsText } from "@/export/findings";
import { count } from "@/lib/format";
import { saveFile } from "@/lib/save-file";

const isConfirmed = (finding: Finding) => finding.status === "confirmed";

/** Alle Dateien entstehen auf dem Gerät. Verschickt wird nichts. */
export function ExportDialog({ summaries, onClose }: { summaries: ProjectSummary[]; onClose: () => void }) {
  const toast = useToast();
  const { company, user } = useWorkspace();
  const members = useMembers();
  const runs = useRuns();
  const [creating, setCreating] = useState(false);
  const withFindings = summaries.filter(({ findings }) => findings.length > 0);
  const confirmed = summaries.flatMap(({ findings }) => findings.filter(isConfirmed));
  const [only] = summaries;
  const subject = summaries.length === 1 && only ? only.project.name : "alle Projekte";
  const amount = count(confirmed.length, "bestätigter Hinweis", "bestätigte Hinweise");

  const createReport = async () => {
    setCreating(true);
    try {
      const { createCheckReport } = await import("@/export/pdf");
      const report = await createCheckReport({
        companyName: company.name,
        createdBy: user.name,
        createdAt: new Date().toISOString(),
        projects: summaries.length === 1 ? summaries : withFindings,
        members: members.data ?? [],
        runs: runs.data ?? [],
      });
      const saved = await saveFile(report, exportFileName("Prüfbericht", subject, "pdf"));
      if (saved) toast.success("Prüfbericht erstellt");
    } catch (cause) {
      console.error("Prüfbericht konnte nicht erstellt werden", cause);
      toast.error("Der Prüfbericht konnte nicht erstellt werden. Bitte laden Sie die Seite neu und versuchen Sie es noch einmal.");
    }
    setCreating(false);
  };

  const saveCsv = async () => {
    const saved = await saveFile(csvBlob(findingsCsv(summaries, members.data ?? [], isConfirmed)), exportFileName("Bestätigte Hinweise", subject, "csv"));
    if (saved) toast.success("CSV-Datei erstellt");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(positionsText(confirmed));
      toast.success(`${count(confirmed.length, "Position", "Positionen")} kopiert`);
    } catch {
      toast.error("Der Browser erlaubt das Kopieren hier nicht. Bitte benutzen Sie die CSV-Datei.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Ergebnis exportieren" description={summaries.length === 1 && only ? only.project.name : `${count(withFindings.length, "Projekt", "Projekte")} mit Hinweisen`} dismissable={!creating}>
      {confirmed.length === 0 && (
        <Notice tone="warning" className="mb-4">
          Noch ist kein Hinweis bestätigt. Der Prüfbericht zeigt dann nur, was noch zu klären ist.
        </Notice>
      )}
      <ul className="divide-y divide-line">
        <ExportOption icon={<FileText className="size-6" strokeWidth={1.7} aria-hidden="true" />} title="PDF-Prüfbericht" text="Bestätigte Positionen mit Belegstellen, offene Punkte und verglichene Dokumente.">
          <Button size="sm" onClick={() => void createReport()} busy={creating}>
            Erstellen
          </Button>
        </ExportOption>
        <ExportOption icon={<FileSpreadsheet className="size-6" strokeWidth={1.7} aria-hidden="true" />} title="CSV für Excel" text={confirmed.length > 0 ? `${amount} mit Betrag, Beleg und Notiz.` : "Verfügbar, sobald ein Hinweis bestätigt ist."}>
          <Button size="sm" variant="secondary" onClick={() => void saveCsv()} disabled={confirmed.length === 0}>
            Speichern
          </Button>
        </ExportOption>
        <ExportOption icon={<ClipboardCopy className="size-6" strokeWidth={1.7} aria-hidden="true" />} title="Positionen kopieren" text={confirmed.length > 0 ? "Bezeichnung und Betrag zum Einfügen in Ihr Rechnungsprogramm." : "Verfügbar, sobald ein Hinweis bestätigt ist."}>
          <Button size="sm" variant="secondary" onClick={() => void copy()} disabled={confirmed.length === 0}>
            Kopieren
          </Button>
        </ExportOption>
      </ul>
      <p className="mt-4 text-sm text-ink-2">Es wird nichts verschickt, weder eine Rechnung noch ein Bericht. Alle Dateien entstehen auf Ihrem Gerät.</p>
    </Dialog>
  );
}
