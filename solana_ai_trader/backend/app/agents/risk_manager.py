"""Agent 13 – Risk Management mit Veto-Recht: Not-Aus, Pausen, Positionslimit, Doppelkauf-Schutz."""
from __future__ import annotations

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, Regime, RiskStatus, Signal, TokenContext


class RiskManager(Agent):
    name = "risk_manager"
    title = "Risk Management AI"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        s, pf = board.settings, board.portfolio
        ev = Ev("risk_engine")
        veto, mult = False, 1.0
        st = board.risk_status
        if st in (RiskStatus.KILLED, RiskStatus.PAUSED):
            ev.fact("RISK_STATUS", f"Trading gestoppt ({st.value}): {board.risk_reason or 'Limit erreicht'}",
                    severity="critical")
            veto = True
        elif st == RiskStatus.CAUTION:
            ev.fact("RISK_CAUTION", f"Vorsicht-Modus: {board.risk_reason} – halbe Größe", severity="medium")
            mult = 0.5
        if len(pf.open_positions) >= s.risk.max_open_positions:
            ev.fact("MAX_POSITIONS", f"Schon {len(pf.open_positions)} offene Positionen (Maximum "
                                     f"{s.risk.max_open_positions})", severity="critical")
            veto = True
        if any(p.mint == ctx.mint for p in pf.open_positions):
            ev.fact("ALREADY_HELD", "Token ist bereits im Portfolio – kein Nachkauf", severity="critical")
            veto = True
        dd = (1 - pf.equity_usd / pf.start_equity_usd) * 100 if pf.start_equity_usd > 0 else 0.0
        if board.regime.regime == Regime.HIGH_VOL:
            ev.fact("VOLATILITY", "Hohe Marktvolatilität – Größe wird über das Regime reduziert", severity="low")
        if not veto:
            ev.fact("LIMITS_OK", f"Limits ok (Drawdown {dd:.1f} %, {len(pf.open_positions)} offene Positionen)")
        score = 0 if veto else 60 if mult < 1 else 100
        return self.report(score, 1.0, 1.0, Signal.BLOCK if veto else None, ev,
                           {"risk_status": st.value, "size_mult": mult, "drawdown_pct": round(dd, 2), "veto": veto},
                           "VETO: " + "; ".join(e.message for e in ev.items if e.severity == "critical")
                           if veto else f"Freigabe (Status {st.value})")
