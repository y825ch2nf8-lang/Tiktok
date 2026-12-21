"""API, WebSocket, Metriken und Demo-Markt."""
import httpx
import pytest
from fastapi.testclient import TestClient

from app.api.server import create_app
from app.core.models import Action, RiskStatus
from app.core.settings import load_settings
from app.demo import DemoSources
from app.engine.orchestrator import Orchestrator

TOKEN = "test-token-123"
AUTH = {"Authorization": f"Bearer {TOKEN}"}


def make_orch(tmp_path, token=TOKEN, seed=7):
    s = load_settings(database_url=f"sqlite+aiosqlite:///{tmp_path / 'api.db'}", api_token=token, redis_url="")
    return Orchestrator(s, sources=DemoSources(seed=seed, seconds_per_step=None))


@pytest.fixture
async def api(tmp_path):
    orch = make_orch(tmp_path)
    await orch.setup()
    app = create_app(orch, manage_lifecycle=False)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        yield c, orch
    await orch.shutdown()


# --- Demo-Markt ------------------------------------------------------------------------------
async def test_demo_market_has_candidates_and_blocks_unsafe_tokens(tmp_path):
    orch = make_orch(tmp_path)
    await orch.setup()
    try:
        await orch.market_once()
        assert orch.market.state.sol_price > 0 and orch.market.state.eur_usd > 1
        assert await orch.scan_once() >= 5
        assert await orch.analyze_due() >= 5
        rows = await orch.repo.recent_analyses(limit=100)
        assert any("rug_detector" in r["blocked_by"] for r in rows)          # unsichere Coins werden gesperrt
        assert any(r["data_quality"] >= 0.6 for r in rows)                   # Demo-Daten sind vollständig
    finally:
        await orch.shutdown()


async def test_demo_rug_drains_liquidity():
    src = DemoSources(seed=3, seconds_per_step=None)
    rug = next(t for t in src.market.tokens.values() if t.kind == "rug")
    before = (await src.dex.tokens([rug.mint]))[0]["liquidity"]["usd"]
    src.market.step(rug.rug_after + 2)
    after = (await src.dex.tokens([rug.mint]))[0]["liquidity"]["usd"]
    assert after < before * 0.5


async def test_demo_ohlcv_aggregates_and_is_chronological():
    src = DemoSources(seed=1, seconds_per_step=None)
    t = next(iter(src.market.tokens.values()))
    c5 = await src.gt.ohlcv(t.pool, "minute", 5, 50)
    assert 0 < len(c5) <= 50
    assert all(a.ts < b.ts for a, b in zip(c5, c5[1:]))
    assert all(c.l <= min(c.o, c.c) and c.h >= max(c.o, c.c) for c in c5)


# --- REST ------------------------------------------------------------------------------------
async def test_state_contains_risk_portfolio_market_and_16_agents(api):
    c, _ = api
    r = await c.get("/api/state")
    assert r.status_code == 200
    body = r.json()
    for key in ("risk", "portfolio", "market", "agents", "nursery"):
        assert key in body
    assert len(body["agents"]) == 16
    assert body["portfolio"]["equity_eur"] == pytest.approx(100, abs=0.01)


async def test_health(api):
    c, _ = api
    r = await c.get("/api/health")
    assert r.status_code == 200 and r.json()["ok"] is True


async def test_killswitch_requires_token(api):
    c, orch = api
    body = {"active": True, "reason": "Test"}
    assert (await c.post("/api/killswitch", json=body)).status_code == 401
    assert (await c.post("/api/killswitch", json=body, headers={"Authorization": "Bearer falsch"})).status_code == 401
    r = await c.post("/api/killswitch", json=body, headers=AUTH)
    assert r.status_code == 200 and r.json()["status"] == "KILLED"
    assert orch.risk.status() == RiskStatus.KILLED
    r = await c.post("/api/killswitch", json={"active": False, "reason": ""}, headers=AUTH)
    assert r.status_code == 200 and r.json()["status"] != "KILLED"


async def test_post_refused_when_no_api_token_configured(tmp_path):
    orch = make_orch(tmp_path, token="")
    await orch.setup()
    try:
        app = create_app(orch, manage_lifecycle=False)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
            r = await c.post("/api/killswitch", json={"active": True}, headers={"Authorization": "Bearer "})
            assert r.status_code == 503
            assert "API_TOKEN" in r.json()["detail"]
    finally:
        await orch.shutdown()


async def test_read_endpoints_after_demo_cycle(api):
    c, orch = api
    await orch.market_once()
    await orch.scan_once()
    await orch.analyze_due()
    cands = (await c.get("/api/candidates")).json()
    assert "nursery" in cands and "dropped" in cands
    decisions = (await c.get("/api/decisions?limit=5")).json()
    assert 0 < len(decisions) <= 5
    mint = decisions[0]["mint"]
    tok = (await c.get(f"/api/tokens/{mint}")).json()
    assert tok["analysis"]["mint"] == mint and "rug_detector" in tok["analysis"]["reports"]
    assert (await c.get("/api/tokens/GibtEsNicht")).status_code == 404
    sec = (await c.get("/api/security")).json()
    assert sec and {"mint", "symbol", "rug_risk", "blocked", "findings"} <= set(sec[0])
    for path in ("/api/positions", "/api/trades", "/api/portfolio", "/api/strategy/proposals"):
        assert (await c.get(path)).status_code == 200, path


