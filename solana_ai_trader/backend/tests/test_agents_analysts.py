from datetime import timedelta

from app.agents.base import Blackboard, PortfolioView
from app.agents.liquidity import LiquidityAnalyst
from app.agents.manipulation import ManipulationDetector
from app.agents.rug_detector import RugDetector
from app.agents.smart_money import SmartMoneyAnalyst
from app.agents.social_hype import SocialHypeAnalyst
from app.agents.technical import TechnicalAnalyst
from app.agents.trend_radar import TrendRadar, narrative_heat
from app.agents.volume_intel import VolumeIntelligence
from app.agents.whale_tracker import WhaleTracker
from app.core.models import EvidenceKind, Signal, SourceStatus, Trade, utcnow
from app.core.settings import load_settings
from tests.conftest import load_fixture
from tests.factory import clean_rugcheck, flat_candles, make_ctx, uptrend_candles

S = load_settings()


def board(**kw):
    return Blackboard(settings=S, portfolio=PortfolioView.initial(S, eur_usd=1.15), **kw)


def codes(rep, kind=None):
    return {e.code for e in rep.evidence if kind is None or e.kind == kind}


async def test_rug_clean_token_passes():
    rep = await RugDetector().analyze(make_ctx(), board())
    assert rep.signal != Signal.BLOCK
    assert rep.metrics["rug_risk"] < 30
    assert rep.metrics["top1_pct"] == 2.0  # AMM-Pool (18 %) ist herausgerechnet


async def test_rug_mint_authority_blocks():
    rc = clean_rugcheck()
    rc["mintAuthority"] = "Dev111"
    rep = await RugDetector().analyze(make_ctx(rugcheck=rc), board())
    assert rep.signal == Signal.BLOCK
    ev = next(e for e in rep.evidence if e.code == "MINT_AUTHORITY")
    assert ev.kind == EvidenceKind.FACT and ev.severity == "critical"


async def test_rug_onchain_overrides_rugcheck_for_freeze():
    rep = await RugDetector().analyze(make_ctx(onchain_mint={"mintAuthority": None, "freezeAuthority": "F1",
                                                             "program": "spl-token"}), board())
    assert rep.signal == Signal.BLOCK
    assert any(e.code == "FREEZE_AUTHORITY" and e.source == "solana_rpc" for e in rep.evidence)


async def test_rug_missing_data_blocks():
    ctx = make_ctx(rugcheck=None)
    ctx.sources["rugcheck"] = SourceStatus(ok=False, error="404")
    rep = await RugDetector().analyze(ctx, board())
    assert rep.signal == Signal.BLOCK
    assert "RUGCHECK_MISSING" in codes(rep, EvidenceKind.MISSING)


async def test_rug_real_fixture_gtfs():
    rc = load_fixture("rugcheck_report.json")
    rep = await RugDetector().analyze(make_ctx(rugcheck=rc), board())
    # Creator hält 0,15 % (pct ist schon Prozent), AMM-Konto wird ignoriert
    assert rep.metrics["creator_pct"] < 1
    assert rep.metrics["top1_pct"] < 1
    assert rep.metrics["lp_locked_pct"] == 100
    assert rep.signal != Signal.BLOCK


async def test_rug_token2022_permanent_delegate_blocks():
    rc = clean_rugcheck()
    rc["token_extensions"] = {"permanentDelegate": {"delegate": "X"}}
    rep = await RugDetector().analyze(make_ctx(rugcheck=rc), board())
    assert rep.signal == Signal.BLOCK and "PERMANENT_DELEGATE" in codes(rep)


async def test_rug_no_sells_with_many_buys_is_honeypot_suspicion():
    trades = [Trade(ts=utcnow() - timedelta(seconds=i), wallet=f"W{i}", kind="buy", usd=50) for i in range(60)]
    ctx = make_ctx(trades=trades, txns={"h1": {"buys": 300, "sells": 0}, "m5": {"buys": 30, "sells": 0}})
    rep = await RugDetector().analyze(ctx, board())
    assert rep.signal == Signal.BLOCK and "NO_SELLS" in codes(rep, EvidenceKind.SUSPICION)


