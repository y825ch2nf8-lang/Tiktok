"""Agent 11 – Exit Optimizer: Stop-Loss, gestaffelter Take-Profit, Trailing, Momentum-/Zeit-/Liquiditäts-Exit."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel

from app.agents import indicators as ind
from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, Position, TokenContext, utcnow
from app.core.settings import Settings
from app.engine.fees import FeeModel


class ExitPlan(BaseModel):
    stop_price: float
    tp_levels: list[list]
    trail_pct: float
    time_stop_min: float
    stop_pct: float
    tp1_pct: float


class ExitSignal(BaseModel):
    action: str = "hold"         # hold | sell_partial | sell_all
    fraction: float = 0.0
    reason: str = ""
    emergency: bool = False


class ExitOptimizer(Agent):
    name = "exit_optimizer"
    title = "Exit Optimizer"

    def plan(self, ctx: TokenContext, entry_price: float, settings: Settings, roundtrip_pct: float,
             trailing_pct: float | None = None) -> ExitPlan:
        e = settings.exits
        atr = ind.atr(ctx.candles.get("5m") or [])
        atr_pct = (atr / entry_price * 100) if atr and entry_price > 0 else e.stop_loss_pct
        stop_pct = max(e.min_stop_loss_pct, min(e.stop_loss_pct, e.atr_mult * atr_pct))
        tp1 = max(e.take_profit_pct, roundtrip_pct + 5)
        return ExitPlan(stop_price=entry_price * (1 - stop_pct / 100),
                        tp_levels=[[entry_price * (1 + tp1 / 100), e.take_profit_fraction, False]],
                        trail_pct=trailing_pct or e.trailing_pct, time_stop_min=e.time_stop_h * 60,
                        stop_pct=stop_pct, tp1_pct=tp1)

    def evaluate(self, pos: Position, ctx: TokenContext, settings: Settings, now: datetime | None = None) -> ExitSignal:
        e = settings.exits
        now = now or utcnow()
        price, liq = ctx.price_usd, ctx.liquidity_usd
        if pos.entry_liquidity > 0 and (liq > 0 or ctx.liquidity_reported):   # gemeldete 0 = Pool leergeräumt
            drop = (1 - liq / pos.entry_liquidity) * 100
            if drop >= e.rug_liquidity_drop_pct:
                return ExitSignal(action="sell_all", fraction=1.0, emergency=True,
                                  reason=f"Notausstieg: Liquidität −{drop:.0f} % (Rug-Verdacht)")
        else:
            drop = 0.0
        if price <= 0:
            return ExitSignal(reason="Kein aktueller Preis – Position wird gehalten, Stop bleibt aktiv")
        if price <= pos.stop_price:
            return ExitSignal(action="sell_all", fraction=1.0, reason=f"Stop-Loss bei {price:.8g} erreicht")
        high = max(pos.high_water, price)
        if pos.tp_hit and price <= high * (1 - pos.trail_pct / 100):
            return ExitSignal(action="sell_all", fraction=1.0,
                              reason=f"Trailing Stop: {pos.trail_pct:.0f} % unter dem Hoch {high:.8g}")
        for lvl in pos.tp_levels:
            if not lvl[2] and price >= lvl[0]:
                return ExitSignal(action="sell_partial", fraction=float(lvl[1]),
                                  reason=f"Take-Profit +{(lvl[0] / pos.entry_price - 1) * 100:.0f} % erreicht")
        if drop >= e.liquidity_drop_exit_pct:
            return ExitSignal(action="sell_all", fraction=1.0, reason=f"Liquidität −{drop:.0f} % seit Einstieg")
        gain = (price / pos.entry_price - 1) * 100 if pos.entry_price > 0 else 0.0
        closes = [c.c for c in ctx.candles.get("5m") or []]
        m = ind.macd(closes) if closes else None
        sells_dom = ctx.tx("m5", "sells") > ctx.tx("m5", "buys") * 1.3
        if (pos.tp_hit or gain > 10) and m and m[2] < 0 and ctx.price_change.get("m5", 0.0) < -5 and sells_dom:
            return ExitSignal(action="sell_all", fraction=1.0, reason="Momentum dreht: MACD negativ, Verkaufsdruck")
        held_min = (now - pos.opened_at).total_seconds() / 60
        if held_min >= e.time_stop_h * 60 and gain < e.time_stop_min_gain_pct:
            return ExitSignal(action="sell_all", fraction=1.0,
                              reason=f"Zeit-Stop: {held_min / 60:.1f} h ohne +{e.time_stop_min_gain_pct:.0f} %")
        return ExitSignal(reason=f"Halten ({gain:+.1f} %)")

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        ev = Ev("model")
        if ctx.price_usd <= 0:
            ev.missing("PRICE", "Kein Preis – kein Exit-Plan", severity="high")
            return self.report(50, 0.2, 0.0, ev=ev, summary="Kein Exit-Plan")
        size = board.portfolio.max_trade_usd
        rt = FeeModel(board.settings).roundtrip_pct(size, ctx.liquidity_usd, ctx.sol_price_usd, ctx.dex_id)
        plan = self.plan(ctx, ctx.price_usd, board.settings, rt, board.regime.profile.trailing_pct)
        ev.fact("EXIT_PLAN", f"Stop −{plan.stop_pct:.1f} %, Take-Profit +{plan.tp1_pct:.0f} % "
                             f"({plan.tp_levels[0][1]:.0%}), Rest mit Trailing {plan.trail_pct:.0f} %")
        rr = plan.tp1_pct / plan.stop_pct if plan.stop_pct else 0
        return self.report(50 + min(30, rr * 10), 0.7, 1.0, ev=ev,
                           metrics={"stop_pct": round(plan.stop_pct, 2), "tp1_pct": round(plan.tp1_pct, 2),
                                    "trail_pct": plan.trail_pct, "reward_risk": round(rr, 2),
                                    "roundtrip_cost_pct": round(rt, 2)},
                           summary=f"Exit-Plan: Stop −{plan.stop_pct:.1f} %, TP +{plan.tp1_pct:.0f} %, CRV {rr:.1f}")
