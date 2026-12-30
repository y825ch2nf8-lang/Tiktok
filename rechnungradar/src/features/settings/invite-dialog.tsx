"use client";

import { Copy, Share } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useAction } from "@/data/queries";
import { errorMessage } from "@/data/repository";
import { useWorkspace } from "@/data/workspace";
import { memberRoleLabel } from "@/domain/labels";
import type { Invitation } from "@/domain/types";
import { isEmail } from "../auth/messages";

/** Erstellt einen Einladungslink. Verschickt wird er vom Nutzer selbst, die App sendet keine E-Mails. */
export function InviteDialog({ onClose }: { onClose: () => void }) {
  const { company, mode } = useWorkspace();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Invitation["role"]>("member");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const create = useAction((repository, input: { email: string | null; role: Invitation["role"] }, companyId) => repository.createInvitation(companyId, input), ["invitations"], { silent: true });

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (address && !isEmail(address)) {
      setFieldError("Bitte eine gültige E-Mail-Adresse eingeben oder das Feld leer lassen.");
      return;
    }
    setFieldError(null);
    try {
      const token = await create.mutateAsync({ email: address || null, role });
      setLink(`${window.location.origin}/einladung/${token}`);
    } catch {
      // Die Meldung steht im Formular.
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link kopiert");
    } catch {
      toast.error("Kopieren ist in diesem Browser nicht möglich. Bitte markieren Sie den Link und kopieren Sie ihn von Hand.");
    }
  };
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const share = () => {
    if (!link) return;
    // Abbrechen im Teilen-Fenster ist kein Fehler.
    navigator.share({ title: `Einladung zu ${company.name}`, text: `Sie sind zu ${company.name} in RechnungRadar AI eingeladen:`, url: link }).catch(() => undefined);
  };

  if (link) {
    return (
      <Dialog
        open
        onOpenChange={(open) => !open && onClose()}
        title="Einladungslink"
        description="Bitte senden Sie den Link selbst, die App verschickt keine E-Mail. Er ist 7 Tage gültig und wird nur jetzt angezeigt."
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Fertig
            </Button>
            {canShare && (
              <Button variant="secondary" icon={<Share className="size-4.5" aria-hidden="true" />} onClick={share}>
                Teilen
              </Button>
            )}
            <Button icon={<Copy className="size-4.5" aria-hidden="true" />} onClick={() => void copy()}>
              Link kopieren
            </Button>
          </>
        }
      >
        <Input aria-label="Einladungslink" readOnly value={link} onFocus={(event) => event.target.select()} />
        {mode === "demo" && (
          <Notice className="mt-4" title="In der Demo kann niemand beitreten">
            Die Beispieldaten liegen nur in diesem Browser. Mit einem echten Konto führt der Link direkt in Ihr Unternehmen.
          </Notice>
        )}
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Person einladen"
      description={`Die eingeladene Person sieht alle Projekte von ${company.name}.`}
      dismissable={!create.isPending}
      footer={
        <>
          <DialogCancel onClick={onClose} disabled={create.isPending} />
          <Button type="submit" form="einladen" busy={create.isPending}>
            Link erstellen
          </Button>
        </>
      }
    >
      <form id="einladen" onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="E-Mail-Adresse" optional hint="Mit Adresse kann nur diese Person den Link benutzen. Ohne Adresse kann ihn jeder einmal einlösen, der ihn hat." error={fieldError}>
          {(props) => <Input {...props} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />}
        </Field>
        <Field label="Rolle">
          {(props) => (
            <Select {...props} value={role} onChange={(event) => setRole(event.target.value as Invitation["role"])}>
              <option value="member">{memberRoleLabel.member}</option>
              <option value="admin">{memberRoleLabel.admin}</option>
            </Select>
          )}
        </Field>
        {create.isError && <Notice tone="error">{errorMessage(create.error)}</Notice>}
      </form>
    </Dialog>
  );
}
