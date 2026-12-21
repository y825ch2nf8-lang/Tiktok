// Kleine Bausteine: Karte, Kennzahl, Status-Abzeichen (immer Symbol + Wort), Balken-Meter.
import type { ReactNode } from "react";
import { ACTION_DE, KIND_DE, RISK_DE, SEVERITY_DE, SIGNAL_DE } from "@/lib/format";

export type Status = "good" | "warning" | "serious" | "critical" | "neutral";

const ICON: Record<Status, string> = { good: "✓", warning: "!", serious: "▲", critical: "✕", neutral: "•" };

export function Badge({ status, children, title }: { status: Status; children: ReactNode; title?: string }) {
  return (
    <span className={`badge badge-${status}`} title={title}>
      <span aria-hidden="true" className="badge-icon">
        {ICON[status]}
      </span>
      {children}
    </span>
  );
}

export function riskStatus(s: string | null | undefined): Status {
  if (s === "NORMAL") return "good";
  if (s === "CAUTION") return "warning";
  if (s === "PAUSED") return "serious";
  if (s === "KILLED") return "critical";
  return "neutral";
}

export function RiskBadge({ status, reason }: { status: string; reason?: string }) {
  return (
    <Badge status={riskStatus(status)} title={reason || undefined}>
      {RISK_DE[status] ?? status}
    </Badge>
  );
}

export function ActionBadge({ action, blocked }: { action: string; blocked?: boolean }) {
  if (blocked) return <Badge status="critical">Blockiert</Badge>;
  const st: Status = action === "BUY" ? "good" : action === "WATCH" ? "warning" : "neutral";
  return <Badge status={st}>{ACTION_DE[action] ?? action}</Badge>;
}

export function KindBadge({ kind }: { kind: string }) {
  const st: Status = kind === "fact" ? "neutral" : kind === "missing" ? "serious" : "warning";
  return <Badge status={st}>{KIND_DE[kind] ?? kind}</Badge>;
}

export function severityStatus(sev: string): Status {
  if (sev === "critical") return "critical";
  if (sev === "high") return "serious";
  if (sev === "medium") return "warning";
  return "neutral";
}

export function SeverityText({ sev }: { sev: string }) {
  return <span className={`sev sev-${severityStatus(sev)}`}>{SEVERITY_DE[sev] ?? sev}</span>;
}

export function SignalText({ signal }: { signal: string | null | undefined }) {
  if (!signal) return <span className="muted">–</span>;
  const arrow = signal === "bullish" ? "▲" : signal === "bearish" ? "▼" : signal === "block" ? "✕" : "▬";
  return (
    <span className="signal">
      <span aria-hidden="true">{arrow}</span> {SIGNAL_DE[signal] ?? signal}
    </span>
  );
}

export function Card({ title, subtitle, action, children, className }: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className ?? ""}`}>
      {(title || action) && (
        <header className="card-head">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p className="subtitle">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, delta, deltaGood }: { label: string; value: ReactNode; delta?: string; deltaGood?: boolean | null }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {delta && (
        <div className={`stat-delta ${deltaGood === true ? "up" : deltaGood === false ? "down" : ""}`}>{delta}</div>
      )}
    </div>
  );
}

/** Balken 0..max. tone="accent" (blau) oder eine Status-Farbe für Schweregrade. */
export function Meter({ value, max = 100, tone = "accent", label }: { value: number | null | undefined; max?: number; tone?: Status | "accent"; label: string }) {
  const v = typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
  return (
    <div className={`meter meter-${tone}`} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={v} aria-label={label}>
      <div className="meter-fill" style={{ width: `${(v / max) * 100}%` }} />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="error" role="alert">
      <span aria-hidden="true">✕ </span>
      {error}
    </p>
  );
}

export function Mono({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <code className="mono" title={title}>
      {children}
    </code>
  );
}
