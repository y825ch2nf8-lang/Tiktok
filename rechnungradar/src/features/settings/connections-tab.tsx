"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleCheck, CirclePause, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import type { ConnectionStatus } from "@/app/api/status/route";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { ListSkeleton, Notice } from "@/components/ui/feedback";
import { useWorkspace } from "@/data/workspace";

async function loadStatus(): Promise<ConnectionStatus> {
  const response = await fetch("/api/status", { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Status ${response.status}`);
  return (await response.json()) as ConnectionStatus;
}

/** Was ist verbunden, was fehlt, und was bedeutet das für die Arbeit? */
export function ConnectionsTab() {
  const { mode } = useWorkspace();
  const status = useQuery({ queryKey: ["status", mode], queryFn: loadStatus, retry: false, staleTime: 30_000 });

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <SectionHeader
          title="Verbindungen"
          description={mode === "demo" ? "Sie nutzen gerade die Demo. Sie funktioniert auch ohne diese Dienste." : undefined}
          className="px-5 pt-4 pb-3"
          action={
            <Button size="sm" variant="secondary" icon={<RefreshCw className="size-4" aria-hidden="true" />} busy={status.isFetching} onClick={() => void status.refetch()}>
              Neu prüfen
            </Button>
          }
        />
        {status.isError ? (
          <div className="px-5 pb-5">
            <Notice tone="warning" title="Der Server antwortet nicht">
              Die Verbindungen lassen sich gerade nicht prüfen. Gespeicherte Daten sind davon nicht betroffen.
            </Notice>
          </div>
        ) : !status.data ? (
          <div className="px-5 pb-5">
            <ListSkeleton rows={2} />
          </div>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            <Connection title="Supabase" purpose="Login, Datenbank und Dateispeicher" {...status.data.supabase} />
            <Connection title="OpenAI" purpose="KI-Prüfung der Dokumente" {...status.data.openai} />
            <Connection title="Regelprüfung" purpose="Eingebaute Prüfung ohne KI" ok message="Immer verfügbar. Vergleicht Positionen, Stunden und Summen direkt in der App, ohne Daten weiterzugeben." />
          </ul>
        )}
      </Card>

      <Card className="p-5">
        <SectionHeader title="So gehen wir mit Ihren Dokumenten um" className="mb-3" />
        <ul className="list-disc space-y-2 pl-5 text-ink-2 marker:text-teal-500">
          <li>Dateien und Texte sieht nur Ihr Unternehmen. Das prüft die Datenbank bei jedem Zugriff.</li>
          <li>Ausgelesen werden Dokumente in Ihrem Browser, nicht bei einem fremden Dienst.</li>
          <li>Eine KI-Prüfung sendet nur den Text an OpenAI, nie die Datei. IBAN, E-Mail-Adressen, Telefon- und USt-Nummern werden vorher durch Platzhalter ersetzt, Namen und Anschriften bleiben im Text.</li>
          <li>Der OpenAI-Schlüssel liegt ausschließlich auf dem Server.</li>
        </ul>
      </Card>

      <Card className="px-5 py-2">
        <Disclosure title="Dienste einrichten (für die Technik)">
          <p>
            Tragen Sie diese Werte in die Datei <Code>.env.local</Code> oder bei Ihrem Hoster ein und starten Sie die App neu. Die Schritte stehen ausführlich in der README.
          </p>
          <dl className="mt-3 space-y-2">
            <Setting name="NEXT_PUBLIC_SUPABASE_URL">Adresse Ihres Supabase-Projekts</Setting>
            <Setting name="NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY">Veröffentlichbarer Schlüssel, nie der geheime</Setting>
            <Setting name="OPENAI_API_KEY">Schlüssel aus Ihrem OpenAI-Konto, bleibt auf dem Server</Setting>
            <Setting name="OPENAI_MODEL">Wahlweise: anderes KI-Modell</Setting>
          </dl>
        </Disclosure>
      </Card>
    </div>
  );
}

function Connection({ title, purpose, ok, message }: { title: string; purpose: string; ok: boolean; message: string }) {
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className="font-semibold">
          {title} <span className="font-normal text-ink-2">{purpose}</span>
        </h3>
        <Badge tone={ok ? "mint" : "amber"} icon={ok ? <CircleCheck className="size-4" aria-hidden="true" /> : <CirclePause className="size-4" aria-hidden="true" />}>
          {ok ? "Bereit" : "Nicht verbunden"}
        </Badge>
      </div>
      <p className="mt-1 text-sm text-ink-2">{message}</p>
    </li>
  );
}

const Code = ({ children }: { children: ReactNode }) => <code className="rounded-chip bg-page px-1.5 py-0.5 text-sm wrap-anywhere text-ink">{children}</code>;

function Setting({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>
        <Code>{name}</Code>
      </dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}
