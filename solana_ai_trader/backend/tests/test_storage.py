from datetime import timedelta

from app.core.models import Action, Decision, Position, Snapshot, Trade, utcnow
from app.engine.wallet_book import WalletBook
from app.storage.db import Database
from app.storage.recorder import Recorder
from app.storage.repo import Repo
from tests.factory import make_ctx


def _pos(**kw):
    base = dict(id="p1", mint="M1", symbol="AAA", entry_price=1.0, qty=20, remaining_qty=20, size_usd=20,
                cost_usd=20.4, stop_price=0.85, tp_levels=[[1.3, 0.5, False]])
    base.update(kw)
    return Position(**base)


async def _repo(path):
    db = Database(f"sqlite+aiosqlite:///{path}")
    await db.init()
    return db, Repo(db)


async def test_position_and_kv_survive_restart(tmp_path):
    f = tmp_path / "t.db"
    db, repo = await _repo(f)
    await repo.upsert_position(_pos())
    await repo.set_kv("risk_state", {"status": "KILLED", "reason": "Not-Aus"})
    await db.close()
    db2, repo2 = await _repo(f)
    opened = await repo2.open_positions()
    assert [p.id for p in opened] == ["p1"] and opened[0].tp_levels == [[1.3, 0.5, False]]
    assert (await repo2.get_kv("risk_state"))["status"] == "KILLED"
    p = opened[0]
    p.status, p.closed_at, p.close_reason = "closed", utcnow(), "Stop-Loss"
    await repo2.upsert_position(p)
    assert await repo2.open_positions() == []
    assert [x.id for x in await repo2.closed_positions()] == ["p1"]
    await db2.close()


async def test_fill_dedupe_by_client_order_id(tmp_path):
    db, repo = await _repo(tmp_path / "f.db")
    fill = dict(position_id="p1", mint="M1", side="buy", qty=10, price=1.0, usd_gross=10, fees_usd=0.2,
                reason="BUY", mode="paper", client_order_id="coid-1")
    assert await repo.add_fill(fill) is True
    assert await repo.add_fill(fill) is False
    assert len(await repo.fills(limit=10)) == 1
    await db.close()


async def test_analysis_snapshot_equity_roundtrip(tmp_path):
    db, repo = await _repo(tmp_path / "a.db")
    ctx = make_ctx()
    d = Decision(mint=ctx.mint, symbol="GOOD", action=Action.BUY, score=70, reasons=["gut"])
    await repo.save_analysis(ctx, {}, d)
    rows = await repo.recent_analyses(limit=5)
    assert rows[0]["action"] == "BUY" and rows[0]["reasons"] == ["gut"]
    assert (await repo.latest_analysis(ctx.mint))["score"] == 70
    await Recorder(repo).record(ctx, top10_pct=12.5)
    snaps = await repo.snapshots(ctx.mint)
    assert len(snaps) == 1 and isinstance(snaps[0], Snapshot) and snaps[0].top10_pct == 12.5
    await repo.record_equity(115.0, 100.0, 15.0)
    assert (await repo.equity_curve())[-1]["equity_usd"] == 115.0
    await db.close()


def test_wallet_book_fifo_pnl_after_costs():
    wb = WalletBook(cost_pct=2.0)
    t0 = utcnow()
    wb.ingest("M", [Trade(ts=t0, wallet="W", kind="buy", usd=100, price_usd=1.0, tx="a"),
                    Trade(ts=t0 + timedelta(minutes=5), wallet="W", kind="sell", usd=150, price_usd=1.5, tx="b")])
    st = wb.stats("W")
    assert abs(st["realized_pnl_usd"] - 47.0) < 1e-6
    assert st["closed"] == 1 and st["wins"] == 1


def test_wallet_book_ignores_duplicates_and_unmatched_sells():
    wb = WalletBook()
    t0 = utcnow()
    tr = [Trade(ts=t0, wallet="W", kind="buy", usd=100, price_usd=1.0, tx="a")]
    wb.ingest("M", tr)
    wb.ingest("M", tr)  # gleicher Trade nochmal
    wb.ingest("M", [Trade(ts=t0, wallet="X", kind="sell", usd=50, price_usd=1.0, tx="c")])
    assert wb.stats("X")["closed"] == 0
    assert abs(wb.open_lots("W", "M") - 100.0) < 1e-6


def test_smart_wallets_threshold():
    wb = WalletBook(cost_pct=0)
    t0 = utcnow()
    for i in range(6):
        wb.ingest(f"M{i}", [Trade(ts=t0, wallet="Pro", kind="buy", usd=10, price_usd=1.0, tx=f"b{i}"),
                            Trade(ts=t0, wallet="Pro", kind="sell", usd=20, price_usd=2.0, tx=f"s{i}")])
    assert wb.smart_wallets(min_trades=5) == {"Pro"}


async def test_wallet_book_persists(tmp_path):
    db, repo = await _repo(tmp_path / "w.db")
    wb = WalletBook(cost_pct=0)
    t0 = utcnow()
    wb.ingest("M", [Trade(ts=t0, wallet="W", kind="buy", usd=10, price_usd=1.0, tx="a"),
                    Trade(ts=t0, wallet="W", kind="sell", usd=12, price_usd=1.2, tx="b")])
    await wb.save(repo)
    wb2 = WalletBook()
    await wb2.load(repo)
    assert abs(wb2.stats("W")["realized_pnl_usd"] - 2.0) < 1e-6
    await db.close()


async def test_in_memory_db_keeps_all_concurrent_writes():
    import asyncio
    db = Database("sqlite+aiosqlite:///:memory:")
    await db.init()
    repo = Repo(db)
    decision = Decision(mint="M", symbol="X", action=Action.WATCH, score=50, confidence=0.5)

    async def save(i):
        await repo.save_analysis(make_ctx(mint=f"M{i}"), {}, decision.model_copy(update={"mint": f"M{i}"}))

    await asyncio.gather(*(save(i) for i in range(12)))
    assert len(await repo.recent_analyses(limit=100)) == 12
    await db.close()
