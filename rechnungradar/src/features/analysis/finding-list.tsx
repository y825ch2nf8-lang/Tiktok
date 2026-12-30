"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef } from "react";
import { confidenceLabel, confidenceLevel } from "@/domain/confidence";
import { findingCategoryLabel } from "@/domain/labels";
import type { Finding, Id, ProjectDocument } from "@/domain/types";
import { cn } from "@/lib/cn";
import { FindingDetail } from "./finding-detail";
import { FindingAmount, FindingStatusBadge } from "./finding-parts";

/** Größter Betrag zuerst, ohne Betrag ans Ende. */
export const byAmount = (a: Finding, b: Finding): number => Math.abs(b.amount ?? -1) - Math.abs(a.amount ?? -1) || b.confidence - a.confidence || a.title.localeCompare(b.title);

/** Aufklappbare Liste. Es ist immer höchstens ein Hinweis offen, damit man auf dem Handy nicht den Überblick verliert. */
export function FindingList({
  findings,
  documents,
  openId,
  onOpen,
  onDecided,
}: {
  findings: Finding[];
  documents: ProjectDocument[];
  openId: Id | null;
  onOpen: (id: Id | null) => void;
  onDecided?: (finding: Finding) => void;
}) {
  return (
    <ul className="divide-y divide-line">
      {findings.map((finding) => (
        <FindingItem
          key={finding.id}
          finding={finding}
          documents={documents}
          open={finding.id === openId}
          onToggle={() => onOpen(finding.id === openId ? null : finding.id)}
          onDecided={onDecided}
        />
      ))}
    </ul>
  );
}

function FindingItem({
  finding,
  documents,
  open,
  onToggle,
  onDecided,
}: {
  finding: Finding;
  documents: ProjectDocument[];
  open: boolean;
  onToggle: () => void;
  onDecided?: (finding: Finding) => void;
}) {
  const row = useRef<HTMLLIElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    // Beim Aufklappen an den Anfang springen. Sonst landet man nach einer Entscheidung mitten im nächsten Hinweis.
    if (open && !wasOpen.current) row.current?.scrollIntoView({ block: "nearest" });
    wasOpen.current = open;
  }, [open]);

  const panelId = `hinweis-${finding.id}`;
  return (
    <li ref={row} className="scroll-mt-20" data-testid="hinweis">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={onToggle} className="flex min-h-18 w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-sunken">
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 font-semibold break-words">{finding.title}</span>
            <FindingAmount finding={finding} className="shrink-0" />
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
            {finding.status !== "open" && <FindingStatusBadge status={finding.status} />}
            <span>
              {findingCategoryLabel[finding.category]}
              {finding.status === "open" && `, ${confidenceLabel[confidenceLevel(finding.confidence)]}`}
            </span>
          </span>
        </span>
        <ChevronDown className={cn("size-5 shrink-0 text-ink-3 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="px-5 pt-1 pb-6">
          <FindingDetail finding={finding} documents={documents} onDecided={onDecided} />
        </div>
      )}
    </li>
  );
}
