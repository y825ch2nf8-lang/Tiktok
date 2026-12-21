import json

import httpx

from app.data.http import AsyncHttp
from app.data.dexscreener import DexScreener
from app.data.geckoterminal import GeckoTerminal
from app.data.rugcheck import RugCheck
from app.data.solana_rpc import SolanaRpc, RpcError


async def _nosleep(_s):
    return None


def make_http(handler, **kw):
    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    return AsyncHttp(client=client, sleep=_nosleep, host_interval={}, **kw)


async def test_http_retries_after_429_and_widens_interval():
    calls = {"n": 0}

    def handler(req):
        calls["n"] += 1
        if calls["n"] == 1:
            return httpx.Response(429)
        return httpx.Response(200, json={"ok": True})

    http = make_http(handler)
    assert await http.get_json("https://api.example.com/x") == {"ok": True}
    assert calls["n"] == 2
    assert http.interval["api.example.com"] >= 1.0
    assert http.stats["api.example.com"]["ok"] == 1


async def test_http_404_returns_none_and_counts_error():
    http = make_http(lambda req: httpx.Response(404))
    assert await http.get_json("https://api.example.com/missing") is None
    assert http.stats["api.example.com"]["errors"] == 1


async def test_http_gives_up_after_max_attempts_on_500():
    http = make_http(lambda req: httpx.Response(503), max_attempts=3)
    assert await http.get_json("https://api.example.com/down") is None
    assert "503" in http.stats["api.example.com"]["last_error"]


async def test_http_cache_hit_avoids_second_request():
    calls = {"n": 0}

    def handler(req):
        calls["n"] += 1
        return httpx.Response(200, json=[1])

    http = make_http(handler, cache_ttl=60)
    await http.get_json("https://api.example.com/c")
    await http.get_json("https://api.example.com/c")
    assert calls["n"] == 1


async def test_gt_new_pools_flattened(fx):
    data = fx("gt_new_pools.json")
    http = make_http(lambda req: httpx.Response(200, json=data))
    pools = await GeckoTerminal(http).new_pools(1)
    assert len(pools) == 4
    p = pools[0]
    assert p["dex_id"] == "pump-fun"
    assert p["pool"] == "CNRsbrgE3CuBSnxup7cxzCWeknvFnyj3SvAbSmjcALD5"
    assert not p["base_mint"].startswith("solana_")
    assert p["created_at"].year == 2026
    assert p["liquidity_usd"] > 0
    assert set(p["txns"]["h1"]) >= {"buys", "sells"}


async def test_gt_ohlcv_sorted_ascending(fx):
    data = fx("gt_ohlcv.json")
    seen = {}

    def handler(req):
        seen["url"] = str(req.url)
        return httpx.Response(200, json=data)

    candles = await GeckoTerminal(make_http(handler)).ohlcv("POOL", "minute", 5, limit=5)
    assert [c.ts for c in candles] == sorted(c.ts for c in candles)
    assert len(candles) == 5 and candles[0].c > 0
    assert "aggregate=5" in seen["url"] and "/ohlcv/minute" in seen["url"]


async def test_gt_trades_parsed(fx):
    data = fx("gt_trades.json")
    trades = await GeckoTerminal(make_http(lambda r: httpx.Response(200, json=data))).trades("POOL")
    assert len(trades) == 60
    assert {t.kind for t in trades} <= {"buy", "sell"}
    assert all(isinstance(t.usd, float) for t in trades)
    assert trades[0].wallet


async def test_dexscreener_pair_and_tokens(fx):
    pair = fx("ds_pair.json")

    def handler(req):
        if "/latest/dex/pairs/" in str(req.url):
            return httpx.Response(200, json=pair)
        return httpx.Response(200, json=pair["pairs"])

    ds = DexScreener(make_http(handler))
    p = await ds.pair("DaySeGogV8NiJb8f715eVsXjCenp6RjyE5R7vGZd6Sct")
    assert p["dexId"] == "pumpswap"
    out = await ds.tokens(["a"] * 31)  # 2 Blöcke à 30
    assert len(out) == 2


async def test_rugcheck_report(fx):
    rep = fx("rugcheck_report.json")
    rc = RugCheck(make_http(lambda r: httpx.Response(200, json=rep)))
    out = await rc.report("ZBeU8aubtPCgCPBxt31LiwfgboFdtpsBN7PKGwJpump")
    assert out["mintAuthority"] is None and out["totalHolders"] == 2534


async def test_rpc_get_mint_info_and_error():
    def handler(req):
        body = json.loads(req.content)
        if body["method"] == "getAccountInfo":
            return httpx.Response(200, json={"jsonrpc": "2.0", "id": body["id"], "result": {"value": {
                "owner": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
                "data": {"parsed": {"type": "mint", "info": {"mintAuthority": None, "freezeAuthority": "Frz1",
                                                             "decimals": 6, "supply": "1000"}}}}}})
        return httpx.Response(200, json={"jsonrpc": "2.0", "id": body["id"],
                                         "error": {"code": -32602, "message": "bad"}})

    rpc = SolanaRpc(make_http(handler), "https://rpc.example.com")
    info = await rpc.get_mint_info("MINT")
    assert info["freezeAuthority"] == "Frz1" and info["mintAuthority"] is None
    assert info["program"] == "spl-token"
    try:
        await rpc.call("getFoo", [])
        assert False, "RpcError erwartet"
    except RpcError as e:
        assert "bad" in str(e)
