"use client";

import { CalendarRange, FileSpreadsheet, FileText } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ExportOption } from "@/components/ui/export-option";
import { useToast } from "@/components/ui/toast";
import { useMembers } from "@/data/queries";
import { useWorkspace } from "@/data/workspace";
import { periodText, type MonthFigures, type Period, type PeriodReport } from "@/domain/report";
import type { ProjectSummary } from "@/domain/stats";
import { csvBlob } from "@/export/csv";
import { exportFileName, findingsCsv } from "@/export/findings";
import { monthsCsv } from "@/export/months";
import { count } from "@/lib/format";
import { saveFile } from "@/lib/save-file";

const icon = { className: "size-6", strokeWidth: 1.7, "aria-hidden": true } as const;

export function ReportExportDialog({
  period,
  report,
  months,
  summaries,
  onClose,
}: {
  period: Period;
  report: PeriodReport;
  months: MonthFigures[];
  summaries: ProjectSummary[];
  onClose: () => void;
}) {
  const toast = useToast();
  const { company, user } = useWorkspace();
  const members = useMembers();
  const [creating, setCreating] = useState(false);
  const included = new Set([...report.found, ...report.confirmed, ...report.corrections].map((finding) => finding.id));

  const createPdf = async () => {
    setCreating(true);
    try {
      const { createPeriodReport } = await import("@/export/pdf");
      const file = await createPeriodReport({
        companyName: company.name,
        createdBy: user.name,
        createdAt: new Date().toISOString(),
        period,
        report,
        months,
        summaries,
        members: members.data ?? [],
      });
      const saved = await saveFile(file, exportFileName("Bericht", periodText(period), "pdf"));
      if (saved) toast.success("Bericht erstellt");
    } catch (cause) {
      console.error("Bericht konnte nicht erstellt werden", cause);
      toast.error("Der Bericht konnte nicht erstellt werden. Bitte laden Sie die Seite neu und versuchen Sie es noch einmal.");
    }
    setCreating(false);
  };

  const saveCsv = async (name: string, csv: string) => {
    const saved = await saveFile(csvBlob(csv), exportFileName(name, periodText(period), "csv"));
    if (saved) toast.success("CSV-Datei erstellt");
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Bericht exportieren" description={periodText(period)} dismissable={!creating}>
      <ul className="divide-y divide-line">
        <ExportOption icon={<FileText {...icon} />} title="PDF-Bericht" text="Kennzahlen, bestätigte Zusatzleistungen und geprüfte Projekte.">
          <Button size="sm" onClick={() => void createPdf()} busy={creating}>
            Erstellen
          </Button>
        </ExportOption>
        <ExportOption icon={<CalendarRange {...icon} />} title="Monatsübersicht als CSV" text="Eine Zeile pro Monat, für Excel.">
          <Button size="sm" variant="secondary" aria-label="Monatsübersicht speichern" onClick={() => void saveCsv("Monatsübersicht", monthsCsv(months))}>
            Speichern
          </Button>
        </ExportOption>
        <ExportOption icon={<FileSpreadsheet {...icon} />} title="Hinweise als CSV" text={included.size > 0 ? `${count(included.size, "Hinweis", "Hinweise")} mit Status, Betrag und Beleg.` : "In diesem Zeitraum gibt es keine Hinweise."}>
          <Button
            size="sm"
            variant="secondary"
            aria-label="Hinweise speichern"
            disabled={included.size === 0}
            onClick={() => void saveCsv("Hinweise", findingsCsv(summaries, members.data ?? [], (finding) => included.has(finding.id)))}
          >
            Speichern
          </Button>
        </ExportOption>
      </ul>
    </Dialog>
  );
}
