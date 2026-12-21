"""Agent 2 – Trend Radar: Momentum, Volumenbeschleunigung, Käuferdruck, relative Stärke, Narrativ-Hitze."""
from __future__ import annotations

import math
import re
from collections import Counter

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, TokenContext

STOP = {"the", "of", "and", "token", "coin", "sol", "solana", "inu", "official", "on", "a", "to", "in", "is"}


def narrative_terms(name: str, symbol: str = "") -> set[str]:
    words = set(re.findall(r"[a-z]{2,}", f"{name} {symbol}".lower()))
    return {w for w in words if w not in STOP}


def narrative_heat(names: list[str], symbols: list[str] | None = None) -> dict[str, float]:
    """Wie oft ein Begriff unter aktuell trendenden Token vorkommt (z. B. 'ai', 'cat')."""
    c: Counter[str] = Counter()
    symbols = symbols or [""] * len(names)
    for n, s in zip(names, symbols):
        terms = narrative_terms(n, s)
        # Teilwörter wie "aicat" -> ai, cat
        for t in list(terms):
            for known in ("ai", "cat", "dog", "frog", "pepe", "trump", "agent", "meme", "baby", "elon"):
                if known != t and known in t:
                    terms.add(known)
        c.update(terms)
    return {k: float(v) for k, v in c.items() if v >= 2}


def _clip(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


class TrendRadar(Agent):
    name = "trend_radar"
    title = "Trend Radar"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        ev = Ev("dexscreener")
        if not ctx.txns and not ctx.price_change:
            ev.missing("MARKET_DATA", "Keine Preis-/Handelsdaten", severity="high")
            return self.report(50, 0.1, 0.0, ev=ev, summary="Trend unbekannt – keine Marktdaten")
        h1, h6, m5 = ctx.price_change.get("h1", 0.0), ctx.price_change.get("h6", 0.0), ctx.price_change.get("m5", 0.0)
        accel = ctx.vol("h1") / max(ctx.vol("h6") / 6, 1.0) if ctx.vol("h6") > 0 else 1.0
        def ratio(w):
            b, s = ctx.tx(w, "buys"), ctx.tx(w, "sells")
            return b / (b + s) if b + s > 0 else 0.5
        br_m5, br_h1, br_h6 = ratio("m5"), ratio("h1"), ratio("h6")
        sol_h1 = float(board.regime.metrics.get("sol_change_h1") or 0.0)
        rs = h1 - sol_h1
        terms = narrative_terms(ctx.name, ctx.symbol)
        heat = sum(board.narratives.get(t, 0.0) for t in terms)
        score = (50 + 0.25 * _clip(h1, -40, 80) + 10 * _clip(math.log2(max(accel, 1e-6)), -1.5, 1.5)
                 + 60 * (br_h1 - 0.5) + 0.1 * _clip(rs, -50, 50) + min(8.0, 2 * heat))
        if br_m5 > br_h1 > br_h6:
            ev.fact("BUY_PRESSURE_RISING", f"Käuferanteil steigt: {br_h6:.0%} (6 h) → {br_h1:.0%} (1 h) → {br_m5:.0%} (5 min)")
            score += 4
        elif br_m5 < br_h1 < br_h6:
            ev.fact("BUY_PRESSURE_FALLING", f"Käuferanteil sinkt: {br_h6:.0%} → {br_h1:.0%} → {br_m5:.0%}")
            score -= 4
        if accel >= 1.5:
            ev.fact("VOLUME_ACCELERATING", f"Volumen der letzten Stunde {accel:.1f}× über dem 6-h-Schnitt")
        if h1 > 150:
            ev.suspicion("PARABOLIC", f"+{h1:.0f} % in 1 h – parabolisch, hohes Rücksetzer-Risiko", severity="medium")
        if heat:
            ev.fact("NARRATIVE", f"Narrativ im Trend: {', '.join(sorted(t for t in terms if t in board.narratives))}")
        n_tx = ctx.tx("h1", "buys") + ctx.tx("h1", "sells")
        conf = 0.8 if n_tx >= 100 else 0.55 if n_tx >= 30 else 0.3
        metrics = {"h1": h1, "h6": h6, "m5": m5, "volume_accel": round(accel, 2), "buy_ratio_h1": round(br_h1, 3),
                   "relative_strength_vs_sol": round(rs, 2), "narrative_heat": heat}
        return self.report(score, conf, 1.0 if (ctx.sources.get("dexscreener") and ctx.sources["dexscreener"].ok) else 0.5, ev=ev, metrics=metrics,
                           summary=f"Trend-Score {score:.0f}: 1 h {h1:+.1f} %, Volumen {accel:.1f}×, Käufer {br_h1:.0%}")
