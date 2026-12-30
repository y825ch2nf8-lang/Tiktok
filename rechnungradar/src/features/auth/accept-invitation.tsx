"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Skeleton } from "@/components/ui/feedback";
import { errorMessage } from "@/data/repository";
import { companyStorageKey, useRepository } from "@/data/workspace";
import { memberRoleLabel } from "@/domain/labels";
import { AuthHeading, TextLink } from "./parts";
import { enterApp } from "./use-auth";

export function AcceptInvitation({ token }: { token: string }) {
  const repository = useRepository("cloud");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const invitation = useQuery({ queryKey: ["invitation", token], queryFn: () => repository.previewInvitation(token), retry: false });

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      const companyId = await repository.acceptInvitation(token);
      try {
        window.localStorage.setItem(companyStorageKey("cloud"), companyId);
      } catch {
        // Dann öffnet sich das zuerst beigetretene Unternehmen.
      }
      enterApp("/uebersicht");
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  };

  if (invitation.isPending) return <Skeleton className="h-40 w-full" />;
  if (invitation.isError || !invitation.data) {
    return (
      <>
        <AuthHeading title="Einladung" />
        <Notice tone="error" title="Diese Einladung funktioniert nicht">
          {errorMessage(invitation.error)}
        </Notice>
        <div className="mt-3">
          <TextLink href="/uebersicht">Zu meinen Unternehmen</TextLink>
        </div>
      </>
    );
  }
  return (
    <>
      <AuthHeading title={`Einladung von ${invitation.data.companyName}`}>
        Sie sollen Projekte und Rechnungsprüfungen gemeinsam bearbeiten. Ihre Rolle: {memberRoleLabel[invitation.data.role]}.
      </AuthHeading>
      {error && (
        <Notice tone="error" className="mb-4">
          {error}
        </Notice>
      )}
      <Button className="w-full" busy={busy} onClick={() => void accept()}>
        Einladung annehmen
      </Button>
      <div className="mt-2">
        <TextLink href="/uebersicht">Jetzt nicht</TextLink>
      </div>
    </>
  );
}
