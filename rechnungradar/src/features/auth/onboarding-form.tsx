"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/field";
import { rememberCompany } from "@/data/company-choice";
import { errorMessage } from "@/data/repository";
import { useRepository } from "@/data/workspace";
import type { Mode } from "@/lib/config";
import { loadPage } from "@/lib/load-page";
import { DeleteAccountDialog } from "../settings/delete-account-dialog";
import { AuthHeading } from "./parts";

export function OnboardingForm({ mode }: { mode: Mode }) {
  const repository = useRepository(mode);
  const [name, setName] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const resetDemo = async () => {
    try {
      await repository.deleteAccount();
      rememberCompany("demo", null);
      loadPage("/uebersicht");
    } catch (cause) {
      setError(errorMessage(cause));
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setFieldError("Bitte den Namen des Unternehmens eingeben.");
      return;
    }
    setFieldError(null);
    setError(null);
    setBusy(true);
    try {
      await repository.createCompany(name.trim());
      loadPage("/uebersicht");
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  };

  return (
    <>
      <AuthHeading title="Ihr Unternehmen anlegen">Projekte, Dokumente und Hinweise gehören immer zu einem Unternehmen. Sie können später weitere anlegen.</AuthHeading>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="Name des Unternehmens" error={fieldError}>
          {(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} autoComplete="organization" maxLength={120} />}
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" className="w-full" busy={busy}>
          Unternehmen anlegen
        </Button>
      </form>
      <p className="mt-6 text-sm text-ink-2">
        Sie gehören zu einem bestehenden Unternehmen? Dann legen Sie hier nichts an, sondern öffnen Sie den Einladungslink, den Sie bekommen haben.
      </p>
      <div className="mt-1 -ml-4 flex flex-wrap">
        <Button
          variant="quiet"
          onClick={() => {
            void repository.signOut().finally(() => loadPage("/login"));
          }}
        >
          {mode === "demo" ? "Demo beenden" : "Abmelden"}
        </Button>
        {mode === "demo" ? (
          <Button variant="quiet" onClick={() => void resetDemo()}>
            Beispieldaten wiederherstellen
          </Button>
        ) : (
          <Button variant="quiet" onClick={() => setDeleting(true)}>
            Konto löschen
          </Button>
        )}
      </div>
      {deleting && <DeleteAccountDialog onClose={() => setDeleting(false)} />}
    </>
  );
}
