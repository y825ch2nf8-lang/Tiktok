"""Agent 9 – Liquidity Analyst: Preisimpact, Exit-Liquidität, Round-Trip-Kosten. Blockiert unrealistische Exits."""
from __future__ import annotations

import math

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, Signal, TokenContext
from app.engine.fees import FeeModel, price_impact


class LiquidityAnalyst(Agent):
    name = "liquidity"
    title = "Liquidity Analyst"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        s = board.settings
        ev = Ev("dexscreener")
        liq = ctx.liquidity_usd
        size = board.portfolio.max_trade_usd
        if liq <= 0:
            ev.missing("LIQUIDITY", "Liquidität unbekannt – kein Kauf", severity="critical")
            return self.report(0, 0.3, 0.0, Signal.BLOCK, ev, {"liquidity_usd": 0}, "Liquidität unbekannt – BLOCK")
        fm = FeeModel(s)
        entry = price_impact(size, liq) * 100
        exit_ = price_impact(size, liq) * 100
        rt = fm.roundtrip_pct(size, liq, ctx.sol_price_usd, ctx.dex_id)
        block = False
        if liq < s.liquidity.min_liquidity_usd:
            ev.fact("LOW_LIQUIDITY", f"Liquidität {liq:,.0f} $ < Minimum {s.liquidity.min_liquidity_usd:,.0f} $",
                    severity="critical")
            block = True
        if exit_ > s.liquidity.max_exit_impact_pct:
            ev.fact("EXIT_IMPACT", f"Ausstieg würde den Preis um {exit_:.1f} % drücken", severity="critical")
            block = True
        if rt > s.liquidity.max_roundtrip_cost_pct:
            ev.fact("ROUNDTRIP_COST", f"Kauf+Verkauf kosten {rt:.1f} % – zu teuer", severity="critical")
            block = True
        if not block:
            ev.fact("EXIT_OK", f"Ausstieg mit ~{exit_:.2f} % Preisimpact möglich; Round-Trip-Kosten ~{rt:.1f} %")
        if ctx.history and len(ctx.history) >= 2 and ctx.history[0].liquidity_usd > 0:
            chg = ctx.history[-1].liquidity_usd / ctx.history[0].liquidity_usd - 1
            if chg < -0.3:
                ev.suspicion("LIQUIDITY_DRAIN", f"Liquidität seit Beobachtung {chg:+.0%} – möglicher Abzug",
                             severity="high", source="recorder")
                block = True
        if ctx.fdv_usd and liq / ctx.fdv_usd < 0.03:
            ev.fact("THIN_LIQUIDITY", f"Liquidität nur {liq / ctx.fdv_usd:.1%} der Bewertung", severity="medium")
        score = 100 - rt * 8 + min(15.0, max(0.0, math.log10(liq / 20000) * 15)) if liq > 0 else 0
        metrics = {"liquidity_usd": round(liq), "planned_size_usd": round(size, 2), "entry_impact_pct": round(entry, 3),
                   "exit_impact_pct": round(exit_, 3), "roundtrip_cost_pct": round(rt, 2),
                   "pool_fee_pct": s.fees.pool_fee(ctx.dex_id)}
        q = 1.0 if ctx.sources.get("dexscreener") and ctx.sources["dexscreener"].ok else 0.5
        return self.report(score, 0.85, q, Signal.BLOCK if block else None, ev, metrics,
                           f"Liquidität {liq:,.0f} $, Round-Trip {rt:.1f} %" + (" – BLOCK" if block else ""))