async def test_close_position_and_close_all(api):
    c, orch = api
    await orch.market_once()
    await orch.scan_once()
    await orch.analyze_due()
    assert (await c.post("/api/positions/nix/close", headers=AUTH)).status_code == 404
    assert (await c.post("/api/positions/close-all")).status_code == 401
    r = await c.post("/api/positions/close-all", headers=AUTH)
    assert r.status_code == 200
    assert (await c.get("/api/positions")).json()["open"] == []


async def test_proposal_approve_applies_params_in_paper_mode(api):
    from app.core.models import StrategyProposal
    c, orch = api
    await orch.repo.save_proposal(StrategyProposal(id="p1", params={"exits.stop_loss_pct": 12.0}))
    assert (await c.post("/api/strategy/proposals/p1/approve")).status_code == 401
    r = await c.post("/api/strategy/proposals/p1/approve", headers=AUTH)
    assert r.status_code == 200 and r.json()["status"] == "approved"
    assert orch.s.exits.stop_loss_pct == 12.0
    assert (await c.post("/api/strategy/proposals/p1/approve", headers=AUTH)).status_code == 409
    assert (await c.post("/api/strategy/proposals/xx/reject", headers=AUTH)).status_code == 404


async def test_metrics_exposes_equity(api):
    c, _ = api
    r = await c.get("/metrics")
    assert r.status_code == 200
    assert "trader_equity_usd" in r.text and "trader_risk_status" in r.text


# --- WebSocket -------------------------------------------------------------------------------
def test_ws_receives_decision_after_demo_scan(tmp_path):
    orch = make_orch(tmp_path)
    app = create_app(orch, manage_lifecycle=True, start_loops=False)
    with TestClient(app) as tc:
        with tc.websocket_connect("/ws") as ws:
            assert ws.receive_json()["type"] == "hello"
            assert tc.portal.call(orch.scan_once) > 0
            assert tc.portal.call(orch.analyze_due) > 0
            seen = []
            for _ in range(500):
                msg = ws.receive_json()
                seen.append(msg["type"])
                if msg["type"] == "decision.made":
                    assert msg["data"]["action"] in {a.value for a in Action}
                    break
            assert "decision.made" in seen


# --- Kommandozeile ---------------------------------------------------------------------------
def test_cli_scan_once_demo_prints_decisions(tmp_path, capsys):
    from app.__main__ import main
    assert main(["scan-once", "--demo", "--db", str(tmp_path / "cli.db")]) == 0
    out = capsys.readouterr().out
    assert "Kandidaten" in out and ("KAUFEN" in out or "BEOBACHTEN" in out or "ABLEHNEN" in out)


def test_cli_check_demo_shows_facts_suspicions_missing(tmp_path, capsys):
    from app.__main__ import main
    from app.demo import DemoSources
    mint = next(t.mint for t in DemoSources(seed=42, seconds_per_step=None).market.tokens.values()
                if t.kind == "unsafe")
    assert main(["check", mint, "--demo", "--seed", "42", "--db", str(tmp_path / "c.db")]) == 0
    out = capsys.readouterr().out
    assert "Rug Pull Detector" in out and "Fakt" in out and "ABLEHNEN" in out


def test_ensure_api_token_creates_private_file(tmp_path):
    import os
    from app.__main__ import ensure_api_token
    s = load_settings(api_token="")
    token = ensure_api_token(s, tmp_path)
    f = tmp_path / "api_token"
    assert len(token) >= 24 and f.read_text().strip() == token and s.api_token == token
    assert oct(os.stat(f).st_mode & 0o777) == "0o600"
    assert ensure_api_token(load_settings(api_token=""), tmp_path) == token      # bleibt beim Neustart gleich
    assert ensure_api_token(load_settings(api_token="aus-env"), tmp_path) == "aus-env"


async def test_fresh_start_capital_uses_live_eur_rate(tmp_path):
    orch = make_orch(tmp_path)
    await orch.setup()
    try:
        await orch.market_once()
        assert orch.market.state.eur_usd != orch.s.eur_usd_fallback
        assert (await orch.state())["portfolio"]["equity_eur"] == pytest.approx(100, abs=0.01)
    finally:
        await orch.shutdown()


async def test_strategy_endpoint_shows_last_backtest(api):
    c, orch = api
    assert (await c.get("/api/strategy/proposals")).json()["last_backtest"] is None
    await orch.repo.set_kv("last_backtest", {"metrics": {"n_trades": 3}, "created_at": "2026-12-21T12:00:00"})
    body = (await c.get("/api/strategy/proposals")).json()
    assert body["last_backtest"]["metrics"]["n_trades"] == 3


def test_demo_eur_usd_moves_like_a_currency_not_a_memecoin():
    # EUR/USD schwankt real ~0,3 %/Tag; im Demo-Markt darf ein Tag nicht mehrere Prozent bewegen,
    # sonst springt das Startkapital im Dashboard (100 € erschienen als 104 €).
    from app.demo import EURC, DemoMarket
    worst = 0.0
    for seed in range(5):
        dm = DemoMarket(seed=seed, seconds_per_step=None)
        start = dm.market[EURC]["price"]
        dm.step(60 * 24)
        worst = max(worst, abs(dm.market[EURC]["price"] / start - 1))
    assert worst < 0.015
