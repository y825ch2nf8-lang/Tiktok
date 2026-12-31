"use client";

import { CalendarDays, Files, Gauge, KanbanSquare, Users } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/data/repository";
import { useWorkspace } from "@/data/workspace";
import { replaceUrl } from "@/lib/replace-url";
import { AgendaTab } from "./agenda-tab";
import { BoardTab } from "./board-tab";
import { DocumentsTab } from "./documents-tab";
import { StatusTab } from "./status-tab";
import { TeamTab } from "./team-tab";

type PlusTab = "status" | "aufgaben" | "dokumente" | "team" | "termine";

const TABS: Array<TabItem<PlusTab>> = [
  { key: "status", label: "Status" },
  { key: "aufgaben", label: "Tafel" },
  { key: "dokumente", label: "Dokumente" },
  { key: "team", label: "Team" },
  { key: "termine", label: "Termine" },
];

/** Steht unter der Überschrift, damit jeder Bereich sagt, wozu er da ist. */
const HINTS: Record<PlusTab, string> = {
  status: "Alle Projekte in einer Liste: Stand der Prüfung, nächster Termin und offene Aufgaben.",
  aufgaben: "Offen, in Arbeit, erledigt: Verschieben Sie Aufgaben mit einem Tippen.",
  dokumente: "Alle Dokumente aller Projekte an einem Ort. Oben steht, wo noch eines fehlt.",
  team: "Wer kümmert sich um was, und was hat noch niemand übernommen?",
  termine: "Termine, Fristen und fällige Aufgaben in der richtigen Reihenfolge.",
};

export function PlusPage() {
  const params = useSearchParams();
  const { company } = useWorkspace();
  const requested = params.get("ansicht") as PlusTab | null;
  const tab = TABS.find((item) => item.key === requested)?.key ?? "status";

  if (!company.projectsPlus) return <Introduction />;
  return (
    <>
      <PageHeader title="Projects Plus" description={HINTS[tab]} />
      <Tabs label="Bereiche von Projects Plus" items={TABS} value={tab} onChange={(next) => replaceUrl(next === "status" ? "/projects-plus" : `/projects-plus?ansicht=${next}`)}>
        {tab === "status" && <StatusTab />}
        {tab === "aufgaben" && <BoardTab />}
        {tab === "dokumente" && <DocumentsTab />}
        {tab === "team" && <TeamTab />}
        {tab === "termine" && <AgendaTab />}
      </Tabs>
    </>
  );
}

const PARTS = [
  { Icon: Gauge, title: "Projektstatus", text: "Stand, nächster Termin und offene Aufgaben aller Projekte in einer Liste." },
  { Icon: KanbanSquare, title: "Aufgabentafel", text: "Offen, in Arbeit, erledigt. Karten verschieben statt Listen pflegen." },
  { Icon: Files, title: "Dokumentenübersicht", text: "Alle Dokumente durchsuchen und sehen, wo noch Belege fehlen." },
  { Icon: Users, title: "Teamübersicht", text: "Wer kümmert sich um was, und was hat noch niemand übernommen?" },
  { Icon: CalendarDays, title: "Termine und Fristen", text: "Termine, Abgaben und fällige Aufgaben in der richtigen Reihenfolge." },
];

/** Solange das Zusatzmodul ausgeschaltet ist, erklärt die Seite, was es tut. */
function Introduction() {
  const { company, canManage, repository, reloadSession } = useWorkspace();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const enable = async () => {
    setBusy(true);
    try {
      await repository.updateCompany(company.id, { projectsPlus: true });
      await reloadSession();
      toast.success("Projects Plus ist eingeschaltet");
    } catch (cause) {
      toast.error(errorMessage(cause));
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader title="Projects Plus" description="Das Zusatzmodul für die Projektorganisation ist für dieses Unternehmen ausgeschaltet." />
      <Card className="p-5 sm:p-7">
        <ul className="grid gap-x-10 gap-y-5 sm:grid-cols-2">
          {PARTS.map(({ Icon, title, text }) => (
            <li key={title} className="flex gap-3.5">
              <Icon className="mt-0.5 size-6 shrink-0 text-teal-700" strokeWidth={1.7} aria-hidden="true" />
              <div>
                <h2 className="font-semibold">{title}</h2>
                <p className="text-ink-2">{text}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-7 border-t border-line pt-5">
          {canManage ? (
            <Button onClick={() => void enable()} busy={busy}>
              Projects Plus einschalten
            </Button>
          ) : (
            <p className="text-ink-2">Einschalten können das Modul Inhaber und Verwaltung Ihres Unternehmens.</p>
          )}
        </div>
      </Card>
    </>
  );
}
