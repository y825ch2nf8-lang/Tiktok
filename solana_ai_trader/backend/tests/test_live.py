"""Live-Tor, Schlüssel-Handling und Broker-Auswahl. Live bleibt gesperrt, bis alles erfüllt ist."""
import json
import os
from datetime import timedelta

import httpx
import pytest

from app.core.models import Position, utcnow
from app.core.settings import LIVE_CONFIRM_PHRASE, load_settings
from app.engine.keys import KeyLoadError, load_keypair
from app.engine.live_gate import LiveGate
from app.storage.db import Database
from app.storage.repo import Repo


def write_keypair(path, mode=0o600):
    from solders.keypair import Keypair
    kp = Keypair()
    path.write_text(json.dumps(list(bytes(kp))))
    os.chmod(path, mode)
    return kp


async def make_repo(tmp_path):
    db = Database(f"sqlite+aiosqlite:///{tmp_path / 'live.db'}")
    await db.init()
    return db, Repo(db)


async def fill_good_paper_history(repo, days=15, n=32):
    start = utcnow() - timedelta(days=days)
    await repo.set_kv("paper_wallet", {"cash_usd": 120, "start_usd": 107, "started_at": start.isoformat()})
    for i in range(n):
        win = i % 3 != 0                                   # 2/3 Gewinner
        p = Position(id=f"p{i}", mint=f"M{i}", symbol="X", status="closed", mode="paper",
                     opened_at=start + timedelta(hours=i), closed_at=start + timedelta(hours=i, minutes=30),
                     entry_price=1, qty=20, remaining_qty=0, size_usd=20, cost_usd=20,
                     realized_usd=24 if win else 17, stop_price=0.85)
        await repo.upsert_position(p)
    eq = 107.0
    for i in range(50):
        eq += 0.5 if i % 4 else -1.0
        await repo.record_equity(eq, eq, 0)


def good_settings(tmp_path, **kw):
    key = tmp_path / "wallet.json"
    write_keypair(key)
    base = dict(database_url=f"sqlite+aiosqlite:///{tmp_path / 'live.db'}", live_confirm=LIVE_CONFIRM_PHRASE,
                keypair_path=str(key), jupiter_api_key="dummy-key-for-tests", redis_url="")
    base.update(kw)
    s = load_settings(**base)
    s.live.enabled = True
    return s


# --- Schlüssel ---------------------------------------------------------------------------------
def test_keypair_repr_never_shows_secret(tmp_path):
    kp_raw = write_keypair(tmp_path / "k.json")
    kp = load_keypair(tmp_path / "k.json")
    assert str(kp.pubkey) == str(kp_raw.pubkey())
    secret_b58 = str(kp_raw)
    for text in (repr(kp), str(kp), f"{kp}"):
        assert secret_b58 not in text and str(list(bytes(kp_raw))[:8])[1:-1] not in text
        assert str(kp.pubkey)[:4] in text


def test_keypair_errors_do_not_leak_content(tmp_path):
    bad = tmp_path / "bad.json"
    bad.write_text('[1, 2, 3, "geheim-123"]')
    with pytest.raises(KeyLoadError) as e:
        load_keypair(bad)
    assert "geheim-123" not in str(e.value) and "64" in str(e.value)
    with pytest.raises(KeyLoadError):
        load_keypair(tmp_path / "fehlt.json")


# --- Live-Tor ----------------------------------------------------------------------------------
async def test_gate_fails_without_confirm_phrase_with_german_reason(tmp_path):
    db, repo = await make_repo(tmp_path)
    await fill_good_paper_history(repo)
    s = good_settings(tmp_path, live_confirm="ja klar")
    res = await LiveGate(s, repo).check()
    assert res.passed is False
    failed = {c.name: c.detail for c in res.checks if not c.ok}
    assert "Bestätigung" in failed and "LIVE_TRADING_CONFIRM" in failed["Bestätigung"]
    await db.close()


