from datetime import timedelta

from app.agents.base import Blackboard, PortfolioView, PositionView, RegimeState
from app.agents.exit_optimizer import ExitOptimizer
from app.agents.registry import build_agents
from app.agents.scanner import ScannerAgent
from app.agents.strategy_learner import StrategyLearner
from app.core.models import Action, Position, Regime, RiskStatus, SourceStatus, utcnow
from app.core.settings import load_settings
from tests.factory import clean_rugcheck, make_ctx
from tests.fakes import FakeGT, FakeSources

S = load_settings()


def board(**kw):
    return Blackboard(settings=S, portfolio=kw.pop("portfolio", PortfolioView.initial(S, 1.15)), **kw)


async def run(ctx, **kw):
    suite = build_agents(S)
    return await suite.run(ctx, board(**kw))


async def test_healthy_token_is_buy_with_capped_size():
    reports, d = await run(make_ctx())
    assert d.action == Action.BUY, d.reasons
    assert 0 < d.size_usd <= 20 * 1.15 + 1e-9
    assert d.reasons


async def test_rug_block_rejects():
    rc = clean_rugcheck()
    rc["freezeAuthority"] = "F"
    _, d = await run(make_ctx(rugcheck=rc))
    assert d.action == Action.REJECT and d.blocked_by == ["rug_detector"]
    assert any("Freeze" in r for r in d.reasons)


async def test_low_data_quality_rejects():
    ctx = make_ctx()
    ctx.sources["trades"] = SourceStatus(ok=False)
    ctx.sources["ohlcv_5m"] = SourceStatus(ok=False)
    _, d = await run(ctx)
    assert d.action == Action.REJECT and any("Datenqualität" in r for r in d.reasons)


async def test_risk_off_regime_is_watch():
    _, d = await run(make_ctx(), regime=RegimeState(regime=Regime.RISK_OFF, profile=S.regime.profile("RISK_OFF")))
    assert d.action == Action.WATCH


async def test_entry_wait_when_overbought_pump():
    _, d = await run(make_ctx(price_change={"m5": 40.0, "h1": 60.0, "h6": 80.0, "h24": 90.0}))
    assert d.action in (Action.WATCH, Action.REJECT)
    assert d.action != Action.BUY


async def test_killed_risk_rejects():
    _, d = await run(make_ctx(), risk_status=RiskStatus.KILLED, risk_reason="Not-Aus")
    assert d.action == Action.REJECT and "risk_manager" in d.blocked_by


async def test_already_held_is_not_bought_again():
    pf = PortfolioView.initial(S, 1.15)
    pf.open_positions = [PositionView(mint=make_ctx().mint, symbol="GOOD", size_usd=20)]
    _, d = await run(make_ctx(), portfolio=pf)
    assert d.action != Action.BUY


async def test_max_positions_blocks():
    pf = PortfolioView.initial(S, 1.15)
    pf.open_positions = [PositionView(mint=f"M{i}", size_usd=20) for i in range(3)]
    _, d = await run(make_ctx(), portfolio=pf)
    assert d.action == Action.REJECT and "risk_manager" in d.blocked_by


async def test_suite_runs_all_16_agents_once():
    reports, _ = await run(make_ctx())
    assert len(reports) == 16
    assert set(reports) >= {"scanner", "trend_radar", "rug_detector", "whale_tracker", "smart_money", "social_hype",
                            "volume_intel", "technical", "liquidity", "entry_optimizer", "exit_optimizer",
                            "portfolio_manager", "risk_manager", "manipulation", "strategy_learner", "final_decision"}


async def test_every_decision_has_reasons():
    for ctx in (make_ctx(), make_ctx(liquidity_usd=1000), make_ctx(rugcheck=None)):
        _, d = await run(ctx)
        assert d.reasons, d


def _pos(entry=1.0, **kw):
    base = dict(id="p1", mint="M", symbol="M", entry_price=entry, qty=20, remaining_qty=20, size_usd=20, cost_usd=20.5,
                stop_price=entry * 0.85, tp_levels=[[entry * 1.3, 0.5, False]], trail_pct=12, high_water=entry,
                entry_liquidity=60000, opened_at=utcnow())
    base.update(kw)
    return Position(**base)


