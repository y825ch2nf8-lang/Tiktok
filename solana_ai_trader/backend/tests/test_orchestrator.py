from datetime import timedelta

from app.core.models import Candidate, RiskStatus, utcnow
from app.core.settings import load_settings
from app.engine.nursery import Nursery
from app.engine.orchestrator import Orchestrator
from tests.factory import make_ctx
from tests.fakes import FakeDex, FakeGT, FakeRug, FakeSources
from tests.conftest import load_fixture

SOL = "So11111111111111111111111111111111111111112"


def settings(tmp_path):
    return load_settings(database_url=f"sqlite+aiosqlite:///{tmp_path / 'o.db'}")


def young_pool(mint="Young111", minutes=10):
    return {"pool": "PoolY", "base_mint": mint, "symbol": "YNG", "dex_id": "pumpswap", "liquidity_usd": 40000,
            "created_at": utcnow() - timedelta(minutes=minutes), "quote_mint": SOL}


def pair_for(mint, minutes=60):
    p = load_fixture("ds_pair.json")["pairs"][0]
    p = {**p, "baseToken": {**p["baseToken"], "address": mint, "symbol": "YNG"}, "pairAddress": "PoolY",
         "pairCreatedAt": int((utcnow() - timedelta(minutes=minutes)).timestamp() * 1000)}
    return p


class CtxCollector:
    def __init__(self, ctx):
        self.ctx = ctx

    async def build(self, mint, pool=None, depth="full", found_via=None):
        return self.ctx


def test_nursery_waits_for_min_age_and_rechecks():
    s = load_settings()
    n = Nursery(s)
    now = utcnow()
    c = Candidate(mint="A", created_at=now - timedelta(minutes=10), found_via={"new_pool"})
    assert n.add(c, now) is True and n.add(c, now) is False
    assert n.due(now) == []
    later = now + timedelta(minutes=40)
    assert [x.mint for x in n.due(later)] == ["A"]
    n.mark_checked("A", later)
    assert n.due(later + timedelta(minutes=1)) == []
    assert [x.mint for x in n.due(later + timedelta(minutes=6))] == ["A"]
    n.drop("A", "test")
    assert n.due(later + timedelta(minutes=20)) == []


def test_nursery_expires_old_tokens():
    s = load_settings()
    n = Nursery(s)
    now = utcnow()
    n.add(Candidate(mint="Old", created_at=now - timedelta(hours=80)), now)
    assert n.due(now) == []
    assert "Old" not in n.entries


async def test_scan_puts_young_candidate_in_nursery_without_analysis(tmp_path):
    src = FakeSources(dex=FakeDex(pairs=[pair_for("Young111")]), gt=FakeGT(new_pools=[young_pool()]))
    o = Orchestrator(settings(tmp_path), sources=src)
    await o.setup()
    found = await o.scan_once()
    assert found == 1 and "Young111" in o.nursery.entries
    assert await o.analyze_due() == 0
    assert await o.repo.recent_analyses() == []
    await o.shutdown()


async def test_due_candidate_is_analyzed_and_event_published(tmp_path):
    src = FakeSources(dex=FakeDex(pairs=[pair_for("Young111")]), gt=FakeGT(new_pools=[young_pool()]),
                      rugcheck=FakeRug())
    o = Orchestrator(settings(tmp_path), sources=src)
    await o.setup()
    q = o.bus.subscribe_queue()
    await o.scan_once()
    n = await o.analyze_due(now=utcnow() + timedelta(minutes=40))
    assert n == 1
    rows = await o.repo.recent_analyses()
    assert len(rows) == 1 and rows[0]["mint"] == "Young111" and rows[0]["reasons"]
    types = set()
    while not q.empty():
        types.add((await q.get()).type)
    assert "decision.made" in types
    await o.shutdown()


async def test_buy_decision_opens_position_and_restart_restores_state(tmp_path):
    s = settings(tmp_path)
    o = Orchestrator(s, sources=FakeSources())
    await o.setup()
    o.collector = CtxCollector(make_ctx())
    _, decision, _ = await o.analyze_token(make_ctx().mint)
    assert decision.action.value == "BUY", decision.reasons
    assert len(o.positions.positions) == 1
    cash_after = await o.broker.cash_usd()
    await o.kill("Test")
    await o.shutdown()

    o2 = Orchestrator(s, sources=FakeSources())
    await o2.setup()
    assert len(o2.positions.positions) == 1
    assert o2.risk.status() == RiskStatus.KILLED
    assert abs(await o2.broker.cash_usd() - cash_after) < 1e-6
    st = await o2.state()
    assert st["risk"]["status"] == "KILLED" and st["portfolio"]["open_positions"] == 1
    assert len(st["agents"]) == 16
    await o2.shutdown()


async def test_watch_with_limit_creates_pending_order(tmp_path):
    o = Orchestrator(settings(tmp_path), sources=FakeSources())
    await o.setup()
    from app.core.models import Action, Decision
    d = Decision(mint="L1", symbol="LIM", action=Action.WATCH, score=70, size_usd=20, limit_price=0.001,
                 reasons=["warten"])
    await o._handle_decision(d, make_ctx(mint="L1", price_usd=0.0012))
    orders = await o.repo.orders("pending")
    assert len(orders) == 1 and orders[0]["limit_price"] == 0.001
    await o.shutdown()


async def test_shutdown_closes_lock_connection(tmp_path):
    # Redis-Sperren halten eine eigene Verbindung – ohne close() bleiben Sockets nach dem Stopp offen.
    class TrackingLocks:
        closed = False

        async def acquire(self, key, ttl=120):
            return True

        async def release(self, key):
            return None

        async def close(self):
            TrackingLocks.closed = True

    o = Orchestrator(settings(tmp_path), sources=FakeSources())
    o.locks = TrackingLocks()
    await o.setup()
    await o.shutdown()
    assert TrackingLocks.closed is True
