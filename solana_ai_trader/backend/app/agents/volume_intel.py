"""Agent 7 – Volume Intelligence: Volumenbeschleunigung, Kauf-/Verkaufsdruck, Wash-Trading."""
from __future__ import annotations

import math
from collections import defaultdict

from app.agents.base import Agent, Blackboard, Ev
from app.agents.indicators import cv
from app.core.models import AgentReport, TokenContext, Trade


def wash_share(trades: list[Trade]) -> float:
    """Anteil des Volumens von Wallets, die im Zeitfenster sowohl kaufen als auch verkaufen."""
    total = sum(t.usd for t in trades)
    if total <= 0:
        return 0.0
    sides = defaultdict(set)
    for t in trades:
        sides[t.wallet].add(t.kind)
    both = {w for w, s in sides.items() if len(s) == 2}
    return sum(t.usd for t in trades if t.wallet in both) / total


class VolumeIntelligence(Agent):
    name = "volume_intel"
    title = "Volume Intelligence"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        ev = Ev("geckoterminal")
        if not ctx.volume and not ctx.trades:
            ev.missing("VOLUME", "Keine Volumendaten", severity="high")
            return self.report(50, 0.1, 0.0, ev=ev, summary="Volumen unbekannt")
        v_m5, v_h1, v_h6, v_h24 = ctx.vol("m5"), ctx.vol("h1"), ctx.vol("h6"), ctx.vol("h24")
        accel_m5 = v_m5 * 12 / v_h1 if v_h1 > 0 else 1.0
        accel_h1 = v_h1 * 6 / v_h6 if v_h6 > 0 else 1.0
        buy_usd = sum(t.usd for t in ctx.trades if t.kind == "buy")
        sell_usd = sum(t.usd for t in ctx.trades if t.kind == "sell")
        vol_ratio = buy_usd / (buy_usd + sell_usd) if buy_usd + sell_usd > 0 else 0.5
        ws = wash_share(ctx.trades) if len(ctx.trades) >= 20 else 0.0
        sizes = [t.usd for t in ctx.trades if t.usd >= 50]
        size_cv = cv(sizes) if len(sizes) >= 20 else None
        score = 50 + 15 * max(-1.5, min(1.5, math.log2(max(accel_h1, 1e-6)))) + 40 * (vol_ratio - 0.5)
        if ws > 0.5:
            ev.suspicion("WASH_TRADING", f"{ws:.0%} des Volumens von Wallets, die gleichzeitig kaufen und verkaufen",
                         value=round(ws, 3), severity="high")
            score -= 25
        elif ws > 0.3:
            ev.suspicion("WASH_TRADING_LIGHT", f"{ws:.0%} Kreis-Volumen (kaufen+verkaufen)", severity="medium")
            score -= 10
        if size_cv is not None and size_cv < 0.15:
            ev.suspicion("UNIFORM_SIZES", "Auffällig gleich große Trades – deutet auf Bots hin", severity="medium")
            score -= 10
        liq = ctx.liquidity_usd
        if liq > 0 and v_h24 / liq > 30:
            ev.suspicion("VOLUME_LIQ_EXTREME", f"24-h-Volumen = {v_h24 / liq:.0f}× Liquidität – Fake-Volumen möglich",
                         severity="medium")
            score -= 8
        h1_move = abs(ctx.price_change.get("h1", 0.0))
        if liq > 0 and v_h1 / liq > 1 and h1_move < 2:
            ev.suspicion("VOLUME_NO_MOVE", "Viel Volumen ohne Preisbewegung", severity="medium")
            score -= 8
        if ctx.history and len(ctx.history) >= 2 and ctx.history[0].liquidity_usd > 0:
            chg = ctx.history[-1].liquidity_usd / ctx.history[0].liquidity_usd - 1
            if chg < -0.2:
                ev.fact("LIQUIDITY_FALLING", f"Liquidität seit Beobachtungsbeginn {chg:+.0%}", severity="medium",
                        source="recorder")
                score -= 10
        if accel_m5 >= 2:
            ev.fact("VOLUME_SPIKE", f"Volumen der letzten 5 min {accel_m5:.1f}× über dem Stundenschnitt")
        conf = 0.8 if len(ctx.trades) >= 100 else 0.6 if len(ctx.trades) >= 30 else 0.35
        q = 1.0 if ctx.trades and ctx.volume else 0.5
        metrics = {"accel_m5": round(accel_m5, 2), "accel_h1": round(accel_h1, 2), "buy_volume_ratio": round(vol_ratio, 3),
                   "wash_share": round(ws, 3), "trade_size_cv": round(size_cv, 3) if size_cv is not None else None}
        return self.report(score, conf, q, ev=ev, metrics=metrics,
                           summary=f"Volumen {accel_h1:.1f}× beschleunigt, Kaufvolumen {vol_ratio:.0%}, Kreis-Volumen {ws:.0%}")