async def test_liquidity_low_blocks_and_costs_computed():
    rep = await LiquidityAnalyst().analyze(make_ctx(liquidity_usd=5000), board())
    assert rep.signal == Signal.BLOCK
    ok = await LiquidityAnalyst().analyze(make_ctx(liquidity_usd=60000), board())
    assert ok.signal != Signal.BLOCK
    assert 0 < ok.metrics["roundtrip_cost_pct"] < 8
    assert ok.metrics["exit_impact_pct"] < 3


async def test_volume_wash_trading_suspicion():
    now = utcnow()
    trades = []
    for i in range(40):
        w = f"Bot{i % 3}"
        trades.append(Trade(ts=now - timedelta(seconds=10 * i), wallet=w, kind="buy" if i % 2 else "sell", usd=500))
    rep = await VolumeIntelligence().analyze(make_ctx(trades=trades), board())
    assert "WASH_TRADING" in codes(rep, EvidenceKind.SUSPICION)
    assert rep.metrics["wash_share"] > 0.5


async def test_technical_low_confidence_with_few_candles():
    ctx = make_ctx(candles={"5m": uptrend_candles(10)})
    rep = await TechnicalAnalyst().analyze(ctx, board())
    assert rep.confidence < 0.5


async def test_technical_uptrend_scores_above_flat():
    up = await TechnicalAnalyst().analyze(make_ctx(), board())
    flat = await TechnicalAnalyst().analyze(make_ctx(candles={"5m": flat_candles(100)}), board())
    assert up.score > flat.score
    assert up.metrics["rsi_5m"] is not None


async def test_social_without_socials_reports_missing():
    rep = await SocialHypeAnalyst().analyze(make_ctx(socials=[], websites=[], has_profile=False), board())
    assert "SOCIAL_LINKS" in codes(rep, EvidenceKind.MISSING)
    assert "ENGAGEMENT_DATA" in codes(rep, EvidenceKind.MISSING)
    assert rep.confidence <= 0.35


async def test_smart_money_without_book_is_missing_low_confidence():
    rep = await SmartMoneyAnalyst().analyze(make_ctx(), board())
    assert rep.confidence <= 0.2 and "WALLET_HISTORY" in codes(rep, EvidenceKind.MISSING)


async def test_smart_money_counts_known_wallets():
    class Book:
        def smart_wallets(self):
            return {"W1", "W2"}

    trades = [Trade(ts=utcnow(), wallet=w, kind="buy", usd=300) for w in ("W1", "W2", "X")]
    rep = await SmartMoneyAnalyst().analyze(make_ctx(trades=trades), board(wallet_book=Book()))
    assert rep.metrics["smart_buyers"] == 2 and rep.score > 60


async def test_whale_coordinated_sells():
    now = utcnow()
    trades = [Trade(ts=now - timedelta(seconds=20 * i), wallet=f"Whale{i}", kind="sell", usd=3000) for i in range(4)]
    rep = await WhaleTracker().analyze(make_ctx(trades=trades), board())
    assert "COORDINATED_SELLS" in codes(rep, EvidenceKind.SUSPICION)
    assert rep.score < 50


async def test_manipulation_coordinated_buys_and_slippage_recommendation():
    now = utcnow()
    trades = [Trade(ts=now - timedelta(seconds=3 * i), wallet=f"Fresh{i}", kind="buy", usd=100 + i) for i in range(10)]
    rep = await ManipulationDetector().analyze(make_ctx(trades=trades), board())
    assert "COORDINATED_BUYS" in codes(rep, EvidenceKind.SUSPICION)
    assert 50 <= rep.metrics["recommended_slippage_bps"] <= S.live.max_slippage_bps


async def test_trend_radar_narrative_heat():
    heat = narrative_heat(["Cat AI", "AI Agent", "Dog", "aicat"], ["CAT", "AGENT", "DOG", "AICAT"])
    assert heat["ai"] >= 2
    rep = await TrendRadar().analyze(make_ctx(), board(narratives=heat))
    assert rep.metrics["narrative_heat"] > 0
    assert rep.signal in (Signal.BULLISH, Signal.NEUTRAL)


async def test_agents_survive_empty_context():
    from app.core.models import TokenContext
    ctx = TokenContext(mint="X")
    for agent in (TrendRadar(), RugDetector(), WhaleTracker(), SmartMoneyAnalyst(), SocialHypeAnalyst(),
                  VolumeIntelligence(), TechnicalAnalyst(), LiquidityAnalyst(), ManipulationDetector()):
        rep = await agent.analyze(ctx, board())
        assert 0 <= rep.score <= 100 and rep.summary
