"""Agent 4 – Whale Tracker: große Trades relativ zur Liquidität, Akkumulation, koordinierte Verkäufe."""
from __future__ import annotations

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, TokenContext


class WhaleTracker(Agent):
    name = "whale_tracker"
    title = "Whale Tracker"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        ev = Ev("geckoterminal")
        if not ctx.trades:
            ev.missing("TRADES", "Keine Einzeltrades verfügbar", severity="medium")
            return self.report(50, 0.15, 0.0, ev=ev, summary="Wal-Aktivität unbekannt")
        thr = max(1000.0, 0.005 * ctx.liquidity_usd)
        big = [t for t in ctx.trades if t.usd >= thr]
        bb = sum(t.usd for t in big if t.kind == "buy")
        bs = sum(t.usd for t in big if t.kind == "sell")
        net = (bb - bs) / (bb + bs) if bb + bs > 0 else 0.0
        score = 50 + 35 * net
        whales = {t.wallet for t in big}
        sells = sorted((t for t in big if t.kind == "sell"), key=lambda t: t.ts)
        coordinated = any(sum(1 for s in sells if 0 <= (s.ts - a.ts).total_seconds() <= 300) >= 3 for a in sells)
        if coordinated:
            ev.suspicion("COORDINATED_SELLS", "Mindestens 3 große Verkäufe innerhalb von 5 Minuten", severity="high")
            score -= 20
        if bb > 0 and net > 0.3:
            ev.fact("WHALE_ACCUMULATION", f"Große Trades netto auf der Kaufseite ({bb:,.0f} $ vs. {bs:,.0f} $)")
        elif bs > 0 and net < -0.3:
            ev.fact("WHALE_DISTRIBUTION", f"Große Trades netto auf der Verkaufsseite ({bs:,.0f} $ vs. {bb:,.0f} $)",
                    severity="medium")
        rc = ctx.rugcheck or {}
        insiders = [h for h in rc.get("topHolders") or [] if h.get("insider")]
        if insiders:
            ev.suspicion("INSIDER_WHALES", f"{len(insiders)} Top-Holder sind als Insider markiert", severity="medium",
                         source="rugcheck")
            score -= 5
        if len(ctx.history) >= 2 and ctx.history[0].top10_pct and ctx.history[-1].top10_pct:
            d = ctx.history[-1].top10_pct - ctx.history[0].top10_pct
            if abs(d) >= 2:
                ev.fact("TOP10_CHANGE", f"Top-10-Anteil {d:+.1f} Prozentpunkte seit Beobachtungsbeginn",
                        source="recorder")
        conf = 0.7 if len(big) >= 5 else 0.45 if big else 0.3
        metrics = {"threshold_usd": round(thr), "big_trades": len(big), "whale_wallets": len(whales),
                   "big_buy_usd": round(bb), "big_sell_usd": round(bs), "net_flow": round(net, 3)}
        return self.report(score, conf, 1.0, ev=ev, metrics=metrics,
                           summary=f"{len(big)} große Trades (≥ {thr:,.0f} $), Netto-Fluss {net:+.0%}")
