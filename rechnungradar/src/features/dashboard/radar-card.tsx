"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Radar } from "@/components/charts/radar";
import { MAX_DOTS, type RadarItem } from "@/components/charts/radar-layout";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confidenceLabel, confidenceLevel } from "@/domain/confidence";
import { totalsOf, type ProjectSummary } from "@/domain/stats";
import type { Finding } from "@/domain/types";
import { count, formatEuro, formatEuroWhole, formatNumber } from "@/lib/format";
import { projectPath } from "@/lib/routes";

/** Das Herz der Übersicht: Was könnte noch auf eine Rechnung, und wo steckt es? */
export function RadarCard({ summaries, onNewProject }: { summaries: ProjectSummary[]; onNewProject: () => void }) {
  const open = useMemo(() => summaries.flatMap((summary) => summary.findings.filter((finding) => finding.status === "open")), [summaries]);
  const totals = useMemo(() => totalsOf(summaries.flatMap((summary) => summary.findings)), [summaries]);
  const projectNames = useMemo(() => new Map(summaries.map(({ project }) => [project.id, project.name])), [summaries]);
  const items = useMemo<RadarItem[]>(
    () => open.map((finding) => ({ id: finding.id, title: finding.title, group: finding.projectId, amount: finding.amount, confidence: finding.confidence })),
    [open],
  );
  const largest = useMemo(() => [...open].sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0))[0] ?? null, [open]);
  const [chosen, setChosen] = useState<string | null>(null);
  const active = open.find((finding) => finding.id === chosen) ?? largest;
  const projectsWithOpen = new Set(open.map((finding) => finding.projectId)).size;
  const reviewed = summaries.filter(({ project }) => project.lastReviewedAt).length;
  const stats = [
    { value: summaries.filter(({ project }) => project.status === "active").length, label: "Aktive Projekte", href: "/projekte?status=active" },
    { value: reviewed, label: "Geprüfte Projekte", href: "/projekte?status=geprueft" },
    { value: open.length, label: "Offene KI-Hinweise", href: "/rechnungspruefung" },
  ];

  return (
    <Card className="grid gap-x-10 overflow-hidden lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[1fr_auto]">
      <div className="px-5 pt-5 sm:px-7 sm:pt-7 lg:self-center lg:pb-6">
        <h2 className="font-semibold text-ink-2">Potenzielles zusätzliches Abrechnungsvolumen</h2>
        <p className="tabular mt-1 text-hero font-extrabold tracking-[-0.02em]" data-testid="potenzial">
          {formatEuroWhole(totals.openAmount)}
        </p>
        <p className="mt-2 text-ink-2">
          {open.length > 0 ? (
            <>
              aus {count(open.length, "offenen Hinweis", "offenen Hinweisen")} in {count(projectsWithOpen, "Projekt", "Projekten")}. Sie entscheiden, was davon stimmt.
            </>
          ) : reviewed > 0 ? (
            "Es gibt gerade keinen offenen Hinweis. Alles ist entschieden."
          ) : (
            "Legen Sie ein Projekt an und laden Sie Angebot und Rechnung hoch. Danach zeigt das Radar, was noch nicht berechnet wurde."
          )}
          {totals.unclearAmount > 0 && <> Weitere {formatEuro(totals.unclearAmount)} sind als unklar markiert.</>}
        </p>
        {open.length > 0 ? (
          <LinkButton href="/rechnungspruefung" className="mt-5 max-lg:hidden">
            Hinweise entscheiden
          </LinkButton>
        ) : (
          reviewed === 0 && (
            <Button className="mt-5" onClick={onNewProject}>
              Neues Projekt
            </Button>
          )
        )}
      </div>

      <div className="px-5 py-5 sm:px-7 sm:py-7 lg:row-span-2 lg:pl-0">
        <Radar items={items} activeId={active?.id ?? null} onActivate={setChosen} />
        {active ? (
          <ActiveFinding finding={active} projectName={projectNames.get(active.projectId) ?? ""} isDefault={chosen === null} />
        ) : (
          <p className="mt-2 text-center text-sm text-ink-2">Hier erscheint für jeden offenen Hinweis ein Punkt.</p>
        )}
        {open.length > 0 && (
          <p className="mt-3 text-sm text-ink-2">
            Jeder Punkt ist ein Hinweis. Je näher an der Mitte, desto sicherer. Je größer, desto höher der Betrag.
            {open.length > MAX_DOTS && ` Gezeigt werden die ${MAX_DOTS} größten.`}
          </p>
        )}
      </div>

      <dl className="grid grid-cols-3 divide-x divide-line border-t border-line lg:border-r lg:rounded-tr-inner">
        {stats.map(({ value, label, href }) => (
          <Link key={label} href={href} className="flex flex-col-reverse justify-end px-3 py-3.5 transition-colors hover:bg-sunken sm:px-7 lg:px-5 lg:first:pl-7">
            <dt className="text-sm text-ink-2">
              {label.split(" ").map((word) => (
                <span key={word} className="inline-block whitespace-nowrap">
                  {word}&nbsp;
                </span>
              ))}
            </dt>
            <dd className="tabular text-2xl font-bold">{formatNumber(value)}</dd>
          </Link>
        ))}
      </dl>
    </Card>
  );
}

function ActiveFinding({ finding, projectName, isDefault }: { finding: Finding; projectName: string; isDefault: boolean }) {
  return (
    <div className="mt-3 flex items-center gap-4 rounded-inner bg-page py-3 pr-3 pl-4" aria-live="polite">
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-semibold">{finding.title}</p>
        <p className="text-sm text-ink-2">
          {isDefault && "Größter Hinweis: "}
          {projectName}
        </p>
        <p className="text-sm text-ink-2">
          <span className="tabular font-semibold text-ink">{finding.amount === null ? "Ohne Betrag" : formatEuro(finding.amount)}</span>, {confidenceLabel[confidenceLevel(finding.confidence)]} ({Math.round(finding.confidence)} %)
        </p>
      </div>
      <LinkButton size="sm" variant="secondary" href={projectPath(finding.projectId, { tab: "pruefung", finding: finding.id })}>
        Öffnen
      </LinkButton>
    </div>
  );
}
