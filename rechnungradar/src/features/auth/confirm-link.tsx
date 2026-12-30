"use client";

import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { safeNextPath } from "@/lib/config";
import { AuthHeading, SetupNotice, TextLink } from "./parts";
import { enterApp, takeRememberedNext, useAuthClient, useSubmit } from "./use-auth";

/**
 * Löst den Link aus der E-Mail erst auf Knopfdruck ein. Mailprogramme öffnen Links oft vorab zur Prüfung
 * und würden den Einmal-Code sonst verbrauchen.
 */
export function ConfirmLink({ tokenHash, type }: { tokenHash: string | null; type: "email" | "recovery" }) {
  const client = useAuthClient();
  const { busy, error, submit } = useSubmit();
  const recovery = type === "recovery";

  if (!client) {
    return (
      <>
        <AuthHeading title="Link öffnen" />
        <SetupNotice />
      </>
    );
  }

  const confirm = async () => {
    if (!tokenHash) return;
    if (await submit(() => client.auth.verifyOtp({ token_hash: tokenHash, type }))) {
      enterApp(recovery ? "/passwort-neu" : safeNextPath(takeRememberedNext()));
    }
  };

  return (
    <>
      <AuthHeading title={recovery ? "Neues Passwort festlegen" : "E-Mail-Adresse bestätigen"}>
        {recovery ? "Mit einem Klick geht es weiter zum neuen Passwort." : "Nur noch ein Klick, dann ist Ihr Konto aktiv."}
      </AuthHeading>
      {!tokenHash || error ? (
        <>
          <Notice tone="error" title="Der Link funktioniert nicht">
            {error?.message ?? "Er ist unvollständig. Bitte öffnen Sie ihn direkt aus der E-Mail."}
          </Notice>
          <div className="mt-3 flex flex-wrap gap-x-6">
            {recovery ? (
              <TextLink href="/passwort-vergessen">Neuen Link anfordern</TextLink>
            ) : (
              <TextLink href="/login">Zur Anmeldung</TextLink>
            )}
          </div>
        </>
      ) : (
        <Button className="w-full" busy={busy} onClick={() => void confirm()}>
          {recovery ? "Weiter zum neuen Passwort" : "E-Mail-Adresse bestätigen"}
        </Button>
      )}
    </>
  );
}
