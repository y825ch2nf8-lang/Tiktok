"use client";

import { useMemo, useState } from "react";
import { Radar } from "@/components/charts/radar";
import type { RadarItem } from "@/components/charts/radar-layout";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { totalsOf, type ProjectSummary } from "@/domain/stats";
import type { Id } from "@/domain/types";
import { cn } from "@/lib/cn";
import { count, formatEuro, formatEuroWhole } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import { byAmount, FindingRow } from "../analysis/finding-row";

const SHOWN = 3;

/** Was die Prüfungen gefunden haben: möglicher Betrag und die größten Hinweise. Auf breiten Bildschirmen dazu das Radar. */
export function FoundCard({ summaries, className }: { summaries: ProjectSummary[]; className?: string }) {
  const findings = useMemo(() => summaries.flatMap((summary) => summary.findings), [summaries]);
  const totals = useMemo(() => totalsOf(findings), [findings]);
  const open = useMemo(() => findings.filter((finding) => finding.status === "open").sort(byAmount), [findings]);
  const names = new Map(summaries.map(({ project }) => [project.id, project.name]));
  const projects = new Set(open.map((finding) => finding.projectId)).size;

  if (open.length === 0) {
    return (
      <Card className={cn("p-5 sm:p-7", className)}>
        <h2 className="font-semibold text-ink-2">Bestätigte Zusatzleistungen</h2>
        <p className="tabular mt-1 text-hero font-extrabold tracking-[-0.02em]">{formatEuroWhole(totals.confirmedAmount)}</p>
        <p className="mt-2 text-ink-2">
          {findings.length > 0 ? "Zurzeit gibt es keinen offenen Hinweis. Alles ist entschieden." : "Die Prüfung hat bisher nichts Auffälliges gefunden."}
        </p>
        {findings.length > 0 && (
          <LinkButton href="/rechnungspruefung" variant="secondary" className="mt-5 self-start">
            Alle Hinweise ansehen
          </LinkButton>
        )}
      </Card>
    );
  }

  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="grid items-center gap-x-6 px-5 pt-5 pb-4 xl:grid-cols-[minmax(0,1fr)_14rem]">
        <div>
          <h2 className="font-semibold text-ink-2">Potenzielles zusätzliches Abrechnungsvolumen</h2>
          <p className="tabular mt-1 text-hero font-extrabold tracking-[-0.02em]" data-testid="potenzial">
            {formatEuroWhole(totals.openAmount)}
          </p>
        </div>
        <SmallRadar items={open.map(({ id, title, projectId, amount, confidence }) => ({ id, title, group: projectId, amount, confidence }))} />
        <p className="mt-2 text-ink-2 xl:col-span-2">
          So viel könnte auf Ihren Rechnungen fehlen: {count(open.length, "offener Hinweis", "offene Hinweise")} in {count(projects, "Projekt", "Projekten")}.
          {totals.unclearAmount > 0 && ` Weitere ${formatEuro(totals.unclearAmount)} sind als unklar markiert.`}
        </p>
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {open.slice(0, SHOWN).map((finding) => (
          <li key={finding.id}>
            <FindingRow finding={finding} detail={names.get(finding.projectId)} href={projectPath(finding.projectId, { step: "hinweise", finding: finding.id })} />
          </li>
        ))}
      </ul>
      <LinkButton href="/rechnungspruefung" variant="quiet" className="min-h-13! w-full rounded-none!">
        {open.length > SHOWN ? `Alle ${open.length} Hinweise ansehen` : "Zu den Hinweisen"}
      </LinkButton>
    </Card>
  );
}

function SmallRadar({ items }: { items: RadarItem[] }) {
  const [active, setActive] = useState<Id | null>(null);
  return (
    <div className="max-xl:hidden">
      <Radar items={items} activeId={active} onActivate={setActive} />
    </div>
  );
}
