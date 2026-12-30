"use client";

import { MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/field";
import { isEmail, MIN_PASSWORD_LENGTH } from "./messages";
import { AuthHeading, PasswordInput, SetupNotice, TextLink } from "./parts";
import { callbackUrl, ResendConfirmation } from "./resend";
import { enterApp, rememberNext, useAuthClient, useEmail, useSubmit } from "./use-auth";

export function RegisterForm({ next }: { next: string }) {
  const client = useAuthClient();
  const { busy, setBusy, error, submit } = useSubmit();
  const [name, setName] = useState("");
  const [email, setEmail] = useEmail();
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [sentTo, setSentTo] = useState<string | null>(null);
  const loginHref = next === "/uebersicht" ? "/login" : `/login?weiter=${encodeURIComponent(next)}`;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!client) return;
    const problems = {
      ...(name.trim().length >= 2 ? {} : { name: "Bitte Ihren Namen eingeben." }),
      ...(isEmail(email.trim()) ? {} : { email: "Bitte eine gültige E-Mail-Adresse eingeben." }),
      ...(password.length >= MIN_PASSWORD_LENGTH ? {} : { password: `Bitte mindestens ${MIN_PASSWORD_LENGTH} Zeichen verwenden.` }),
    };
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) return;

    let signedIn = false;
    const succeeded = await submit(async () => {
      const result = await client.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: name.trim() }, emailRedirectTo: callbackUrl(next) },
      });
      signedIn = Boolean(result.data.session);
      return result;
    });
    if (!succeeded) return;
    if (signedIn) enterApp(next);
    else {
      rememberNext(next);
      setSentTo(email.trim());
      setBusy(false);
    }
  };

  if (sentTo && client) {
    return (
      <>
        <MailCheck className="mb-4 size-11 text-teal-500" strokeWidth={1.6} aria-hidden="true" />
        <AuthHeading title="Bitte E-Mail bestätigen">
          Wir haben eine E-Mail an <strong className="break-words text-ink">{sentTo}</strong> geschickt. Öffnen Sie den Link darin, dann ist Ihr Konto aktiv.
        </AuthHeading>
        <div className="flex flex-wrap gap-2.5">
          <ResendConfirmation client={client} email={sentTo} />
          <Button size="sm" variant="quiet" onClick={() => setSentTo(null)}>
            Adresse ändern
          </Button>
        </div>
        <p className="mt-6 text-sm text-ink-2">
          Keine E-Mail bekommen? Schauen Sie im Spam-Ordner nach. Vielleicht gibt es mit dieser Adresse auch schon ein Konto.
        </p>
        <TextLink href={loginHref}>Zur Anmeldung</TextLink>
      </>
    );
  }

  return (
    <>
      <AuthHeading title="Konto anlegen">Danach legen Sie Ihr Unternehmen an und laden die ersten Dokumente hoch.</AuthHeading>
      {!client ? (
        <SetupNotice />
      ) : (
        <>
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <Field label="Ihr Name" error={fieldErrors.name}>
              {(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={120} />}
            </Field>
            <Field label="E-Mail-Adresse" error={fieldErrors.email}>
              {(props) => (
                <Input {...props} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
              )}
            </Field>
            <Field label="Passwort" hint={`Mindestens ${MIN_PASSWORD_LENGTH} Zeichen. Ein kurzer Satz ist leicht zu merken und sicher.`} error={fieldErrors.password}>
              {(props) => <PasswordInput {...props} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />}
            </Field>
            {error && <Notice tone="error">{error.message}</Notice>}
            <Button type="submit" className="w-full" busy={busy}>
              Konto anlegen
            </Button>
          </form>
          <p className="mt-3 text-ink-2">
            Schon registriert? <TextLink href={loginHref}>Anmelden</TextLink>
          </p>
        </>
      )}
    </>
  );
}
