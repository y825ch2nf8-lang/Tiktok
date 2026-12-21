"""Agent 10 – Entry Optimizer: jetzt kaufen, auf Rücksetzer warten (Limit) oder gar nicht (Pump)."""
from __future__ import annotations

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, TokenContext


class EntryOptimizer(Agent):
    name = "entry_optimizer"
    title = "Entry Optimizer"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        s = board.settings.entry
        ev = Ev("model")
        tech = board.reports.get("technical")
        tm = tech.metrics if tech else {}
        price = ctx.price_usd
        rsi, vwap, ema21 = tm.get("rsi_5m"), tm.get("vwap_5m"), tm.get("ema21_5m")
        m5 = ctx.price_change.get("m5", 0.0)
        decision, limit = "now", None
        reasons = []
        if price <= 0:
            ev.missing("PRICE", "Kein Preis", severity="high")
            return self.report(0, 0.2, 0.0, ev=ev, metrics={"entry": "no", "limit_price": None},
                               summary="Kein Einstieg: Preis unbekannt")
        if rsi is not None and rsi > s.max_rsi_5m:
            decision = "no"
            reasons.append(f"RSI {rsi:.0f} > {s.max_rsi_5m:.0f}")
        if vwap and price > vwap * (1 + s.max_vwap_premium_pct / 100):
            decision = "no"
            reasons.append(f"Preis {price / vwap - 1:+.0%} über VWAP")
        if m5 > s.max_m5_pump_pct:
            decision = "no"
            reasons.append(f"+{m5:.0f} % in 5 min")
        if decision == "now":
            if ema21 and price > ema21 * 1.08:
                decision = "wait"
                limit = max(ema21, vwap or 0) * 1.01
                reasons.append(f"überdehnt ({price / ema21 - 1:+.0%} über EMA21) – Limit bei Rücksetzer")
            elif tech and tech.score < 50:
                decision = "wait"
                limit = price * 0.97
                reasons.append("Technik noch schwach – auf Bestätigung warten")
        if decision == "no":
            ev.fact("NO_CHASE", "Kein Kauf in einen extremen Pump: " + ", ".join(reasons), severity="medium")
        elif decision == "wait":
            ev.fact("WAIT_PULLBACK", "; ".join(reasons))
        else:
            ev.fact("ENTRY_NOW", "Einstieg jetzt sinnvoll: Trend intakt, nicht überdehnt")
        score = {"now": 75, "wait": 50, "no": 20}[decision]
        conf = 0.7 if tech and tech.confidence >= 0.5 else 0.4
        return self.report(score, conf, 1.0 if tech else 0.3, ev=ev,
                           metrics={"entry": decision, "limit_price": limit, "reasons": reasons},
                           summary={"now": "Einstieg: jetzt", "wait": "Einstieg: auf Rücksetzer warten",
                                    "no": "Einstieg: nein (Pump)"}[decision])