def test_exit_plan_respects_bounds_and_costs():
    plan = ExitOptimizer().plan(make_ctx(), entry_price=0.0012, settings=S, roundtrip_pct=2.0)
    stop_pct = (1 - plan.stop_price / 0.0012) * 100
    assert S.exits.min_stop_loss_pct - 1e-6 <= stop_pct <= S.exits.stop_loss_pct + 1e-6
    assert plan.tp_levels[0][0] >= 0.0012 * 1.30 - 1e-12
    assert ExitOptimizer().plan(make_ctx(), 0.0012, S, roundtrip_pct=40).tp_levels[0][0] >= 0.0012 * 1.45 - 1e-12


def test_exit_stop_loss():
    sig = ExitOptimizer().evaluate(_pos(), make_ctx(price_usd=0.84), S)
    assert sig.action == "sell_all" and "Stop" in sig.reason


def test_exit_take_profit_partial_then_trailing():
    p = _pos()
    sig = ExitOptimizer().evaluate(p, make_ctx(price_usd=1.35), S)
    assert sig.action == "sell_partial" and abs(sig.fraction - 0.5) < 1e-9
    p.tp_levels[0][2] = True
    p.high_water = 1.6
    sig2 = ExitOptimizer().evaluate(p, make_ctx(price_usd=1.6 * 0.87), S)
    assert sig2.action == "sell_all" and "Trailing" in sig2.reason


def test_exit_rug_liquidity_drop_is_emergency():
    sig = ExitOptimizer().evaluate(_pos(), make_ctx(price_usd=1.0, liquidity_usd=20000), S)
    assert sig.action == "sell_all" and sig.emergency


def test_exit_time_stop():
    p = _pos(opened_at=utcnow() - timedelta(hours=7))
    sig = ExitOptimizer().evaluate(p, make_ctx(price_usd=1.01), S)
    assert sig.action == "sell_all" and "Zeit" in sig.reason


def test_exit_hold_when_price_unknown():
    assert ExitOptimizer().evaluate(_pos(), make_ctx(price_usd=0.0), S).action == "hold"


async def test_scanner_keeps_only_graduated_pools():
    from datetime import datetime, timezone
    pools = [
        {"pool": "P1", "base_mint": "A", "symbol": "AAA", "dex_id": "pump-fun", "liquidity_usd": 9000,
         "created_at": datetime.now(timezone.utc), "quote_mint": "So11111111111111111111111111111111111111112"},
        {"pool": "P2", "base_mint": "B", "symbol": "BBB", "dex_id": "pumpswap", "liquidity_usd": 30000,
         "created_at": datetime.now(timezone.utc), "quote_mint": "So11111111111111111111111111111111111111112"},
        {"pool": "P3", "base_mint": "C", "symbol": "USDC", "dex_id": "raydium", "liquidity_usd": 900000,
         "created_at": datetime.now(timezone.utc), "quote_mint": "So11111111111111111111111111111111111111112"},
    ]
    cands = await ScannerAgent().discover(FakeSources(gt=FakeGT(new_pools=pools)), S)
    assert [c.mint for c in cands] == ["B"]
    assert "new_pool" in cands[0].found_via


def test_strategy_learner_needs_oos_improvement_and_trades():
    learner = StrategyLearner()
    base = {"expectancy": 0.5, "profit_factor": 1.1}
    assert learner.propose({"best_params": {"x": 1}, "oos_metrics": {"expectancy": 0.52, "n_trades": 50,
                                                                    "profit_factor": 1.2}, "stable": True}, base) is None
    assert learner.propose({"best_params": {"x": 1}, "oos_metrics": {"expectancy": 1.0, "n_trades": 10,
                                                                    "profit_factor": 1.5}, "stable": True}, base) is None
    p = learner.propose({"best_params": {"x": 1}, "oos_metrics": {"expectancy": 1.0, "n_trades": 40,
                                                                 "profit_factor": 1.5}, "stable": True}, base)
    assert p is not None and p.status == "pending" and p.params == {"x": 1}
