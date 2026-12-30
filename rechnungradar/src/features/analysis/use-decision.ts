"use client";

import { useToast } from "@/components/ui/toast";
import { useAction } from "@/data/queries";
import type { FindingDecision } from "@/data/repository";
import type { Finding } from "@/domain/types";
import { formatEuro } from "@/lib/format";

const message = ({ status, confirmedAmount }: FindingDecision): string =>
  status === "confirmed"
    ? confirmedAmount === null
      ? "Bestätigt, Betrag noch offen"
      : `Bestätigt: ${formatEuro(confirmedAmount)}`
    : status === "rejected"
      ? "Abgelehnt"
      : "Als unklar markiert";

/** Eine Entscheidung speichern. Jede lässt sich mit einem Tippen zurücknehmen. */
export function useDecision() {
  const toast = useToast();
  const save = useAction(
    (repository, { finding, decision }: { finding: Finding; decision: FindingDecision }) => repository.decideFinding(finding.id, decision),
    ["findings"],
  );
  const decide = async (finding: Finding, decision: FindingDecision): Promise<boolean> => {
    try {
      await save.mutateAsync({ finding, decision });
    } catch {
      return false; // Die Meldung zeigt useAction.
    }
    toast.success(message(decision), {
      label: "Rückgängig",
      onClick: () =>
        save.mutate({ finding, decision: { status: finding.status, confirmedAmount: finding.confirmedAmount, decisionNote: finding.decisionNote } }),
    });
    return true;
  };
  return { decide, busy: save.isPending };
}
