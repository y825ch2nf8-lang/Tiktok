"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/field";
import { isEmail } from "./messages";
import { AuthHeading, DemoOffer, PasswordInput, SetupNotice, TextLink } from "./parts";
import { ResendConfirmation } from "./resend";
import { enterApp, useAuthClient, useEmail, useSubmit } from "./use-auth";

export function LoginForm({ next, linkFailed }: { next: string; linkFailed: boolean }) {
  const client = useAuthClient();
  const { busy, error, submit } = useSubmit();
  const [email, setEmail] = useEmail();
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const invited = next.startsWith("/einladung/");
  const withNext = (path: string) => (next === "/uebersicht" ? path : `${path}?weiter=${encodeURIComponent(next)}`);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!client) return;
    const problems = {
      ...(isEmail(email.trim()) ? {} : { email: "Bitte eine gültige E-Mail-Adresse eingeben." }),
      ...(password ? {} : { password: "Bitte Ihr Passwort eingeben." }),
    };
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) return;
    if (await submit(() => client.auth.signInWithPassword({ email: email.trim(), password }))) enterApp(next);
  };

  return (
    <>
      <AuthHeading title="Anmelden">
        {invited
          ? "Sie wurden eingeladen. Melden Sie sich an oder legen Sie ein Konto an, um die Einladung anzunehmen."
          : "Vergessene Leistungen finden, bevor die Rechnung rausgeht."}
      </AuthHeading>
      {linkFailed && (
        <Notice tone="warning" title="Der Link konnte nicht geöffnet werden" className="mb-5">
          Er ist abgelaufen oder wurde in einem anderen Browser angefordert. Versuchen Sie, sich anzumelden, oder fordern Sie einen neuen Link an.
        </Notice>
      )}
      {!client ? (
        <SetupNotice />
      ) : (
        <>
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <Field label="E-Mail-Adresse" error={fieldErrors.email}>
              {(props) => (
                <Input {...props} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
              )}
            </Field>
            <Field label="Passwort" error={fieldErrors.password}>
              {(props) => <PasswordInput {...props} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />}
            </Field>
            {error && (
              <Notice tone="error" action={error.code === "email_not_confirmed" ? <ResendConfirmation client={client} email={email.trim()} /> : undefined}>
                {error.message}
              </Notice>
            )}
            <Button type="submit" className="w-full" busy={busy}>
              Anmelden
            </Button>
          </form>
          <div className="mt-2 flex flex-wrap justify-between gap-x-6">
            <TextLink href={withNext("/registrieren")}>Konto anlegen</TextLink>
            <TextLink href="/passwort-vergessen">Passwort vergessen?</TextLink>
          </div>
          {!invited && <DemoOffer />}
        </>
      )}
    </>
  );
}
