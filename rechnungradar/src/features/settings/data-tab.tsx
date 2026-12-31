"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useMembers } from "@/data/queries";
import { errorMessage } from "@/data/repository";
import { useWorkspace } from "@/data/workspace";
import { companyDataFile } from "@/export/company-data";
import { exportFileName } from "@/export/findings";
import { saveFile } from "@/lib/save-file";

export function DataTab() {
  const { mode, role, memberships } = useWorkspace();
  return (
    <div className="space-y-5">
      <ExportCard />
      {mode === "demo" && <ResetCard />}
      <LeaveCard />
      {role === "owner" && <DeleteCompanyCard />}
      {mode === "cloud" && <DeleteAccountCard blockedBy={memberships.map(({ company }) => company.name)} />}
    </div>
  );
}

function Section({ title, text, children }: { title: string; text: ReactNode; children?: ReactNode }) {
  return (
    <Card className="p-5">
      <SectionHeader title={title} />
      <p className="mt-1 text-ink-2">{text}</p>
      {children && <div className="mt-4">{children}</div>}
    </Card>
  );
}

function ExportCard() {
  const { repository, company, user } = useWorkspace();
  const toast = useToast();
  const [progress, setProgress] = useState<string | null>(null);
  const run = async () => {
    setProgress("Daten werden gesammelt");
    try {
      const file = await companyDataFile(repository, company, user, (done, total) => setProgress(`Dokument ${done} von ${total}`));
      const saved = await saveFile(file, exportFileName("Datenexport", company.name, "json"));
      if (saved) toast.success("Daten exportiert");
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
    setProgress(null);
  };
  return (
    <Section title="Daten mitnehmen" text="Eine Datei mit allen Projekten, Dokumenttexten, Hinweisen, Aufgaben und Terminen dieses Unternehmens. Originaldateien laden Sie beim jeweiligen Dokument herunter.">
      <Button variant="secondary" icon={<Download className="size-4.5" aria-hidden="true" />} busy={progress !== null} onClick={() => void run()}>
        {progress ?? "Daten exportieren"}
      </Button>
    </Section>
  );
}

function ResetCard() {
  const { repository, switchCompany } = useWorkspace();
  const queryClient = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reset = async () => {
    setBusy(true);
    setError(null);
    try {
      await repository.deleteAccount();
      const first = (await repository.loadSession()).memberships[0];
      if (first) switchCompany(first.company.id);
      await queryClient.invalidateQueries();
      setAsking(false);
      toast.success("Die Demo ist wieder im Ausgangszustand");
      router.push("/uebersicht");
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(false);
  };
  return (
    <Section title="Demo zurücksetzen" text="Stellt die Beispieldaten wieder her. Alles, was Sie in der Demo angelegt haben, wird dabei gelöscht.">
      <Button variant="secondary" onClick={() => setAsking(true)}>
        Demo zurücksetzen
      </Button>
      <ConfirmDialog open={asking} onOpenChange={setAsking} title="Demo zurücksetzen?" confirmLabel="Zurücksetzen" busy={busy} error={error} onConfirm={() => void reset()}>
        <p>Ihre eigenen Projekte, Dokumente und Entscheidungen in der Demo gehen verloren.</p>
      </ConfirmDialog>
    </Section>
  );
}

/** Nach dem Verlassen oder Löschen weiter zum nächsten Unternehmen. Ohne eines übernimmt der Startbildschirm. */
function useLeaveCompany() {
  const { memberships, company, switchCompany, reloadSession } = useWorkspace();
  const router = useRouter();
  return async () => {
    const next = memberships.find((entry) => entry.company.id !== company.id);
    if (next) switchCompany(next.company.id);
    router.push(next ? "/uebersicht" : "/onboarding");
    await reloadSession();
  };
}

function LeaveCard() {
  const { repository, company, user, role } = useWorkspace();
  const members = useMembers();
  const leave = useLeaveCompany();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isLastOwner = role === "owner" && (members.data?.filter((member) => member.role === "owner").length ?? 1) === 1;
  // Wer als Einziger Inhaber ist, kann nur löschen. Eine Karte ohne Funktion hilft niemandem.
  if (isLastOwner) return null;
  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await repository.removeMember(company.id, user.id);
      await leave();
      toast.success(`Sie haben ${company.name} verlassen`);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  };
  return (
    <Section title="Unternehmen verlassen" text={`Sie verlieren den Zugriff auf ${company.name}. Projekte und Dokumente bleiben dem Unternehmen erhalten.`}>
      <Button variant="secondary" onClick={() => setAsking(true)}>
        Unternehmen verlassen
      </Button>
      <ConfirmDialog open={asking} onOpenChange={setAsking} title={`${company.name} verlassen?`} confirmLabel="Verlassen" busy={busy} error={error} onConfirm={() => void confirm()}>
        <p>Zurück kommen Sie nur mit einer neuen Einladung.</p>
      </ConfirmDialog>
    </Section>
  );
}

function DeleteCompanyCard() {
  const { repository, company } = useWorkspace();
  const leave = useLeaveCompany();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirm = async () => {
    if (typed.trim() !== company.name) {
      setError("Der Name stimmt nicht überein.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await repository.deleteCompany(company.id);
      await leave();
      toast.success(`${company.name} wurde gelöscht`);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  };
  return (
    <Section title="Unternehmen löschen" text={`Löscht ${company.name} mit allen Projekten, Dokumenten, Hinweisen, Aufgaben und Mitgliedschaften. Das lässt sich nicht rückgängig machen.`}>
      <Button
        variant="danger"
        onClick={() => {
          setTyped("");
          setError(null);
          setAsking(true);
        }}
      >
        Unternehmen löschen
      </Button>
      <ConfirmDialog open={asking} onOpenChange={setAsking} title={`${company.name} löschen?`} confirmLabel="Endgültig löschen" busy={busy} onConfirm={() => void confirm()}>
        <p>Alle Daten dieses Unternehmens werden sofort und für alle Mitglieder gelöscht. Exportieren Sie sie vorher, falls Sie etwas aufbewahren müssen.</p>
        <Field label={`Zur Sicherheit eintippen: ${company.name}`} error={error}>
          {(props) => <Input {...props} value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />}
        </Field>
      </ConfirmDialog>
    </Section>
  );
}

/** Innerhalb der App gehört man immer zu einem Unternehmen. Der letzte Schritt liegt deshalb auf dem Startbildschirm. */
function DeleteAccountCard({ blockedBy }: { blockedBy: string[] }) {
  return (
    <Section
      title="Konto löschen"
      text={`Ihr Konto können Sie löschen, sobald Sie zu keinem Unternehmen mehr gehören. Verlassen oder löschen Sie dafür zuerst: ${blockedBy.join(", ")}. Danach bietet die App an, das Konto zu löschen.`}
    />
  );
}
