"use client";

import { KeyRound } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/feedback";
import { Checkbox, Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/data/repository";
import { useWorkspace } from "@/data/workspace";
import { PasswordDialog } from "./password-dialog";

export function GeneralTab() {
  const { user, company, mode, canManage, repository } = useWorkspace();
  const [changingPassword, setChangingPassword] = useState(false);
  return (
    <div className="space-y-5">
      <Card className="p-5">
        <SectionHeader title="Ihr Profil" className="mb-4" />
        <NameForm
          key={user.name}
          label="Name"
          hint="So sehen Sie andere im Team, bei Aufgaben und in Prüfberichten."
          problem="Bitte Ihren Namen eingeben."
          value={user.name}
          autoComplete="name"
          onSave={(name) => repository.updateProfile(name)}
        />
        <dl className="mt-5 border-t border-line pt-4">
          <dt className="text-sm text-ink-2">E-Mail-Adresse</dt>
          <dd className="font-semibold break-words">{user.email}</dd>
        </dl>
        {mode === "cloud" && (
          <Button variant="secondary" className="mt-4" icon={<KeyRound className="size-4.5" aria-hidden="true" />} onClick={() => setChangingPassword(true)}>
            Passwort ändern
          </Button>
        )}
      </Card>

      <Card className="p-5">
        <SectionHeader title="Unternehmen" className="mb-4" />
        {canManage ? (
          <NameForm
            key={`${company.id}-${company.name}`}
            label="Name des Unternehmens"
            hint="Steht auf Prüfberichten und Einladungen."
            problem="Bitte den Namen des Unternehmens eingeben."
            value={company.name}
            autoComplete="organization"
            onSave={(name) => repository.updateCompany(company.id, { name })}
          />
        ) : (
          <>
            <p className="font-semibold">{company.name}</p>
            <p className="mt-1 text-sm text-ink-2">Ändern können das Inhaber und Verwaltung.</p>
          </>
        )}
      </Card>

      <PlusCard />
      {changingPassword && <PasswordDialog onClose={() => setChangingPassword(false)} />}
    </div>
  );
}

function NameForm({
  label,
  hint,
  problem,
  value,
  autoComplete,
  onSave,
}: {
  label: string;
  hint: ReactNode;
  problem: string;
  value: string;
  autoComplete: string;
  onSave: (name: string) => Promise<void>;
}) {
  const { reloadSession } = useWorkspace();
  const toast = useToast();
  const [name, setName] = useState(value);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setFieldError(problem);
      return;
    }
    setFieldError(null);
    setError(null);
    setBusy(true);
    try {
      await onSave(name.trim());
      await reloadSession();
      toast.success("Gespeichert");
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(false);
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Field label={label} hint={hint} error={fieldError}>
        {(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} maxLength={120} autoComplete={autoComplete} />}
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" busy={busy} disabled={name.trim() === value}>
        Speichern
      </Button>
    </form>
  );
}

function PlusCard() {
  const { company, canManage, repository, reloadSession } = useWorkspace();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const toggle = async (projectsPlus: boolean) => {
    setBusy(true);
    try {
      await repository.updateCompany(company.id, { projectsPlus });
      await reloadSession();
      toast.success(projectsPlus ? "Projects Plus ist eingeschaltet" : "Projects Plus ist ausgeschaltet");
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
    setBusy(false);
  };
  return (
    <Card className="p-5">
      <SectionHeader title="Zusatzmodul" className="mb-4" />
      <Checkbox
        label="Projects Plus"
        hint={
          canManage
            ? "Projektstatus, Aufgabentafel, Dokumentenübersicht, Team und Termine. Beim Ausschalten verschwindet nur der Menüpunkt, Ihre Daten bleiben erhalten."
            : "Projektstatus, Aufgabentafel, Dokumentenübersicht, Team und Termine. Ein- und ausschalten können das Inhaber und Verwaltung."
        }
        checked={company.projectsPlus}
        disabled={!canManage || busy}
        onChange={(event) => void toggle(event.target.checked)}
      />
    </Card>
  );
}
