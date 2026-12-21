from app.core.settings import load_settings
from app.data.collector import Collector
from tests.fakes import FakeGT, FakeRug, FakeSources

MINT = "ZBeU8aubtPCgCPBxt31LiwfgboFdtpsBN7PKGwJpump"
POOL = "DaySeGogV8NiJb8f715eVsXjCenp6RjyE5R7vGZd6Sct"


async def test_full_context_from_all_sources():
    ctx = await Collector(FakeSources(), load_settings()).build(MINT)
    assert ctx.symbol == "GTFS" and ctx.pool == POOL and ctx.dex_id == "pumpswap"
    assert ctx.liquidity_usd > 200000 and ctx.price_usd > 0
    assert ctx.txns["h1"]["buys"] == 9024
    assert ctx.candles["5m"] and ctx.candles["1m"] and ctx.candles["15m"]
    assert len(ctx.trades) == 60
    assert ctx.rugcheck["totalHolders"] == 2534
    assert ctx.sol_price_usd > 50
    assert ctx.age_min > 60
    assert ctx.data_quality() == 1.0
    assert ctx.sources["solana_rpc"].ok is False  # optional, zählt nicht in die Datenqualität


async def test_missing_sources_lower_quality_without_crash():
    src = FakeSources(gt=FakeGT(fail_trades=True), rugcheck=FakeRug(report=None))
    ctx = await Collector(src, load_settings()).build(MINT)
    assert ctx.sources["rugcheck"].ok is False
    assert ctx.sources["trades"].ok is False
    assert ctx.data_quality() == 0.5
    assert ctx.rugcheck is None and ctx.trades == []


async def test_light_depth_only_dexscreener():
    gt = FakeGT()
    ctx = await Collector(FakeSources(gt=gt), load_settings()).build(MINT, depth="light")
    assert gt.calls == []
    assert ctx.price_usd > 0
    assert ctx.data_quality() == 1.0


async def test_unknown_token_returns_context_with_zero_quality():
    from tests.fakes import FakeDex
    src = FakeSources(dex=FakeDex(pairs=[]), gt=FakeGT(fail_trades=True, fail_ohlcv=True), rugcheck=FakeRug(report=None))
    ctx = await Collector(src, load_settings()).build("Unknown111")
    assert ctx.data_quality() == 0.0
    assert ctx.price_usd == 0


async def test_collector_tells_reported_zero_liquidity_apart_from_missing_liquidity():
    import copy
    from tests.conftest import load_fixture
    from tests.fakes import FakeDex
    drained = copy.deepcopy(load_fixture("ds_pair.json")["pairs"])
    for p in drained:
        p["liquidity"] = {"usd": 0, "base": 0, "quote": 0}
    ctx = await Collector(FakeSources(dex=FakeDex(pairs=drained)), load_settings()).build(MINT, depth="light")
    assert ctx.liquidity_usd == 0 and ctx.liquidity_reported is True       # Pool leer = Fakt

    missing = copy.deepcopy(load_fixture("ds_pair.json")["pairs"])
    for p in missing:
        p.pop("liquidity", None)
    ctx = await Collector(FakeSources(dex=FakeDex(pairs=missing)), load_settings()).build(MINT, depth="light")
    assert ctx.liquidity_usd == 0 and ctx.liquidity_reported is False      # Feld fehlt = unbekannt
