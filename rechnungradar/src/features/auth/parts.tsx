"use client";

import { Eye, EyeOff, Play } from "lucide-react";
import Link from "next/link";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { Notice } from "@/components/ui/feedback";
import { Input } from "@/components/ui/field";
import { usePublicConfig } from "@/data/workspace";
import { setDemoMode } from "@/lib/demo-mode";
import { loadPage } from "@/lib/load-page";
import { HowItWorks } from "../flow/how-it-works";

export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
      {children && <p className="mt-1.5 text-ink-2">{children}</p>}
    </div>
  );
}

export function TextLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className="inline-flex min-h-11 items-center font-semibold text-teal-700 underline underline-offset-3 hover:text-ink" />;
}

export function PasswordInput(props: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <span className="relative block">
      <Input {...props} type={visible ? "text" : "password"} autoCapitalize="none" spellCheck={false} className="pr-12" />
      <button
        type="button"
        aria-label={visible ? "Passwort verbergen" : "Passwort anzeigen"}
        aria-pressed={visible}
        onClick={() => setVisible((value) => !value)}
        className="absolute top-0 right-0 flex size-11 items-center justify-center text-ink-2 hover:text-ink"
      >
        <Icon className="size-5" aria-hidden="true" />
      </button>
    </span>
  );
}

export function DemoStart({ variant = "secondary" }: { variant?: "primary" | "secondary" }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      size="lg"
      className="w-full"
      busy={busy}
      icon={<Play className="size-5" aria-hidden="true" />}
      onClick={() => {
        setBusy(true);
        setDemoMode(true);
        loadPage("/uebersicht");
      }}
    >
      Demo starten
    </Button>
  );
}

export function DemoOffer() {
  return (
    <div className="mt-8 border-t border-line pt-6">
      <p className="font-semibold">Erst einmal ausprobieren?</p>
      <p className="mt-0.5 mb-3.5 text-sm text-ink-2">Die Demo läuft ohne Konto. Zwei erfundene Unternehmen mit fertigen Projekten sind schon angelegt.</p>
      <DemoStart />
    </div>
  );
}

/** Erste Seite, solange es keine Konten gibt: Was macht die Software, und wie probiere ich sie aus? */
export function Welcome() {
  return (
    <>
      <AuthHeading title="RechnungRadar findet, was auf Ihrer Rechnung fehlt">
        Für Betriebe, die in Projekten arbeiten. Angebot, Änderungen, Stunden und Rechnung werden miteinander verglichen. Sie entscheiden, was stimmt.
      </AuthHeading>
      <DemoStart variant="primary" />
      <p className="mt-2.5 text-center text-sm text-ink-2">Ohne Anmeldung, mit erfundenen Beispieldaten</p>
      <h2 className="mt-9 mb-4 text-lg font-bold">In vier Schritten zum Ergebnis</h2>
      <HowItWorks />
      <div className="mt-9 border-t border-line pt-4 text-sm">
        <p className="font-semibold">Eigenes Konto</p>
        <SetupHelp />
      </div>
    </>
  );
}

/** Ersetzt ein Formular, das ohne Anmeldedienst ins Leere liefe. */
export function SetupNotice() {
  return (
    <>
      <Notice title="Konten gibt es hier noch nicht">Die Demo können Sie trotzdem vollständig ausprobieren.</Notice>
      <div className="mt-5 mb-3">
        <DemoStart variant="primary" />
      </div>
      <SetupHelp />
    </>
  );
}

/** Technisches steht nur im aufklappbaren Teil, für die Person, die die App einrichtet. */
function SetupHelp() {
  const { supabaseProblem } = usePublicConfig();
  return (
    <>
      <p className="text-ink-2">Anmelden ist möglich, sobald die App mit einer Datenbank verbunden ist.</p>
      <Disclosure title="Für die Einrichtung: So geht das">
        {supabaseProblem && <p className="mb-2">{supabaseProblem}</p>}
        <ol className="mb-3 list-decimal space-y-2 pl-5">
          <li>Auf supabase.com ein Projekt anlegen, am besten mit einem Standort in der EU.</li>
          <li>
            Die Datenbank einrichten: <Code>npx supabase link</Code> und danach <Code>npx supabase db push</Code>
          </li>
          <li>
            <Code>.env.example</Code> nach <Code>.env.local</Code> kopieren und die beiden Supabase-Werte eintragen.
          </li>
          <li>Die App neu starten.</li>
        </ol>
      </Disclosure>
    </>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded-chip bg-page px-1.5 py-0.5 text-[0.92em] break-words text-ink">{children}</code>;
}
