"""Backtests: kein Look-ahead, Gebühren, Rugs, Risiko-Regeln, Monte Carlo, Walk-forward, Datenquellen."""
import math
import random
from datetime import timedelta

import pytest

from app.backtest.data import BacktestData, TokenSeries
from app.backtest.metrics import metrics
from app.backtest.montecarlo import monte_carlo
from app.backtest.simulator import Simulator
from app.backtest.walkforward import walk_forward
from app.core.models import Candle, Snapshot, utcnow
from app.core.settings import load_settings
from app.storage.db import Database
from app.storage.repo import Repo

T0 = 1_797_000_000  # fester Startzeitpunkt (Sekunden)


def candles(closes, opens=None, start=T0, step=300, spread=0.0):
    out = []
    for i, c in enumerate(closes):
        o = opens[i] if opens else (closes[i - 1] if i else c)
        out.append(Candle(ts=start + i * step, o=o, h=max(o, c) * (1 + spread), l=min(o, c) * (1 - spread), c=c, v=1000))
    return out


def series(closes, mint="M", liquidity=100_000.0, **kw):
    return TokenSeries(mint=mint, candles_5m=candles(closes, **kw), liquidity=liquidity)


def fire_at(*indices):
    """Signal, das genau bei bestimmten Kerzen (nach Zeitstempel) feuert."""
    targets = {T0 + i * 300 for i in indices}
    return lambda cs, liq, s: cs[-1].ts in targets


def test_no_lookahead_buy_fills_at_next_open_not_signal_close():
    closes = [1.0] * 41 + [2.0] * 40
    opens = [1.0] * 41 + [2.0] * 40           # Sprung passiert erst mit dem Open von Kerze 41
    seen = []

    def spy(cs, liq, s):
        seen.append(cs[-1].ts)
        return cs[-1].ts == T0 + 40 * 300

    res = Simulator(load_settings(), signal=spy).run([series(closes, opens=opens)])
    assert seen == sorted(seen) and len(seen) == len(set(seen))   # jede Kerze genau einmal, in Zeitfolge
    t = res.trades[0]
    assert t.entry_ts == T0 + 41 * 300
    assert t.entry_price >= 2.0                # Kauf zum Open nach dem Signal – nicht zum alten Preis 1.0


def test_fees_make_a_flat_market_lose_money():
    res = Simulator(load_settings(), signal=fire_at(10)).run([series([1.0] * 120)])
    assert len(res.trades) == 1
    assert res.trades[0].pnl_usd < 0 and res.trades[0].return_pct < 0
    assert res.metrics["total_return"] < 0


def test_rug_prob_one_turns_every_trade_into_a_loss():
    up = [1.0 * (1.002 ** i) for i in range(200)]
    data = [series(up, mint=f"R{k}") for k in range(3)]
    res = Simulator(load_settings(), signal=fire_at(30, 120)).run(data, rug_prob=1.0, seed=1)
    assert len(res.trades) >= 2
    assert all(t.rugged and t.pnl_usd < 0 for t in res.trades)


def test_max_open_positions_is_respected():
    up = [1.0 * (1.001 ** i) for i in range(100)]
    data = [series(up, mint=f"S{k}") for k in range(5)]
    res = Simulator(load_settings(), signal=fire_at(20)).run(data)
    assert len(res.trades) == 3


def test_daily_loss_limit_stops_new_entries_in_backtest():
    s = load_settings()
    data = []
    for k in range(8):                         # jeder Coin crasht direkt nach dem Kauf um 30 %
        closes = [1.0] * (20 + k * 3) + [0.7] * 40
        data.append(series(closes, mint=f"C{k}"))
    sig = lambda cs, liq, ser: len(cs) >= 2 and cs[-1].c == 1.0 and cs[-1].ts == T0 + (19 + int(ser.mint[1:]) * 3) * 300  # noqa: E731
    res = Simulator(s, signal=sig).run(data)
    limit_usd = s.risk.daily_loss_limit_eur * s.eur_usd_fallback
    worst_trade = min(t.pnl_usd for t in res.trades)
    assert len(res.trades) < 8
    assert -sum(t.pnl_usd for t in res.trades) < limit_usd + abs(worst_trade) * 3


def test_metrics_values():
    class T:
        def __init__(self, pnl, ret):
            self.pnl_usd, self.return_pct = pnl, ret

    m = metrics([T(10, 50), T(-5, -25), T(5, 25), T(-10, -50)], [(0, 100), (1, 110), (2, 105), (3, 110), (4, 100)])
    assert m["n_trades"] == 4 and m["win_rate"] == 0.5
    assert m["profit_factor"] == pytest.approx(1.0)
    assert m["max_drawdown"] == pytest.approx(100 / 11, rel=1e-3)
    assert m["total_return"] == pytest.approx(0.0)
    assert m["expectancy"] == pytest.approx(0.0)
    assert metrics([], [])["n_trades"] == 0


def test_monte_carlo_only_losses_hits_kill_switch():
    r = monte_carlo([-3.0] * 20, start_equity=100, n_paths=2000, kill_loss=30, seed=1)
    assert r["ruin_prob"] > 0.9
    assert r["p50"] == pytest.approx(70, abs=3.01)
    good = monte_carlo([2.0, 1.0, 3.0], start_equity=100, n_paths=500, kill_loss=30, seed=1)
    assert good["ruin_prob"] == 0 and good["p5"] > 100