async def test_gate_fails_with_too_little_paper_history(tmp_path):
    db, repo = await make_repo(tmp_path)
    await fill_good_paper_history(repo, days=3, n=5)
    res = await LiveGate(good_settings(tmp_path), repo).check()
    failed = {c.name for c in res.checks if not c.ok}
    assert {"Paper-Dauer", "Paper-Trades"} <= failed and res.passed is False
    await db.close()


async def test_gate_checks_cover_spec(tmp_path):
    db, repo = await make_repo(tmp_path)
    await fill_good_paper_history(repo)
    res = await LiveGate(good_settings(tmp_path), repo).check()
    names = {c.name for c in res.checks}
    assert {"Config", "Bestätigung", "Paper-Dauer", "Paper-Trades", "Gewinn", "Profit-Faktor", "Drawdown",
            "Schlüssel", "Jupiter-API-Key", "Jupiter-Endpunkte"} <= names
    for name in ("Config", "Bestätigung", "Paper-Dauer", "Paper-Trades", "Gewinn", "Profit-Faktor", "Drawdown",
                 "Schlüssel", "Jupiter-API-Key"):
        assert next(c for c in res.checks if c.name == name).ok, name
    await db.close()


async def test_gate_rejects_unreadable_keypair(tmp_path):
    db, repo = await make_repo(tmp_path)
    await fill_good_paper_history(repo)
    s = good_settings(tmp_path)
    (tmp_path / "wallet.json").write_text("kaputt")
    res = await LiveGate(s, repo).check()
    assert not next(c for c in res.checks if c.name == "Schlüssel").ok and not res.passed
    await db.close()


async def test_gate_rejects_keypair_readable_by_others(tmp_path):
    # Eine Schlüsseldatei, die andere Benutzer lesen können, ist keine sichere Schlüsselverwaltung → Tor zu.
    db, repo = await make_repo(tmp_path)
    await fill_good_paper_history(repo)
    s = good_settings(tmp_path)
    os.chmod(tmp_path / "wallet.json", 0o644)
    res = await LiveGate(s, repo).check()
    check = next(c for c in res.checks if c.name == "Schlüssel")
    assert not check.ok and not res.passed
    assert "chmod 600" in check.detail
    await db.close()


# --- Broker-Auswahl --------------------------------------------------------------------------
async def test_orchestrator_stays_paper_while_gate_not_passed(tmp_path):
    from app.engine.orchestrator import Orchestrator
    from tests.fakes import FakeSources
    s = good_settings(tmp_path, live_confirm="")
    orch = Orchestrator(s, sources=FakeSources())
    await orch.setup()
    try:
        assert orch.broker.mode == "paper"
        assert orch.gate_result is not None and orch.gate_result.passed is False
        assert any(e["kind"] == "live_gate" for e in await orch.repo.risk_events())
    finally:
        await orch.shutdown()


async def test_gate_endpoint(tmp_path):
    from app.api.server import create_app
    from app.demo import DemoSources
    from app.engine.orchestrator import Orchestrator
    s = load_settings(database_url=f"sqlite+aiosqlite:///{tmp_path / 'g.db'}", api_token="t", redis_url="")
    orch = Orchestrator(s, sources=DemoSources(seed=1, seconds_per_step=None))
    await orch.setup()
    try:
        app = create_app(orch, manage_lifecycle=False)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
            body = (await c.get("/api/live/gate")).json()
        assert body["passed"] is False and any(ch["name"] == "Config" and not ch["ok"] for ch in body["checks"])
    finally:
        await orch.shutdown()


def test_gate_cli(tmp_path, capsys):
    from app.__main__ import main
    assert main(["gate", "--db", str(tmp_path / "g.db")]) == 0
    out = capsys.readouterr().out
    assert "Live-Tor" in out and "NICHT bestanden" in out and "LIVE_TRADING_CONFIRM" in out


# --- Live-Broker (simulierter Jupiter- und RPC-Server) -----------------------------------------
import base64  # noqa: E402

