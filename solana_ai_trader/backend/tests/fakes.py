"""Test-Doubles für Datenquellen – gleiche Methoden wie die echten Clients, Daten aus Fixtures."""
from __future__ import annotations

from app.data.geckoterminal import GeckoTerminal, flatten_pool
from tests.conftest import load_fixture


class FakeDex:
    def __init__(self, pairs=None, fail=False):
        self.pairs = pairs if pairs is not None else load_fixture("ds_pair.json")["pairs"]
        self.fail = fail

    async def tokens(self, addresses, ttl=10):
        if self.fail:
            return []
        return [p for p in self.pairs if p["baseToken"]["address"] in addresses]

    async def pair(self, addr, ttl=10):
        return next((p for p in self.pairs if p["pairAddress"] == addr), None)

    async def profiles_latest(self):
        return []

    async def boosts_latest(self):
        return []

    async def takeovers_latest(self):
        return []


class FakeGT:
    def __init__(self, fail_trades=False, fail_ohlcv=False, new_pools=None, trending=None):
        self.fail_trades, self.fail_ohlcv = fail_trades, fail_ohlcv
        self._new = new_pools
        self._trending = trending or []
        self.calls = []

    async def ohlcv(self, pool, timeframe="minute", aggregate=5, limit=100, before=None, ttl=30):
        self.calls.append(("ohlcv", aggregate))
        if self.fail_ohlcv:
            return []
        import httpx
        from app.data.http import AsyncHttp
        data = load_fixture("gt_ohlcv.json")

        async def nosleep(_):
            return None
        http = AsyncHttp(httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(200, json=data))),
                         host_interval={}, sleep=nosleep)
        return await GeckoTerminal(http).ohlcv(pool, timeframe, aggregate, limit)

    async def trades(self, pool, min_usd=0, ttl=20):
        if self.fail_trades:
            return []
        import httpx
        from app.data.http import AsyncHttp
        data = load_fixture("gt_trades.json")

        async def nosleep(_):
            return None
        http = AsyncHttp(httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(200, json=data))),
                         host_interval={}, sleep=nosleep)
        return await GeckoTerminal(http).trades(pool)

    async def new_pools(self, page=1):
        if self._new is not None:
            return self._new if page == 1 else []
        d = load_fixture("gt_new_pools.json")
        inc = {i["id"]: i for i in d.get("included") or []}
        return [flatten_pool(p, inc) for p in d["data"]] if page == 1 else []

    async def trending(self, duration="1h", page=1):
        return self._trending if page == 1 else []

    async def pool(self, pool):
        return None

    async def token_prices(self, mints):
        return {}


class FakeRug:
    def __init__(self, report="fixture"):
        self._r = load_fixture("rugcheck_report.json") if report == "fixture" else report

    async def report(self, mint):
        return self._r


class FakeRpc:
    def __init__(self, info=None, fail=True):
        self.info, self.fail = info, fail

    async def get_mint_info(self, mint):
        if self.fail:
            from app.data.solana_rpc import RpcError
            raise RpcError("gesperrt")
        return self.info


class FakeSources:
    def __init__(self, dex=None, gt=None, rugcheck=None, rpc=None):
        self.dex = dex or FakeDex()
        self.gt = gt or FakeGT()
        self.rugcheck = rugcheck if rugcheck is not None else FakeRug()
        self.rpc = rpc or FakeRpc()
