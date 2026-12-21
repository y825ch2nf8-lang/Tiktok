"""Agent 12 – Portfolio Manager: Positionsgröße aus Kapital, Reserve, Risiko-Budget, Konzentration, Korrelation."""
from __future__ import annotations

from app.agents import indicators as ind
from app.agents.base import Agent, Blackboard, Ev
from app.agents.trend_radar import narrative_terms
from app.core.models import AgentReport, TokenContext


def correlation(a: list[float], b: list[float]) -> float | None:
    ra, rb = ind.returns(a), ind.returns(b)
    n = min(len(ra), len(rb))
    if n < 10:
        return None
    ra, rb = ra[-n:], rb[-n:]
    ma, mb = sum(ra) / n, sum(rb) / n
    cov = sum((x - ma) * (y - mb) for x, y in zip(ra, rb))
    va = sum((x - ma) ** 2 for x in ra) ** 0.5
    vb = sum((y - mb) ** 2 for y in rb) ** 0.5
    return cov / (va * vb) if va > 0 and vb > 0 else None


class PortfolioManager(Agent):
    name = "portfolio_manager"
    title = "Portfolio Manager"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        s, pf = board.settings, board.portfolio
        ev = Ev("portfolio")
        available = max(0.0, pf.cash_usd - pf.reserve_usd)
        size = min(pf.max_trade_usd, available)
        ev.fact("CASH", f"Verfügbar {available:.2f} $ (Reserve {pf.reserve_usd:.2f} $ bleibt unangetastet)")
        exitr = board.reports.get("exit_optimizer")
        stop_pct = (exitr.metrics.get("stop_pct") if exitr else None) or s.exits.stop_loss_pct
        risk_budget = pf.equity_usd * s.risk.risk_per_trade_pct / 100
        max_by_risk = risk_budget / (stop_pct / 100) if stop_pct > 0 else size
        if max_by_risk < size:
            ev.fact("RISK_BUDGET", f"Risiko-Budget {risk_budget:.2f} $ bei Stop −{stop_pct:.1f} % begrenzt auf "
                                   f"{max_by_risk:.2f} $")
            size = max_by_risk
        mult = board.regime.profile.size_mult
        if mult != 1.0:
            ev.fact("REGIME_SIZE", f"Markt-Regime {board.regime.regime.value}: Größe ×{mult:g}")
            size *= mult
        terms = narrative_terms(ctx.name, ctx.symbol)
        overlap = [p for p in pf.open_positions if terms & set(p.narrative or narrative_terms(p.name, p.symbol))]
        if overlap:
            ev.fact("NARRATIVE_CONCENTRATION", f"Gleiches Narrativ wie {', '.join(p.symbol or p.mint[:6] for p in overlap)}"
                                               " – Größe halbiert", severity="medium")
            size *= 0.5
        closes = [c.c for c in ctx.candles.get("5m") or []]
        corrs = []
        for p in pf.open_positions:
            hist = pf.price_history.get(p.mint)
            if hist and closes:
                c = correlation(closes, hist)
                if c is not None:
                    corrs.append((p, c))
        high_corr = [(p, c) for p, c in corrs if c > 0.7]
        if high_corr:
            ev.fact("CORRELATION", f"Stark korreliert mit {high_corr[0][0].symbol or high_corr[0][0].mint[:6]} "
                                   f"(ρ={high_corr[0][1]:.2f}) – Größe halbiert", severity="medium")
            size *= 0.5
        min_trade = s.risk.min_trade_eur * pf.eur_usd
        if size < min_trade:
            ev.fact("TOO_SMALL", f"Möglich wären nur {size:.2f} $ – unter dem Minimum {min_trade:.2f} $", severity="high")
            size = 0.0
        exposure = sum(p.size_usd for p in pf.open_positions)
        score = 70 if size > 0 else 20
        return self.report(score, 0.9, 1.0, ev=ev,
                           metrics={"max_size_usd": round(size, 2), "available_usd": round(available, 2),
                                    "exposure_usd": round(exposure, 2), "open_positions": len(pf.open_positions),
                                    "stop_pct": stop_pct},
                           summary=f"Positionsgröße {size:.2f} $ (offen: {len(pf.open_positions)}, investiert {exposure:.2f} $)")
