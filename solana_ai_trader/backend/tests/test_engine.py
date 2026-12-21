import asyncio
from datetime import datetime, timedelta, timezone

import pytest

from app.agents.exit_optimizer import ExitOptimizer
from app.core.events import EventBus
from app.core.models import Action, Decision, RiskStatus, utcnow
from app.core.settings import load_settings
from app.engine.broker import BrokerError
from app.engine.fees import FeeModel
from app.engine.locks import LocalLocks
from app.engine.paper_broker import PaperBroker, PaperWallet
from app.engine.positions import PositionManager
from app.engine.risk_engine import RiskEngine
from app.storage.db import Database
from app.storage.repo import Repo
from tests.factory import make_ctx

S = load_settings()
EUR = 1.15
BERLIN_NOON = datetime(2026, 12, 21, 11, 0, tzinfo=timezone.utc)


class CtxCollector:
    """Liefert für den Positions-Monitor einen vorgegebenen Kontext."""

    def __init__(self, ctx):
        self.ctx = ctx

    async def build(self, mint, pool=None, depth="full", found_via=None):
        return self.ctx


async def setup(tmp_path, ctx=None, cash=115.0):
    db = Database(f"sqlite+aiosqlite:///{tmp_path / 'e.db'}")
    await db.init()
    repo = Repo(db)
    bus = EventBus()
    risk = RiskEngine(S, repo, eur_usd=lambda: EUR)
    await risk.load(start_equity_usd=cash)
    broker = PaperBroker(FeeModel(S), PaperWallet(cash))
    coll = CtxCollector(ctx or make_ctx())
    pm = PositionManager(S, broker, risk, ExitOptimizer(), coll, repo, bus, FeeModel(S), LocalLocks())
    return db, repo, bus, risk, broker, coll, pm


def buy_decision(ctx, size=20.0):
    return Decision(mint=ctx.mint, symbol=ctx.symbol, action=Action.BUY, score=80, confidence=0.7, size_usd=size,
                    reasons=["test"])


def test_roundtrip_cost_range():
    rt = FeeModel(S).roundtrip_pct(20 * EUR, 20000, 57.0, "pumpswap")
    assert 1.0 < rt < 8.0


async def test_paper_buy_rejects_zero_price():
    b = PaperBroker(FeeModel(S), PaperWallet(100))
    with pytest.raises(BrokerError):
        await b.buy("M", 20, make_ctx(price_usd=0.0), "c1")


async def test_paper_buy_and_full_sell_accounting():
    w = PaperWallet(100)
    b = PaperBroker(FeeModel(S), w)
    ctx = make_ctx(price_usd=1.0, liquidity_usd=60000)
    f = await b.buy("M", 20, ctx, "c1")
    assert w.cash_usd < 80 and f.qty < 20 and f.price > 1.0  # Kosten -> effektiver Preis höher
    from app.core.models import Position
    p = Position(id="p", mint="M", entry_price=f.price, qty=f.qty, remaining_qty=f.qty, size_usd=20,
                 cost_usd=f.usd_net, stop_price=0.8, rent_usd=f.rent_usd)
    s = await b.sell(p, 1.0, ctx, "test", "c2")
    assert s.qty == pytest.approx(f.qty)
    # ohne Kursbewegung: Verlust = Round-Trip-Kosten, Miete zurück
    assert 97 < w.cash_usd < 100


async def test_concurrent_open_same_mint_creates_one_position(tmp_path):
    db, repo, bus, risk, broker, coll, pm = await setup(tmp_path)
    ctx = make_ctx()
    res = await asyncio.gather(pm.open(buy_decision(ctx), ctx), pm.open(buy_decision(ctx), ctx))
    assert sum(1 for r in res if r is not None) == 1
    assert len(await repo.open_positions()) == 1
    await db.close()


async def test_stop_loss_closes_and_counts_loss(tmp_path):
    ctx = make_ctx(price_usd=1.0)
    db, repo, bus, risk, broker, coll, pm = await setup(tmp_path, ctx)
    pos = await pm.open(buy_decision(ctx), ctx)
    coll.ctx = make_ctx(price_usd=pos.stop_price * 0.98)
    await pm.tick()
    closed = await repo.closed_positions()
    assert len(closed) == 1 and "Stop" in closed[0].close_reason
    assert closed[0].pnl_usd < 0
    assert risk.state["loss_streak"] == 1
    await db.close()


async def test_take_profit_partial_then_trailing(tmp_path):
    ctx = make_ctx(price_usd=1.0)
    db, repo, bus, risk, broker, coll, pm = await setup(tmp_path, ctx)
    pos = await pm.open(buy_decision(ctx), ctx)
    coll.ctx = make_ctx(price_usd=pos.tp_levels[0][0] * 1.01)
    await pm.tick()
    p = (await repo.open_positions())[0]
    assert p.tp_hit and p.remaining_qty == pytest.approx(pos.qty * 0.5)
    coll.ctx = make_ctx(price_usd=p.high_water * 0.80)
    await pm.tick()
    assert (await repo.closed_positions())[0].close_reason.startswith("Trailing")
    await db.close()