from app.engine.broker import BrokerError  # noqa: E402

USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
TOKEN = "Good1111111111111111111111111111111111111pump"
RPC_URL = "https://rpc.test"


def unsigned_tx_b64(pubkey):
    from solders.hash import Hash
    from solders.message import MessageV0
    from solders.signature import Signature
    from solders.system_program import TransferParams, transfer
    from solders.transaction import VersionedTransaction
    msg = MessageV0.try_compile(pubkey, [transfer(TransferParams(from_pubkey=pubkey, to_pubkey=pubkey, lamports=1))],
                                [], Hash.default())
    return base64.b64encode(bytes(VersionedTransaction.populate(msg, [Signature.default()]))).decode()


class FakeChain:
    """Antwortet wie Jupiter (/quote, /swap) und Solana-RPC; zählt Aufrufe."""

    def __init__(self, kp, out_tokens=17_800.0, status="confirmed", height_after=None):
        self.kp, self.out_tokens, self.status, self.height_after = kp, out_tokens, status, height_after
        self.tx_kind = "buy"
        self.quote_amounts: list[int] = []
        self.calls: list[str] = []
        self.sent: list[str] = []
        self.headers: list[dict] = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        if request.url.host == "api.jup.ag":
            self.headers.append(dict(request.headers))
            if request.url.path.endswith("/quote"):
                self.calls.append("quote")
                q = dict(request.url.params)
                self.quote_amounts.append(int(q["amount"]))
                buy = q["inputMint"] == USDC
                out = int(self.out_tokens * 1e6) if buy else int(int(q["amount"]) * 0.0012)
                return httpx.Response(200, json={"inputMint": q["inputMint"], "outputMint": q["outputMint"],
                                                 "inAmount": q["amount"], "outAmount": str(out),
                                                 "otherAmountThreshold": str(int(out * 0.97)), "swapMode": "ExactIn",
                                                 "slippageBps": int(q["slippageBps"]), "priceImpactPct": "0.001",
                                                 "routePlan": [{"swapInfo": {"ammKey": "A", "label": "Pump"}, "percent": 100}]})
            if request.url.path.endswith("/swap"):
                self.calls.append("swap")
                body = json.loads(request.content)
                assert body["userPublicKey"] == str(self.kp.pubkey) and body["quoteResponse"]["routePlan"]
                return httpx.Response(200, json={"swapTransaction": unsigned_tx_b64(self.kp.pubkey),
                                                 "lastValidBlockHeight": 1000, "prioritizationFeeLamports": 5000})
        body = json.loads(request.content)
        m, params = body["method"], body["params"]
        self.calls.append(m)
        res = None
        if m == "getAccountInfo":
            res = {"value": {"owner": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
                             "data": {"parsed": {"info": {"decimals": 6}}}}}
        elif m == "getTokenAccountsByOwner":
            mint = params[1]["mint"]
            ui = 500.0 if mint == USDC else 17_800.0
            res = {"value": [{"account": {"data": {"parsed": {"info": {"tokenAmount": {
                "uiAmount": ui, "amount": str(int(ui * 1e6)), "decimals": 6}}}}}}]}
        elif m == "sendTransaction":
            from solders.transaction import VersionedTransaction
            tx = VersionedTransaction.from_bytes(base64.b64decode(params[0]))
            self.sent.append(params[0])
            res = str(tx.signatures[0])
        elif m == "getSignatureStatuses":
            res = {"value": [None if self.status is None else
                             {"slot": 1, "confirmations": None, "err": None, "confirmationStatus": self.status}]}
        elif m == "getBlockHeight":
            res = self.height_after if self.height_after is not None else 900
        elif m == "getTransaction":
            pk = str(self.kp.pubkey)

            def bal(idx, mint, amount):
                return {"accountIndex": idx, "mint": mint, "owner": pk, "uiTokenAmount": {"amount": amount, "decimals": 6}}
            if self.tx_kind == "buy":
                meta = {"preBalances": [2_000_000_000], "postBalances": [1_997_955_000],
                        "preTokenBalances": [bal(1, USDC, "500000000")],
                        "postTokenBalances": [bal(1, USDC, "478600000"), bal(2, TOKEN, "17800000000")]}
            else:
                meta = {"preBalances": [2_000_000_000], "postBalances": [1_999_995_000],
                        "preTokenBalances": [bal(1, USDC, "478600000"), bal(2, TOKEN, "17800000000")],
                        "postTokenBalances": [bal(1, USDC, "499500000"), bal(2, TOKEN, "0")]}
            res = {"meta": {"err": None, "fee": 5000, **meta}}
        return httpx.Response(200, json={"jsonrpc": "2.0", "id": body["id"], "result": res})


