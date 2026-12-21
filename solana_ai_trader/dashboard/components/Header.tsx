"use client";
import type { Control } from "@/lib/api";
import { eur } from "@/lib/format";
import type { State } from "@/lib/types";
import { Badge, RiskBadge } from "./ui";

export function Header({ state, connected, demo, control }: { state: State | null; connected: boolean; demo: boolean; control: Control }) {
  const killed = state?.risk.status === "KILLED";
  return (
    <header className="topbar">
      <div className="brand">
        <h1>Solana AI Trader</h1>
        {state && (state.mode === "live" ? <Badge status="critical">LIVE – echtes Geld</Badge> : <Badge status="neutral">Paper – kein echtes Geld</Badge>)}
        {demo && <Badge status="warning">Demo-Daten</Badge>}
      </div>
      <div className="topbar-right">
        {state && (
          <>
            <span className="equity" title="Aktuelles Kapital">
              {eur(state.portfolio.equity_eur)}
            </span>
            <RiskBadge status={state.risk.status} reason={state.risk.reason} />
          </>
        )}
        <span className={`conn ${connected ? "conn-on" : "conn-off"}`}>
          <span aria-hidden="true" className="conn-dot" />
          {connected ? "live verbunden" : "getrennt"}
        </span>
        {killed ? (
          <button
            className="btn"
            onClick={() => void control("/api/killswitch", { active: false }, "Not-Aus aufheben? Der Bot darf danach wieder kaufen.")}
          >
            Not-Aus aufheben
          </button>
        ) : (
          <button
            className="btn btn-danger btn-kill"
            disabled={!state}
            onClick={() =>
              void control(
                "/api/killswitch",
                { active: true, reason: "über das Dashboard ausgelöst" },
                "Not-Aus auslösen? Der Bot kauft dann nichts mehr. Offene Positionen werden weiter mit Stop-Loss überwacht – „Alle schließen“ im Reiter Trading verkauft sofort.",
              )
            }
          >
            Not-Aus
          </button>
        )}
      </div>
    </header>
  );
}