async def test_liquidity_crash_is_emergency_exit_with_alert(tmp_path):
    ctx = make_ctx(price_usd=1.0, liquidity_usd=60000)
    db, repo, bus, risk, broker, coll, pm = await setup(tmp_path, ctx)
    q = bus.subscribe_queue()
    await pm.open(buy_decision(ctx), ctx)
    coll.ctx = make_ctx(price_usd=0.5, liquidity_usd=20000)
    await pm.tick()
    closed = await repo.closed_positions()
    assert closed and "Notausstieg" in closed[0].close_reason
    types = []
    while not q.empty():
        types.append((await q.get()).type)
    assert "alert" in types and "position.closed" in types
    await db.close()


async def test_pool_drained_to_zero_is_emergency_exit_and_counted_as_loss(tmp_path):
    """Rug bis auf 0 $ Liquidität: Notausstieg, Verlust wird gebucht – Risk-Engine sieht ihn."""
    ctx = make_ctx(price_usd=1.0, liquidity_usd=60000)
    db, repo, bus, risk, broker, coll, pm = await setup(tmp_path, ctx)
    await pm.open(buy_decision(ctx), ctx)
    coll.ctx = make_ctx(price_usd=0.0, liquidity_usd=0.0, liquidity_reported=True)
    await pm.tick()
    closed = await repo.closed_positions()
    assert closed and "Notausstieg" in closed[0].close_reason
    assert closed[0].pnl_usd < -19                       # praktisch alles verloren
    sell = next(f for f in await repo.fills() if f["side"] == "sell")
    assert sell["price"] >= 0
    equity, cash, value = await pm.equity()
    assert equity < 115.0 - 19
    await db.close()


async def test_missing_liquidity_field_does_not_trigger_rug_exit(tmp_path):
    ctx = make_ctx(price_usd=1.0, liquidity_usd=60000)
    db, repo, bus, risk, broker, coll, pm = await setup(tmp_path, ctx)
    await pm.open(buy_decision(ctx), ctx)
    coll.ctx = make_ctx(price_usd=1.0, liquidity_usd=0.0, liquidity_reported=False)
    await pm.tick()
    assert await repo.closed_positions() == [] and len(pm.positions) == 1
    await db.close()


async def test_daily_loss_pauses_until_next_day(tmp_path):
    db, repo, *_ = await setup(tmp_path)
    risk = RiskEngine(S, repo, eur_usd=lambda: EUR)
    await risk.load(start_equity_usd=115.0, now=BERLIN_NOON)
    await risk.on_equity(115.0 - 11 * EUR, now=BERLIN_NOON)
    assert risk.status(BERLIN_NOON) == RiskStatus.PAUSED
    nxt = BERLIN_NOON + timedelta(days=1)
    await risk.on_equity(115.0 - 11 * EUR, now=nxt)
    assert risk.status(nxt) == RiskStatus.NORMAL
    await db.close()


async def test_total_loss_kills_and_survives_restart(tmp_path):
    db, repo, *_ = await setup(tmp_path)
    risk = RiskEngine(S, repo, eur_usd=lambda: EUR)
    await risk.load(start_equity_usd=115.0, now=BERLIN_NOON)
    await risk.on_equity(115.0 - 31 * EUR, now=BERLIN_NOON)
    assert risk.status(BERLIN_NOON) == RiskStatus.KILLED
    again = RiskEngine(S, repo, eur_usd=lambda: EUR)
    await again.load(start_equity_usd=999.0, now=BERLIN_NOON + timedelta(days=3))
    assert again.status(BERLIN_NOON + timedelta(days=3)) == RiskStatus.KILLED
    ok, reason, _ = again.approve(10, 0, now=BERLIN_NOON + timedelta(days=3))
    assert not ok and "Not-Aus" in reason
    await db.close()


async def test_loss_streak_pauses_two_hours(tmp_path):
    db, repo, *_ = await setup(tmp_path)
    risk = RiskEngine(S, repo, eur_usd=lambda: EUR)
    await risk.load(start_equity_usd=115.0, now=BERLIN_NOON)
    for _ in range(3):
        await risk.on_trade_closed(-1.0, now=BERLIN_NOON)
    assert risk.status(BERLIN_NOON) == RiskStatus.PAUSED
    assert risk.status(BERLIN_NOON + timedelta(hours=2, minutes=1)) == RiskStatus.NORMAL
    await db.close()


async def test_manual_kill_and_resume(tmp_path):
    db, repo, *_ = await setup(tmp_path)
    risk = RiskEngine(S, repo, eur_usd=lambda: EUR)
    await risk.load(start_equity_usd=115.0)
    await risk.kill("Knopf im Dashboard")
    assert risk.status() == RiskStatus.KILLED
    await risk.resume()
    assert risk.status() == RiskStatus.NORMAL
    await db.close()


async def test_positions_reload_after_restart(tmp_path):
    ctx = make_ctx(price_usd=1.0)
    db, repo, bus, risk, broker, coll, pm = await setup(tmp_path, ctx)
    await pm.open(buy_decision(ctx), ctx)
    pm2 = PositionManager(S, broker, risk, ExitOptimizer(), coll, repo, bus, FeeModel(S), LocalLocks())
    await pm2.load()
    assert len(pm2.positions) == 1
    await db.close()
