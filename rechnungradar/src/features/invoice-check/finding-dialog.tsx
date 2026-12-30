"use client";

import { Dialog } from "@/components/ui/dialog";
import type { ProjectSummary } from "@/domain/stats";
import type { Finding } from "@/domain/types";
import { FindingDetail } from "../analysis/finding-detail";

/** Hinweis als Fenster. Nach einer Entscheidung folgt gleich der nächste offene. */
export function FindingDialog({
  finding,
  summary,
  position,
  onDecided,
  onClose,
}: {
  finding: Finding;
  summary: ProjectSummary;
  position: string | null;
  onDecided: (finding: Finding) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={finding.title}
      description={[summary.project.name, position].filter(Boolean).join(", ")}
      size="lg"
    >
      {/* Der Schlüssel sorgt dafür, dass jeder Hinweis oben beginnt. */}
      <div key={finding.id}>
        <FindingDetail finding={finding} documents={summary.documents} onDecided={onDecided} />
      </div>
    </Dialog>
  );
}