def test_walk_forward_folds_are_chronological():
    rnd = random.Random(5)
    data = []
    for k in range(3):
        p, closes = 1.0, []
        for i in range(480):
            p *= math.exp(rnd.gauss(0.0015 if (i // 60) % 2 == 0 else -0.001, 0.01))
            closes.append(p)
        data.append(series(closes, mint=f"W{k}", spread=0.004))
    grid = {"exits.take_profit_pct": [20, 40], "exits.stop_loss_pct": [10, 15]}
    wf = walk_forward(data, grid, folds=4, settings=load_settings())
    assert len(wf.per_fold) == 4
    for f in wf.per_fold:
        assert f["train_start"] < f["train_end"] <= f["test_start"] < f["test_end"]
        assert set(f["best_params"]) == set(grid)
    for a, b in zip(wf.per_fold, wf.per_fold[1:]):
        assert b["test_start"] >= a["test_end"]
    assert isinstance(wf.stable, bool) and "n_trades" in wf.oos_metrics
    assert set(wf.best_params) == set(grid)


async def test_from_recorder_builds_5m_series(tmp_path):
    db = Database(f"sqlite+aiosqlite:///{tmp_path / 'bt.db'}")
    await db.init()
    repo = Repo(db)
    start = utcnow() - timedelta(hours=5)
    for i in range(60):
        await repo.add_snapshot("MintR", Snapshot(ts=start + timedelta(minutes=5 * i), price_usd=1 + i / 100,
                                                  liquidity_usd=50_000 + i, volume_h1=1200))
    await repo.add_snapshot("Tiny", Snapshot(ts=start, price_usd=1, liquidity_usd=1))
    data = await BacktestData.from_recorder(repo, min_points=20)
    assert [s.mint for s in data] == ["MintR"]
    s = data[0]
    assert 55 <= len(s.candles_5m) <= 61 and len(s.liquidity) == len(s.candles_5m)
    assert all(a.ts < b.ts for a, b in zip(s.candles_5m, s.candles_5m[1:]))
    await db.close()


async def test_from_geckoterminal_uses_ohlcv_and_skips_short_series():
    class GT:
        def __init__(self):
            self.calls = []

        async def ohlcv(self, pool, timeframe="minute", aggregate=5, limit=100, before=None, ttl=30):
            self.calls.append((pool, timeframe, aggregate, limit))
            return candles([1.0] * (120 if pool == "P1" else 10))

    gt = GT()
    pools = [{"pool": "P1", "mint": "M1", "liquidity_usd": 50_000}, {"pool": "P2", "mint": "M2"}]
    data = await BacktestData.from_geckoterminal(gt, pools)
    assert [d.mint for d in data] == ["M1"] and len(data[0].candles_5m) == 120 and data[0].security is None
    assert data[0].liquidity == [50_000.0] * 120
    assert gt.calls[0] == ("P1", "minute", 5, 1000)


async def _repo(tmp_path):
    db = Database(f"sqlite+aiosqlite:///{tmp_path / 'run.db'}")
    await db.init()
    return db, Repo(db)


async def test_run_backtest_saves_summary(tmp_path):
    from app.backtest.runner import run_backtest
    from app.demo import DemoSources
    db, repo = await _repo(tmp_path)
    data = BacktestData.from_demo(DemoSources(seed=5, seconds_per_step=None))
    rep = await run_backtest(load_settings(), data, repo=repo, mc_paths=200, folds=2)
    assert {"metrics", "monte_carlo", "walk_forward", "notes", "series", "created_at"} <= set(rep)
    saved = await repo.get_kv("last_backtest")
    assert saved["metrics"] == rep["metrics"] and saved["series"] == len(data)
    if not rep["walk_forward"]["stable"]:
        assert await repo.proposals() == [] and rep["proposal"] is None
    await db.close()


async def test_run_backtest_creates_pending_proposal_only_when_stable(tmp_path, monkeypatch):
    import app.backtest.runner as runner
    from app.backtest.walkforward import WalkForwardResult
    db, repo = await _repo(tmp_path)
    fake = WalkForwardResult(per_fold=[], oos_metrics={"n_trades": 40, "expectancy": 3.0},
                             baseline_oos_metrics={"n_trades": 40, "expectancy": 1.0},
                             best_params={"exits.stop_loss_pct": 12.0}, stable=True)
    monkeypatch.setattr(runner, "walk_forward", lambda *a, **k: fake)
    rep = await runner.run_backtest(load_settings(), [series([1.0] * 100)], repo=repo, mc_paths=100)
    props = await repo.proposals()
    assert len(props) == 1 and props[0].status == "pending" and props[0].params == {"exits.stop_loss_pct": 12.0}
    assert rep["proposal"]["id"] == props[0].id
    await db.close()


def test_cli_backtest_demo(tmp_path, capsys):
    from app.__main__ import main
    assert main(["backtest", "--source", "demo", "--db", str(tmp_path / "b.db"), "--paths", "200", "--folds", "2"]) == 0
    out = capsys.readouterr().out
    assert "Monte Carlo" in out and "Walk-forward" in out and "Hinweis" in out
