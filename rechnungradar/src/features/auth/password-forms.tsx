"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/field";
import { isEmail, MIN_PASSWORD_LENGTH } from "./messages";
import { AuthHeading, PasswordInput, SetupNotice, TextLink } from "./parts";
import { callbackUrl } from "./resend";
import { enterApp, useAuthClient, useEmail, useSubmit } from "./use-auth";

export function ForgotPasswordForm() {
  const client = useAuthClient();
  const { busy, setBusy, error, submit } = useSubmit();
  const [email, setEmail] = useEmail();
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!client) return;
    if (!isEmail(email.trim())) {
      setFieldError("Bitte eine gültige E-Mail-Adresse eingeben.");
      return;
    }
    setFieldError(null);
    if (await submit(() => client.auth.resetPasswordForEmail(email.trim(), { redirectTo: callbackUrl("/passwort-neu") }))) {
      setSent(true);
      setBusy(false);
    }
  };

  return (
    <>
      <AuthHeading title="Passwort vergessen">Wir schicken Ihnen einen Link, mit dem Sie ein neues Passwort festlegen.</AuthHeading>
      {!client ? (
        <SetupNotice />
      ) : sent ? (
        // Absichtlich ohne Auskunft, ob es das Konto gibt.
        <Notice title="E-Mail unterwegs">
          Falls es ein Konto mit {email.trim()} gibt, bekommen Sie gleich eine E-Mail. Der Link darin gilt eine Stunde.
        </Notice>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <Field label="E-Mail-Adresse" error={fieldError}>
            {(props) => (
              <Input {...props} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
            )}
          </Field>
          {error && <Notice tone="error">{error.message}</Notice>}
          <Button type="submit" className="w-full" busy={busy}>
            Link anfordern
          </Button>
        </form>
      )}
      <div className="mt-3">
        <TextLink href="/login">Zurück zur Anmeldung</TextLink>
      </div>
    </>
  );
}

export function NewPasswordForm({ signedIn }: { signedIn: boolean }) {
  const client = useAuthClient();
  const { busy, error, submit } = useSubmit();
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!client) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFieldError(`Bitte mindestens ${MIN_PASSWORD_LENGTH} Zeichen verwenden.`);
      return;
    }
    setFieldError(null);
    if (await submit(() => client.auth.updateUser({ password }))) enterApp("/uebersicht");
  };

  if (!client || !signedIn) {
    return (
      <>
        <AuthHeading title="Neues Passwort" />
        {!client ? (
          <SetupNotice />
        ) : (
          <>
            <Notice tone="warning" title="Dafür brauchen Sie einen gültigen Link">
              Der Link aus der E-Mail ist abgelaufen oder wurde schon benutzt.
            </Notice>
            <div className="mt-3">
              <TextLink href="/passwort-vergessen">Neuen Link anfordern</TextLink>
            </div>
          </>
        )}
      </>
    );
  }

  return (
    <>
      <AuthHeading title="Neues Passwort">Danach sind Sie direkt angemeldet.</AuthHeading>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="Neues Passwort" hint={`Mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`} error={fieldError}>
          {(props) => <PasswordInput {...props} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />}
        </Field>
        {error && <Notice tone="error">{error.message}</Notice>}
        <Button type="submit" className="w-full" busy={busy}>
          Passwort speichern
        </Button>
      </form>
    </>
  );
}
