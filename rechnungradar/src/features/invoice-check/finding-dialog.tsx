"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "@/components/ui/dialog";
import { findingCategoryLabel } from "@/domain/labels";
import type { ProjectSummary } from "@/domain/stats";
import type { Finding } from "@/domain/types";
import { FindingAmount } from "../analysis/finding-parts";
import { FindingView } from "../analysis/finding-view";

/** Der nächste Hinweis soll oben beginnen, auch wenn der vorige schon bis zu den Knöpfen gescrollt war. */
const startAtTop = (node: HTMLDivElement | null) => node?.parentElement?.scrollTo(0, 0);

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
  // Die Entscheidung entsteht im Hinweis, steht aber in der Fußzeile. So bleibt sie beim Lesen immer sichtbar.
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={finding.title}
      description={[position, summary.project.name].filter(Boolean).join(", ")}
      size="lg"
      footer={<div ref={setFooter} className="w-full" />}
    >
      <div key={finding.id} ref={startAtTop}>
        <FindingView finding={finding} documents={summary.documents} onDecided={onDecided}>
          {({ answers, decision }) => (
            <>
              <p className="mb-5 flex flex-wrap items-baseline gap-x-3">
                <FindingAmount finding={finding} className="text-2xl font-extrabold!" />
                <span className="text-ink-2">{findingCategoryLabel[finding.category]}</span>
              </p>
              {answers}
              {footer && createPortal(decision, footer)}
            </>
          )}
        </FindingView>
      </div>
    </Dialog>
  );
}
