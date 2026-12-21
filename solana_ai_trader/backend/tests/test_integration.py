"""Integrationstests gegen echtes Postgres + Redis und (optional) die echten Markt-APIs.

Laufen nur mit `pytest -m integration`. Verbindungen kommen aus der Umgebung:
    TEST_DATABASE_URL=postgresql+asyncpg://trader:trader@127.0.0.1:5432/trader_test
    TEST_REDIS_URL=redis://127.0.0.1:6379/0
    TEST_INTERNET=1            # echter Scan gegen DexScreener/GeckoTerminal/RugCheck
Fehlt eine Variable, wird der jeweilige Test übersprungen (mit Grund).
"""
import asyncio
import os

import pytest

from app.core.models import RiskStatus
from app.core.settings import load_settings
from app.engine.orchestrator import Orchestrator
from tests.factory import make_ctx
from tests.fakes import FakeSources
from tests.test_orchestrator import CtxCollector

pytestmark = pytest.mark.integration

PG = os.environ.get("TEST_DATABASE_URL")
REDIS = os.environ.get("TEST_REDIS_URL")
need_pg = pytest.mark.skipif(not PG, reason="TEST_DATABASE_URL nicht gesetzt")
need_redis = pytest.mark.skipif(not REDIS, reason="TEST_REDIS_URL nicht gesetzt")
need_net = pytest.mark.skipif(os.environ.get("TEST_INTERNET") != "1", reason="TEST_INTERNET=1 nicht gesetzt")


@pytest.fixture
async def clean_pg():
    """Leere Tabellen vor jedem Test (gleiche Datenbank, frisches Schema)."""
    from app.storage.db import Database
    from app.storage.tables import Base
    db = Database(PG)
    async with db.engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await db.close()
    return PG


@pytest.fixture
async def clean_redis():
    import redis.asyncio as aioredis
    r = aioredis.from_url(REDIS)
    for key in await r.keys("solana_ai_trader:*"):
        await r.delete(key)
    await r.aclose()
    return REDIS


@need_pg
@need_redis
async def test_restart_on_postgres_and_redis_restores_position_cash_and_killswitch(clean_pg, clean_redis):
    s = load_settings(database_url=clean_pg, redis_url=clean_redis, telegram_bot_token="")
    o = Orchestrator(s, sources=FakeSources())
    await o.setup()
    o.collector = CtxCollector(make_ctx())
    _, decision, _ = await o.analyze_token(make_ctx().mint)
    assert decision.action.value == "BUY", decision.reasons
    cash_after = await o.broker.cash_usd()
    await o.kill("Integrationstest")
    await o.shutdown()

    o2 = Orchestrator(s, sources=FakeSources())
    await o2.setup()
    try:
        assert len(o2.positions.positions) == 1
        assert o2.risk.status() == RiskStatus.KILLED
        assert await o2.broker.cash_usd() == pytest.approx(cash_after, abs=1e-6)
        st = await o2.state()
        assert st["portfolio"]["open_positions"] == 1 and st["risk"]["status"] == "KILLED"
        assert len(await o2.repo.fills()) == 1
    finally:
        await o2.shutdown()


@need_pg
async def test_postgres_rejects_duplicate_fill(clean_pg):
    from app.core.models import utcnow
    from app.storage.db import Database
    from app.storage.repo import Repo
    db = Database(clean_pg)
    await db.init()
    repo = Repo(db)
    fill = {"client_order_id": "dup-1", "position_id": "p1", "mint": "M", "side": "buy", "ts": utcnow(),
            "qty": 1.0, "price": 1.0, "usd_gross": 1.0, "fees_usd": 0.01, "reason": "t", "mode": "paper"}
    assert await repo.add_fill(fill) is True
    assert await repo.add_fill(fill) is False
    assert len(await repo.fills()) == 1
    await db.close()


@need_redis
async def test_redis_bus_delivers_events_between_two_processes(clean_redis):
    from app.core.events import RedisEventBus
    a, b = RedisEventBus(clean_redis), RedisEventBus(clean_redis)
    await a.start()
    await b.start()
    try:
        q = b.subscribe_queue()
        await asyncio.sleep(0.2)  # Abo steht
        await a.publish("risk.changed", {"status": "KILLED"})
        ev = await asyncio.wait_for(q.get(), timeout=3)
        assert ev.type == "risk.changed" and ev.data["status"] == "KILLED"
    finally:
        await a.stop()
        await b.stop()


@need_redis
async def test_redis_lock_blocks_a_second_entry_from_another_process(clean_redis):
    from app.engine.locks import RedisLocks
    one, two = RedisLocks(clean_redis), RedisLocks(clean_redis)
    try:
        assert await one.acquire("buy:MINT") is True
        assert await two.acquire("buy:MINT") is False
        await one.release("buy:MINT")
        assert await two.acquire("buy:MINT") is True
    finally:
        await two.release("buy:MINT")
        await one.close()
        await two.close()


@need_net
async def test_real_scan_finds_candidates_or_reports_why(tmp_path):
    """Echte APIs: der Scan liefert Kandidaten, oder die Quellen-Statistik zeigt, woran es lag."""
    s = load_settings(database_url=f"sqlite+aiosqlite:///{tmp_path / 'net.db'}", redis_url="", telegram_bot_token="")
    o = Orchestrator(s)
    await o.setup()
    try:
        await o.market_once()
        assert o.market.state.sol_price and o.market.state.sol_price > 0
        found = await o.scan_once()
        stats = o.sources.http.stats
        ok_hosts = {h for h, v in stats.items() if v.get("ok", 0) > 0}
        assert {"api.dexscreener.com", "api.geckoterminal.com"} & ok_hosts, stats
        if found == 0:
            assert o.nursery.dropped or stats, "leere Liste ohne Begründung"
    finally:
        await o.shutdown()
