"""Agent 14 – Market Manipulation Detector: koordinierte Käufe, Dumps, Fake-Volumen, MEV-/Sandwich-Risiko."""
from __future__ import annotations

from app.agents.base import Agent, Blackboard, Ev
from app.agents.indicators import cv
from app.agents.volume_intel import wash_share
from app.core.models import AgentReport, Signal, TokenContext
from app.engine.fees import price_impact

PENALTY = {"critical": 60, "high": 30, "medium": 12, "low": 4}


class ManipulationDetector(Agent):
    name = "manipulation"
    title = "Market Manipulation Detector"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        ev = Ev("geckoterminal")
        trades = sorted(ctx.trades, key=lambda t: t.ts)
        buys = [t for t in trades if t.kind == "buy"]
        # koordinierte Käufe: ≥ 8 Käufe von ≥ 6 Wallets in 60 s mit ähnlicher Größe
        coordinated = False
        for i, a in enumerate(buys):
            win = [b for b in buys[i:] if (b.ts - a.ts).total_seconds() <= 60]
            if len(win) >= 8 and len({b.wallet for b in win}) >= 6:
                c = cv([b.usd for b in win])
                if c is not None and c < 0.2:
                    coordinated = True
                    break
        if coordinated:
            ev.suspicion("COORDINATED_BUYS", "Viele verschiedene Wallets kaufen fast gleiche Beträge innerhalb von "
                                             "60 s – koordiniertes Pumpen möglich", severity="high")
        liq = max(ctx.liquidity_usd, 1.0)
        dumps = [t for t in trades if t.kind == "sell" and t.usd >= 0.02 * liq]
        if dumps and sum(t.usd for t in dumps) >= 0.1 * liq:
            ev.suspicion("WHALE_DUMP", f"{len(dumps)} große Verkäufe ≥ 2 % der Liquidität", severity="high")
        ws = wash_share(trades) if len(trades) >= 20 else 0.0
        if ws > 0.5:
            ev.suspicion("FAKE_VOLUME", f"{ws:.0%} Kreis-Volumen", severity="high")
        rc = ctx.rugcheck or {}
        if int(rc.get("graphInsidersDetected") or 0) > 0:
            ev.suspicion("SNIPER_INSIDERS", "Insider-/Sniper-Wallets im Transfer-Graph erkannt", severity="medium",
                         source="rugcheck")
        if rc.get("insiderNetworks"):
            ev.suspicion("WALLET_CLUSTERS", f"{len(rc['insiderNetworks'])} verdächtige Wallet-Netzwerke",
                         severity="medium", source="rugcheck")
        # MEV/Sandwich: je dünner der Pool und je größer die erlaubte Slippage, desto lohnender ein Sandwich
        impact_bps = price_impact(board.portfolio.max_trade_usd, ctx.liquidity_usd) * 10000 if ctx.liquidity_usd else 0
        rec = int(min(board.settings.live.max_slippage_bps, max(50, impact_bps * 1.5 + 50)))
        mev = "hoch" if ctx.liquidity_usd < 30000 else "mittel" if ctx.liquidity_usd < 100000 else "niedrig"
        ev.fact("MEV_RISK", f"Sandwich-Risiko {mev}; empfohlene max. Slippage {rec / 100:.2f} %", value=rec,
                severity="medium" if mev == "hoch" else "info", source="model")
        if not trades:
            ev.missing("TRADES", "Keine Trades – Muster nicht prüfbar", severity="medium")
        score = 100 - sum(PENALTY.get(e.severity, 0) for e in ev.items if e.kind.value == "suspicion")
        block = score < 25
        return self.report(score, 0.7 if len(trades) >= 50 else 0.4, 1.0 if trades else 0.3,
                           Signal.BLOCK if block else None, ev,
                           {"recommended_slippage_bps": rec, "mev_risk": mev, "wash_share": round(ws, 3),
                            "coordinated_buys": coordinated, "dump_count": len(dumps)},
                           f"Manipulations-Score {score:.0f}" + (" – BLOCK" if block else ""))
