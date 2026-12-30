"use client";

import { Check, ChevronDown, CircleHelp, X } from "lucide-react";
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

const CHOICES: Array<{ status: Exclude<FindingStatus, "open">; label: string; Icon: typeof Check; icon: string }> = [
  { status: "confirmed", label: "Bestätigen", Icon: Check, icon: "text-mint-700" },
  { status: "rejected", label: "Ablehnen", Icon: X, icon: "text-red-700" },
  { status: "unclear", label: "Unklar", Icon: CircleHelp, icon: "text-amber-700" },
];

const amountText = (finding: Finding): string => {
  const amount = finding.status === "confirmed" ? finding.confirmedAmount : finding.amount;
  return amount === null ? "" : formatNumber(Math.abs(amount));
};

/** Der Mensch entscheidet: drei gleichwertige Knöpfe, Betrag und Notiz lassen sich vorher anpassen. */
export function DecisionForm({ finding, onDecided }: { finding: Finding; onDecided?: (finding: Finding) => void }) {
  const { decide, busy } = useDecision();
  const [changing, setChanging] = useState(false);
  const [adjusting, setAdjusting] = useState(finding.amount === null);
  const [amount, setAmount] = useState(() => amountText(finding));
  const [note, setNote] = useState(finding.decisionNote);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<FindingStatus | null>(null);

  if (finding.status !== "open" && !changing) return <DecisionSummary finding={finding} onChange={() => setChanging(true)} />;

  const choose = async (status: Exclude<FindingStatus, "open">) => {
    const value = amount.trim() ? parseGermanNumber(amount) : null;
    if (status === "confirmed" && amount.trim() && (value === null || value < 0 || value >= 1e9)) {
      setAdjusting(true);
      setError("Bitte einen Betrag eingeben, zum Beispiel 1.250,00.");
      return;
    }
    setError(null);
    setChosen(status);
    const saved = await decide(finding, { status, confirmedAmount: status === "confirmed" ? value : null, decisionNote: note.trim() });
    setChosen(null);
    if (saved) {
      setChanging(false);
      onDecided?.(finding);
    }
  };

  return (
    <div>
      <h4 className="font-bold">Ihre Entscheidung</h4>
      <div className="mt-2.5 grid grid-cols-3 gap-2 @2xl:grid-cols-1">
        {CHOICES.map(({ status, label, Icon, icon }) => (
          <Button
            key={status}
            variant="secondary"
            onClick={() => void choose(status)}
            disabled={busy}
            aria-pressed={changing ? finding.status === status : undefined}
            // Auf schmalen Karten steht das Symbol über dem Wort, sonst liefe der Text aus dem Knopf.
            className="min-w-0 px-1! py-2 aria-pressed:border-teal-500 aria-pressed:bg-teal-50 @2xl:justify-start @2xl:px-4!"
          >
            <span className="flex flex-col items-center gap-0.5 @2xl:flex-row @2xl:gap-2.5">
              {busy && chosen === status ? <Spinner className="size-5" /> : <Icon className={cn("size-5 shrink-0", icon)} strokeWidth={2.4} aria-hidden="true" />}
              {label}
            </span>
          </Button>
        ))}
      </div>
      {!adjusting ? (
        <Button variant="quiet" size="sm" className="mt-1.5 -ml-3" onClick={() => setAdjusting(true)} icon={<ChevronDown className="size-4.5" aria-hidden="true" />}>
          Betrag oder Notiz anpassen
        </Button>
      ) : (
        <div className="mt-4 space-y-3.5">
          <Field
            label="Übernommener Betrag netto in Euro"
            optional
            hint={finding.amount === null ? "Aus den Dokumenten ging kein Betrag hervor. Sie können ihn hier eintragen." : undefined}
            error={error}
          >
            {(props) => <Input {...props} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" className="tabular" />}
          </Field>
          <Field label="Notiz" optional>
            {(props) => <Textarea {...props} rows={2} value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} />}
          </Field>
        </div>
      )}
      {changing && (
        <Button variant="quiet" size="sm" className="mt-1.5 -ml-3" onClick={() => setChanging(false)} disabled={busy}>
          Entscheidung beibehalten
        </Button>
      )}
    </div>
  );
}

function DecisionSummary({ finding, onChange }: { finding: Finding; onChange: () => void }) {
  const members = useMembers();
  const name = members.data?.find((member) => member.userId === finding.decidedBy)?.name;
  return (
    <div>
      <h4 className="font-bold">Ihre Entscheidung</h4>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <FindingStatusBadge status={finding.status} />
        {finding.status === "confirmed" && (
          <span className="tabular font-semibold">{finding.confirmedAmount === null ? "Betrag noch offen" : `${formatEuro(finding.confirmedAmount)} netto`}</span>
        )}
      </div>
      <p className="mt-1.5 text-sm text-ink-2">
        {finding.decidedAt && `Am ${formatDate(finding.decidedAt)}`}
        {name && ` von ${name}`}
      </p>
      {finding.decisionNote && <p className="mt-2 text-sm break-words whitespace-pre-wrap">{finding.decisionNote}</p>}
      <Button variant="secondary" size="sm" className="mt-3" onClick={onChange}>
        Entscheidung ändern
      </Button>
    </div>
  );
}
