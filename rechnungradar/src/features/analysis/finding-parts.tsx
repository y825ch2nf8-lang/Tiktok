import { Check, CircleHelp, X } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/badge";
import { findingStatusLabel } from "@/domain/labels";
import { signedAmount } from "@/domain/stats";
import type { Finding, FindingStatus } from "@/domain/types";
import { cn } from "@/lib/cn";
import { formatEuro } from "@/lib/format";

const statusStyle: Record<Exclude<FindingStatus, "open">, { tone: Tone; Icon: typeof Check }> = {
  confirmed: { tone: "mint", Icon: Check },
  rejected: { tone: "neutral", Icon: X },
  unclear: { tone: "amber", Icon: CircleHelp },
};

export function FindingStatusBadge({ status }: { status: FindingStatus }) {
  if (status === "open") return <Badge tone="teal">{findingStatusLabel.open}</Badge>;
  const { tone, Icon } = statusStyle[status];
  return (
    <Badge tone={tone} icon={<Icon className="size-4" strokeWidth={2.4} aria-hidden="true" />}>
      {findingStatusLabel[status]}
    </Badge>
  );
}

/** Betrag eines Hinweises. Minus steht für „zu viel berechnet“, also eine Korrektur zugunsten des Kunden. */
export function FindingAmount({ finding, className }: { finding: Finding; className?: string }) {
  const amount = signedAmount(finding);
  return (
    <span className={cn("tabular whitespace-nowrap", amount === null ? "text-ink-2" : "font-semibold", finding.status === "rejected" && "text-ink-2 line-through", className)}>
      {amount === null ? "Ohne Betrag" : formatEuro(amount)}
    </span>
  );
}