def make_broker(tmp_path, chain, deployed=0.0):
    from app.data.http import AsyncHttp
    from app.data.jupiter import Jupiter
    from app.data.solana_rpc import SolanaRpc
    from app.engine.live_broker import LiveBroker

    async def nosleep(_):
        return None

    http = AsyncHttp(httpx.AsyncClient(transport=httpx.MockTransport(chain.handler)), host_interval={}, sleep=nosleep)
    s = load_settings(jupiter_api_key="test-key")

    async def deployed_usd():
        return deployed

    return LiveBroker(s, Jupiter(http, "test-key"), SolanaRpc(http, RPC_URL), chain.kp, eur_usd=lambda: 1.07,
                      sol_price=lambda: 60.0, deployed_usd=deployed_usd, sleep=nosleep)


def live_kp(tmp_path):
    write_keypair(tmp_path / "w.json")
    return load_keypair(tmp_path / "w.json")


async def test_live_broker_cash_is_capped(tmp_path):
    chain = FakeChain(live_kp(tmp_path))
    assert await make_broker(tmp_path, chain).cash_usd() == pytest.approx(107.0)        # 500 USDC, Deckel 100 €
    assert await make_broker(tmp_path, chain, deployed=60).cash_usd() == pytest.approx(47.0)


async def test_live_broker_refuses_quote_with_too_much_impact(tmp_path):
    from tests.factory import make_ctx
    chain = FakeChain(live_kp(tmp_path), out_tokens=15_000)     # 21,4 $ / 15.000 = +19 % über Marktpreis
    with pytest.raises(BrokerError) as e:
        await make_broker(tmp_path, chain).buy(TOKEN, 21.4, make_ctx(mint=TOKEN, price_usd=0.0012), "c1")
    assert "Impact" in str(e.value)
    assert "sendTransaction" not in chain.calls and "swap" not in chain.calls


async def test_live_broker_confirmed_buy_fills_from_balances(tmp_path):
    from tests.factory import make_ctx
    chain = FakeChain(live_kp(tmp_path))
    fill = await make_broker(tmp_path, chain).buy(TOKEN, 21.4, make_ctx(mint=TOKEN, price_usd=0.0012), "c2")
    assert fill.mode == "live" and fill.tx_sig and len(chain.sent) == 1
    assert fill.qty == pytest.approx(17_800)
    assert fill.usd_gross == pytest.approx(21.4)
    assert fill.rent_usd == pytest.approx((2_000_000_000 - 1_997_955_000 - 5000) / 1e9 * 60)
    assert fill.fees_usd >= 5000 / 1e9 * 60
    assert chain.headers and chain.headers[0].get("x-api-key") == "test-key"
    from solders.transaction import VersionedTransaction
    sent = VersionedTransaction.from_bytes(base64.b64decode(chain.sent[0]))
    assert str(sent.signatures[0]) == fill.tx_sig and sent.verify_with_results() == [True]


