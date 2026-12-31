"use client";

import { Check, CircleHelp, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useMembers } from "@/data/queries";
import type { Finding, FindingStatus } from "@/domain/types";
import { cn } from "@/lib/cn";
import { formatDate, formatEuro, formatNumber } from "@/lib/format";
import { parseGermanNumber } from "@/lib/numbers";
import { FindingStatusBadge } from "./finding-parts";
import { useDecision } from "./use-decision";

type Choice = Exclude<FindingStatus, "open">;

const CHOICES: Array<{ status: Choice; label: string; Icon: typeof Check; icon: string; box: string }> = [
  { status: "confirmed", label: "Bestätigen", Icon: Check, icon: "text-mint-700", box: "border-mint-400 bg-mint-50 hover:bg-mint-100" },
  { status: "rejected", label: "Ablehnen", Icon: X, icon: "text-red-700", box: "border-line-strong bg-surface hover:bg-page" },
  { status: "unclear", label: "Unklar", Icon: CircleHelp, icon: "text-amber-700", box: "border-amber-100 bg-amber-50 hover:bg-amber-100" },
];

const amountText = (finding: Finding): string => {
  const amount = finding.status === "confirmed" ? finding.confirmedAmount : finding.amount;
  return amount === null ? "" : formatNumber(Math.abs(amount));
};

/** Betrag, Notiz und Entscheidung zu einem Hinweis. Beim Wechsel des Hinweises muss die Komponente neu beginnen (key). */
export function useDecisionForm(finding: Finding, onDecided: (finding: Finding) => void) {
  const { decide, busy } = useDecision();
  const [open, setOpen] = useState(finding.amount === null);
  const [amount, setAmount] = useState(() => amountText(finding));
  const [note, setNote] = useState(finding.decisionNote);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Choice | null>(null);

  const choose = async (status: Choice) => {
    const value = amount.trim() ? parseGermanNumber(amount) : null;
    if (status === "confirmed" && amount.trim() && (value === null || value < 0 || value >= 1e9)) {
      setOpen(true);
      setError("Bitte einen Betrag eingeben, zum Beispiel 1.250,00.");
      return;
    }
    setError(null);
    setChosen(status);
    const saved = await decide(finding, { status, confirmedAmount: status === "confirmed" ? value : null, decisionNote: note.trim() });
    setChosen(null);
    if (saved) onDecided(finding);
  };

  // Der Betrag, der mit „Bestätigen“ übernommen wird. Er steht neben der Frage und folgt einer Änderung im Formular.
  const value = amount.trim() ? parseGermanNumber(amount) : null;
  const amountLabel = value === null || value < 0 ? null : formatEuro(value);

  return { open, setOpen, amount, setAmount, amountLabel, note, setNote, error, busy, chosen, choose: (status: Choice) => void choose(status) };
}

export type DecisionState = ReturnType<typeof useDecisionForm>;

/** Drei gleich große Knöpfe. Keiner ist vorausgewählt: Die App findet, der Mensch entscheidet. */
export function DecisionButtons({ form, current }: { form: DecisionState; current?: FindingStatus }) {
  return (
    <div role="group" aria-label="Ihre Entscheidung" className="grid w-full grid-cols-3 gap-2 sm:gap-3">
      {CHOICES.map(({ status, label, Icon, icon, box }) => (
        <button
          key={status}
          type="button"
          onClick={() => form.choose(status)}
          disabled={form.busy}
          aria-pressed={current ? current === status : undefined}
          className={cn(
            "flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-inner border-2 px-1 font-bold transition-colors select-none disabled:opacity-55",
            "aria-pressed:border-teal-600 sm:min-h-13 sm:flex-row sm:gap-2",
            box,
          )}
        >
          {form.busy && form.chosen === status ? <Spinner className="size-5.5" /> : <Icon className={cn("size-5.5 shrink-0", icon)} strokeWidth={2.6} aria-hidden="true" />}
          {label}
        </button>
      ))}
    </div>
  );
}

export function DecisionFields({ form, finding }: { form: DecisionState; finding: Finding }) {
  return (
    <div className="grid gap-3.5 sm:grid-cols-2">
      <Field
        label="Übernommener Betrag netto in Euro"
        optional
        hint={finding.amount === null ? "Aus den Dokumenten ging kein Betrag hervor. Sie können ihn hier eintragen." : undefined}
        error={form.error}
      >
        {(props) => <Input {...props} inputMode="decimal" value={form.amount} onChange={(event) => form.setAmount(event.target.value)} placeholder="0,00" className="tabular" />}
      </Field>
      <Field label="Notiz" optional>
        {(props) => <Textarea {...props} rows={2} value={form.note} onChange={(event) => form.setNote(event.target.value)} maxLength={2000} />}
      </Field>
    </div>
  );
}

export function DecisionSummary({ finding, onChange }: { finding: Finding; onChange: () => void }) {
  const members = useMembers();
  const name = members.data?.find((member) => member.userId === finding.decidedBy)?.name;
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <FindingStatusBadge status={finding.status} />
          {finding.status === "confirmed" && (
            <span className="tabular font-semibold">{finding.confirmedAmount === null ? "Betrag noch offen" : `${formatEuro(finding.confirmedAmount)} netto`}</span>
          )}
        </p>
        {finding.decidedAt && (
          <p className="mt-0.5 text-sm text-ink-2">
            Entschieden am {formatDate(finding.decidedAt)}
            {name && ` von ${name}`}
          </p>
        )}
      </div>
      <Button variant="secondary" onClick={onChange}>
        Entscheidung ändern
      </Button>
    </div>
  );
}
