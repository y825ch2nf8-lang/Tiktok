"use client";

import { ChevronDown, Eye, EyeOff, Play } from "lucide-react";
import Link from "next/link";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Input } from "@/components/ui/field";
import { usePublicConfig } from "@/data/workspace";
import { setDemoMode } from "@/lib/demo-mode";
import { loadPage } from "@/lib/load-page";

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
      className="w-full"
      busy={busy}
      icon={<Play className="size-4.5" aria-hidden="true" />}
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

/** Ersetzt das Formular, solange es keinen Anmeldedienst gibt. Ein totes Formular würde nur frustrieren. */
export function SetupNotice() {
  const { supabaseProblem } = usePublicConfig();
  return (
    <>
      <Notice tone="warning" title="Anmelden ist hier noch nicht möglich">
        {supabaseProblem} Die Demo funktioniert trotzdem vollständig.
      </Notice>
      <div className="my-5">
        <DemoStart variant="primary" />
      </div>
      <details className="group rounded-inner border border-line px-4 py-1 text-sm">
        <summary className="flex min-h-11 items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
          So richten Sie die Anmeldung ein
          <ChevronDown className="size-5 text-ink-2 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <ol className="mb-3 list-decimal space-y-2 pl-5 text-ink-2">
          <li>Auf supabase.com ein Projekt anlegen, am besten mit einem Standort in der EU.</li>
          <li>
            Die Datenbank einrichten: <Code>npx supabase link</Code> und danach <Code>npx supabase db push</Code>
          </li>
          <li>
            <Code>.env.example</Code> nach <Code>.env.local</Code> kopieren und die beiden Supabase-Werte eintragen.
          </li>
          <li>Die App neu starten.</li>
        </ol>
      </details>
    </>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded-chip bg-page px-1.5 py-0.5 text-[0.92em] break-words text-ink">{children}</code>;
}
