"use client";

import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/card";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { replaceUrl } from "@/lib/replace-url";
import { ConnectionsTab } from "./connections-tab";
import { DataTab } from "./data-tab";
import { GeneralTab } from "./general-tab";
import { TeamTab } from "./team-tab";

type SettingsTab = "allgemein" | "team" | "verbindungen" | "daten";

const TABS: Array<TabItem<SettingsTab>> = [
  { key: "allgemein", label: "Allgemein" },
  { key: "team", label: "Team" },
  { key: "verbindungen", label: "Verbindungen" },
  { key: "daten", label: "Daten und Konto" },
];

export function SettingsPage() {
  const requested = useSearchParams().get("bereich");
  const tab = TABS.find((item) => item.key === requested)?.key ?? "allgemein";
  return (
    <>
      <PageHeader title="Einstellungen" description="Ihr Profil, Ihr Unternehmen, das Team und Ihre Daten." />
      <Tabs
        label="Bereiche der Einstellungen"
        items={TABS}
        value={tab}
        onChange={(next) => replaceUrl(next === "allgemein" ? "/einstellungen" : `/einstellungen?bereich=${next}`)}
      >
        <div className="max-w-3xl">
          {tab === "allgemein" && <GeneralTab />}
          {tab === "team" && <TeamTab />}
          {tab === "verbindungen" && <ConnectionsTab />}
          {tab === "daten" && <DataTab />}
        </div>
      </Tabs>
    </>
  );
}
