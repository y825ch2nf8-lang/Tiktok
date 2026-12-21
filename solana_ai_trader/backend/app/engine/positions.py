"""Positions-Manager: eröffnet Positionen nach Freigabe, überwacht sie und führt Ausstiege aus."""
from __future__ import annotations

import logging
import uuid

from app.agents.exit_optimizer import ExitOptimizer
from app.agents.trend_radar import narrative_terms
from app.core.models import Decision, Position, TokenContext, utcnow
from app.core.settings import Settings
from app.engine.broker import BrokerError, Fill
from app.engine.fees import FeeModel

log = logging.getLogger(__name__)


class PositionManager:
    def __init__(self, settings: Settings, broker, risk, exit_opt: ExitOptimizer, collector, repo, bus,
                 fees: FeeModel, locks):
        self.s, self.broker, self.risk, self.exit = settings, broker, risk, exit_opt
        self.collector, self.repo, self.bus, self.fees, self.locks = collector, repo, bus, fees, locks
        self.positions: dict[str, Position] = {}
        self.trailing_pct: float | None = None   # vom Markt-Regime gesetzt

    async def load(self) -> None:
        self.positions = {p.id: p for p in await self.repo.open_positions()}

    def holds(self, mint: str) -> bool:
        return any(p.mint == mint for p in self.positions.values())

    async def _record_fill(self, pos: Position, fill: Fill, reason: str) -> None:
        await self.repo.add_fill(dict(position_id=pos.id, mint=pos.mint, side=fill.side, qty=fill.qty,
                                      price=fill.price, usd_gross=fill.usd_gross, fees_usd=fill.fees_usd,
                                      reason=reason, mode=fill.mode, client_order_id=fill.client_order_id,
                                      tx_sig=fill.tx_sig, ts=fill.ts))

    async def open(self, decision: Decision, ctx: TokenContext) -> Position | None:
        if not await self.locks.acquire(f"open:{decision.mint}"):
            log.info("Doppelter Kaufversuch für %s verworfen (Sperre)", decision.symbol)
            return None
        try:
            if self.holds(decision.mint):
                return None
            ok, why, size = self.risk.approve(decision.size_usd, len(self.positions))
            if not ok:
                await self.bus.publish("order.rejected", {"mint": decision.mint, "symbol": decision.symbol,
                                                          "reason": why})
                return None
            coid = f"buy:{decision.mint[:12]}:{int(decision.created_at.timestamp())}"
            try:
                fill = await self.broker.buy(decision.mint, size, ctx, coid)
            except BrokerError as e:
                await self.bus.publish("order.failed", {"mint": decision.mint, "symbol": decision.symbol,
                                                        "reason": str(e)})
                return None
            rt = self.fees.roundtrip_pct(size, ctx.liquidity_usd, ctx.sol_price_usd, ctx.dex_id)
            plan = self.exit.plan(ctx, fill.price, self.s, rt, self.trailing_pct)
            pos = Position(id=uuid.uuid4().hex[:12], mint=decision.mint, symbol=decision.symbol, name=ctx.name,
                           pool=ctx.pool, dex_id=ctx.dex_id, mode=fill.mode, entry_price=fill.price, qty=fill.qty,
                           remaining_qty=fill.qty, size_usd=size, cost_usd=fill.usd_net, rent_usd=fill.rent_usd,
                           fees_usd=fill.fees_usd, stop_price=plan.stop_price, tp_levels=plan.tp_levels,
                           trail_pct=plan.trail_pct, high_water=fill.price, entry_liquidity=ctx.liquidity_usd,
                           last_price=ctx.price_usd, last_liquidity=ctx.liquidity_usd,
                           narrative=sorted(narrative_terms(ctx.name, ctx.symbol)), decision_score=decision.score)
            self.positions[pos.id] = pos
            await self.repo.upsert_position(pos)
            await self._record_fill(pos, fill, "Kauf: " + (decision.reasons[0] if decision.reasons else ""))
            await self.bus.publish("position.opened", {"id": pos.id, "mint": pos.mint, "symbol": pos.symbol,
                                                       "size_usd": round(size, 2), "entry_price": pos.entry_price,
                                                       "stop_price": pos.stop_price, "mode": pos.mode})
            return pos
        finally:
            await self.locks.release(f"open:{decision.mint}")

    async def close(self, pid: str, fraction: float, reason: str, ctx: TokenContext | None = None,
                    emergency: bool = False, mark_tp: bool = False) -> Position | None:
        pos = self.positions.get(pid)
        if pos is None:
            return None
        if not await self.locks.acquire(f"close:{pid}"):
            return None
        try:
            ctx = ctx or await self.collector.build(pos.mint, pos.pool, depth="light")
            coid = f"sell:{pid}:{uuid.uuid4().hex[:8]}"
            try:
                fill = await self.broker.sell(pos, fraction, ctx, reason, coid)
            except BrokerError as e:
                await self.bus.publish("order.failed", {"mint": pos.mint, "symbol": pos.symbol, "reason": str(e)})
                if emergency:
                    await self.bus.publish("alert", {"level": "critical", "message":
                                                     f"Notausstieg {pos.symbol} fehlgeschlagen: {e}"})
                return None
            pos.remaining_qty = max(0.0, pos.remaining_qty - fill.qty)
            pos.realized_usd += fill.usd_net
            pos.fees_usd += fill.fees_usd
            pos.last_price = ctx.price_usd or pos.last_price
            if mark_tp:
                for lvl in pos.tp_levels:
                    if not lvl[2] and pos.last_price >= lvl[0]:
                        lvl[2] = True
                        break
            await self._record_fill(pos, fill, reason)
            if pos.remaining_qty <= pos.qty * 1e-6 or fraction >= 0.999:
                pos.remaining_qty = 0.0
                pos.status, pos.closed_at, pos.close_reason = "closed", utcnow(), reason
                self.positions.pop(pid, None)
                await self.repo.upsert_position(pos)
                await self.risk.on_trade_closed(pos.pnl_usd)
                await self.bus.publish("position.closed", {"id": pid, "mint": pos.mint, "symbol": pos.symbol,
                                                           "pnl_usd": round(pos.pnl_usd, 2), "reason": reason})
            else:
                await self.repo.upsert_position(pos)
                await self.bus.publish("position.reduced", {"id": pid, "symbol": pos.symbol,
                                                            "sold_qty": fill.qty, "reason": reason})
            if emergency:
                await self.bus.publish("alert", {"level": "critical", "message": f"{pos.symbol}: {reason}",
                                                 "mint": pos.mint})
            return pos
        finally:
            await self.locks.release(f"close:{pid}")

    async def close_all(self, reason: str) -> int:
        n = 0
        for pid in list(self.positions):
            if await self.close(pid, 1.0, reason):
                n += 1
        return n

    async def tick(self) -> None:
        for pid, pos in list(self.positions.items()):
            try:
                ctx = await self.collector.build(pos.mint, pos.pool, depth="monitor")
            except Exception as e:
                log.warning("Monitor %s: %s", pos.symbol, e)
                continue
            if ctx.price_usd > 0:
                pos.last_price = ctx.price_usd
                pos.high_water = max(pos.high_water, ctx.price_usd)
            if ctx.liquidity_usd > 0 or ctx.liquidity_reported:
                pos.last_liquidity = ctx.liquidity_usd
            sig = self.exit.evaluate(pos, ctx, self.s)
            if sig.action == "sell_partial":
                await self.close(pid, sig.fraction, sig.reason, ctx, mark_tp=True)
            elif sig.action == "sell_all":
                await self.close(pid, 1.0, sig.reason, ctx, emergency=sig.emergency)
            else:
                await self.repo.upsert_position(pos)

    async def equity(self) -> tuple[float, float, float]:
        """(Equity, Cash, Positionswert) – Positionen zum Marktwert abzüglich geschätzter Ausstiegskosten."""
        cash = await self.broker.cash_usd()
        value = 0.0
        for p in self.positions.values():
            mv = p.remaining_qty * p.last_price
            c = self.fees.sell_cost(mv, p.last_liquidity, 0.0, p.dex_id)
            value += max(0.0, mv - c.pool_fee_usd - c.impact_usd - c.latency_usd) + p.rent_usd
        return cash + value, cash, value
