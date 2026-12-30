"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/data/repository";
import { useRepository } from "@/data/workspace";
import { loadPage } from "@/lib/load-page";

export function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const repository = useRepository("cloud");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await repository.deleteAccount();
      loadPage("/login");
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  };
  return (
    <ConfirmDialog open onOpenChange={(open) => !open && onClose()} title="Konto endgültig löschen?" confirmLabel="Konto löschen" busy={busy} error={error} onConfirm={() => void confirm()}>
      <p>Ihr Zugang, Ihr Name und Ihre E-Mail-Adresse werden sofort gelöscht. Das lässt sich nicht rückgängig machen.</p>
    </ConfirmDialog>
  );
}