async def test_live_broker_retries_expired_then_fails(tmp_path):
    from tests.factory import make_ctx
    chain = FakeChain(live_kp(tmp_path), status=None, height_after=1001)   # nie bestätigt, Blockhash abgelaufen
    with pytest.raises(BrokerError) as e:
        await make_broker(tmp_path, chain).buy(TOKEN, 21.4, make_ctx(mint=TOKEN, price_usd=0.0012), "c3")
    assert "FAILED" in str(e.value)
    assert chain.calls.count("quote") == 3 and len(chain.sent) == 3                  # jedes Mal frische Quote


async def test_live_broker_sell_all_uses_onchain_balance(tmp_path):
    from tests.factory import make_ctx
    chain = FakeChain(live_kp(tmp_path))
    pos = Position(id="p", mint=TOKEN, symbol="G", status="open", mode="live", opened_at=utcnow(), entry_price=0.0012,
                   qty=17_800, remaining_qty=17_800, size_usd=21.4, cost_usd=21.5, stop_price=0.001)
    broker = make_broker(tmp_path, chain)
    chain.tx_kind = "sell"
    fill = await broker.sell(pos, 1.0, make_ctx(mint=TOKEN, price_usd=0.0012), "Test", "s1")
    assert "quote" in chain.calls and fill.side == "sell" and fill.qty == pytest.approx(17_800)
    assert chain.quote_amounts[-1] == 17_800_000_000                 # komplette On-Chain-Menge verkauft
    assert fill.usd_net == pytest.approx(20.9 - 5000 / 1e9 * 60) and fill.mode == "live"


async def test_orchestrator_goes_live_only_when_gate_passes(tmp_path):
    from app.engine.orchestrator import Orchestrator
    from tests.fakes import FakeSources
    db, repo = await make_repo(tmp_path)
    await fill_good_paper_history(repo)
    await db.close()
    s = good_settings(tmp_path)
    src = FakeSources()
    src.http = None
    orch = Orchestrator(s, sources=src)
    await orch.setup()
    try:
        assert orch.gate_result.passed is True
        assert orch.broker.mode == "live"
        assert orch.start_state["start_usd"] == pytest.approx(s.live.max_capital_eur * orch.market.state.eur_usd)
        assert any(e["kind"] == "live_mode" for e in await orch.repo.risk_events())
        assert "***" in repr(orch.broker.kp)
    finally:
        await orch.shutdown()


async def test_live_cap_shrinks_after_realized_loss_even_with_more_usdc_in_wallet(tmp_path):
    """Liegt mehr USDC im Wallet als der Deckel, darf ein Verlust nicht „unsichtbar" werden –
    sonst sieht die Risk-Engine ihn nie und der Not-Aus greift nicht."""
    from app.engine.orchestrator import Orchestrator
    from tests.fakes import FakeSources
    db, repo = await make_repo(tmp_path)
    await fill_good_paper_history(repo)
    await db.close()
    s = good_settings(tmp_path)
    src = FakeSources()
    src.http = None
    orch = Orchestrator(s, sources=src)
    await orch.setup()
    try:
        class Wallet:                                   # 500 USDC – deutlich mehr als der Deckel
            async def get_token_balance(self, owner, mint):
                return 500.0
        orch.broker.rpc = Wallet()
        cap_usd = s.live.max_capital_eur * (orch.market.state.eur_usd or s.eur_usd_fallback)
        assert await orch.broker.cash_usd() == pytest.approx(cap_usd)
        lost = Position(id="L1", mint="M", symbol="X", status="closed", mode="live", opened_at=utcnow(),
                        closed_at=utcnow(), entry_price=1, qty=20, remaining_qty=0, size_usd=21.4, cost_usd=21.5,
                        realized_usd=15.0, stop_price=0.85)
        await orch.repo.upsert_position(lost)
        assert await orch.broker.cash_usd() == pytest.approx(cap_usd - 6.5)
        equity, _, _ = await orch.positions.equity()
        assert equity == pytest.approx(orch.start_state["start_usd"] - 6.5, abs=0.01)
    finally:
        await orch.shutdown()
