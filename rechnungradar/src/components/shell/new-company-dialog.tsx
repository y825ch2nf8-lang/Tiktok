"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/data/repository";
import { useWorkspace } from "@/data/workspace";

export function NewCompanyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { repository, reloadSession, switchCompany } = useWorkspace();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError("Bitte den Namen des Unternehmens eingeben.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await repository.createCompany(name.trim());
      await reloadSession();
      switchCompany(id);
      setName("");
      onOpenChange(false);
      toast.success("Unternehmen angelegt");
      router.push("/uebersicht");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Unternehmen anlegen"
      description="Projekte, Dokumente und Mitglieder sind von Ihren anderen Unternehmen vollständig getrennt."
      dismissable={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
            Abbrechen
          </Button>
          <Button type="submit" form="unternehmen-anlegen" busy={busy}>
            Unternehmen anlegen
          </Button>
        </>
      }
    >
      <form id="unternehmen-anlegen" onSubmit={submit} noValidate>
        <Field label="Name des Unternehmens" error={error}>
          {(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} maxLength={120} autoComplete="organization" />}
        </Field>
      </form>
    </Dialog>
  );
}
