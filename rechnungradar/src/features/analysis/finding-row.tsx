import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { confidenceLabel, confidenceLevel } from "@/domain/confidence";
import { findingCategoryLabel } from "@/domain/labels";
import type { Finding } from "@/domain/types";
import { cn } from "@/lib/cn";
import { FindingAmount, FindingStatusBadge } from "./finding-parts";

/** Größter Betrag zuerst, ohne Betrag ans Ende. */
export const byAmount = (a: Finding, b: Finding): number => Math.abs(b.amount ?? -1) - Math.abs(a.amount ?? -1) || b.confidence - a.confidence || a.title.localeCompare(b.title);

interface Props {
  finding: Finding;
  /** Zweite Zeile. Ohne Angabe stehen dort die Art und, wenn Platz ist, die Sicherheit. */
  detail?: string;
  /** Führt zu einer Adresse oder ruft eine Funktion auf. */
  href?: string;
  onClick?: () => void;
  active?: boolean;
}

/** Ein Hinweis als Zeile: auf der Startseite, in der Hinweisliste und im Projekt gleich aufgebaut. In schmalen Listen steht der Betrag unter dem Titel. */
export function FindingRow({ finding, detail, href, onClick, active = false }: Props) {
  const className = cn(
    "group @container flex min-h-16 w-full items-center gap-3 px-5 py-3 text-left transition-colors",
    active ? "bg-teal-50" : "hover:bg-sunken",
  );
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex flex-col @lg:flex-row @lg:items-baseline @lg:justify-between @lg:gap-4">
          <span className="min-w-0 font-semibold break-words">{finding.title}</span>
          <FindingAmount finding={finding} className="shrink-0 @max-lg:font-bold" />
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2 @lg:mt-0.5">
          {finding.status !== "open" && <FindingStatusBadge status={finding.status} />}
          <span className="min-w-0 break-words">
            {detail ?? findingCategoryLabel[finding.category]}
            {!detail && finding.status === "open" && <span className="@max-lg:hidden">, {confidenceLabel[confidenceLevel(finding.confidence)]}</span>}
          </span>
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </>
  );
  return href ? (
    <Link href={href} className={className} data-testid="hinweis">
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} aria-current={active || undefined} className={className} data-testid="hinweis">
      {content}
    </button>
  );
}
