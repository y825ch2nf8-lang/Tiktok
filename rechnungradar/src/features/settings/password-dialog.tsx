"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useWorkspace } from "@/data/workspace";
import { MIN_PASSWORD_LENGTH } from "../auth/messages";
import { PasswordInput } from "../auth/parts";
import { useAuthClient, useSubmit } from "../auth/use-auth";

/** Verlangt das bisherige Passwort, damit niemand an einem offenen Gerät das Konto übernimmt. */
export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const client = useAuthClient();
  const { user } = useWorkspace();
  const toast = useToast();
  const { busy, setBusy, error, submit } = useSubmit();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [errors, setErrors] = useState<{ current?: string; next?: string }>({});

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!client) return;
    const problems = {
      ...(current ? {} : { current: "Bitte Ihr bisheriges Passwort eingeben." }),
      ...(next.length >= MIN_PASSWORD_LENGTH ? {} : { next: `Bitte mindestens ${MIN_PASSWORD_LENGTH} Zeichen verwenden.` }),
    };
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;

    const saved = await submit(async () => {
      const check = await client.auth.signInWithPassword({ email: user.email, password: current });
      if (check.error?.code === "invalid_credentials") {
        setErrors({ current: "Das bisherige Passwort stimmt nicht." });
        return { error: { code: "invalid_credentials" } };
      }
      return check.error ? check : client.auth.updateUser({ password: next });
    });
    if (!saved) return;
    setBusy(false);
    toast.success("Passwort geändert");
    onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Passwort ändern"
      dismissable={!busy}
      footer={
        <>
          <DialogCancel onClick={onClose} disabled={busy} />
          <Button type="submit" form="passwort-aendern" busy={busy}>
            Passwort ändern
          </Button>
        </>
      }
    >
      <form id="passwort-aendern" onSubmit={onSubmit} noValidate className="space-y-4">
        {/* Damit Passwortmanager den richtigen Eintrag aktualisieren. */}
        <input type="email" autoComplete="username" value={user.email} readOnly hidden />
        <Field label="Bisheriges Passwort" error={errors.current}>
          {(props) => <PasswordInput {...props} value={current} onChange={(event) => setCurrent(event.target.value)} autoComplete="current-password" />}
        </Field>
        <Field label="Neues Passwort" hint={`Mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`} error={errors.next}>
          {(props) => <PasswordInput {...props} value={next} onChange={(event) => setNext(event.target.value)} autoComplete="new-password" />}
        </Field>
        {error && !errors.current && <Notice tone="error">{error.message}</Notice>}
      </form>
    </Dialog>
  );
}
