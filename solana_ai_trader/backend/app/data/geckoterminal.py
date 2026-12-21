"""GeckoTerminal (öffentlich, ohne Key, ~30 Anfragen/min). Doku: https://www.geckoterminal.com/dex-api"""
from __future__ import annotations

from datetime import datetime
from typing import Any

from app.core.models import Candle, Trade

BASE = "https://api.geckoterminal.com/api/v2"


def _f(x: Any) -> float | None:
    try:
        return float(x) if x is not None else None
    except (TypeError, ValueError):
        return None


def _id(rel: dict | None) -> str:
    raw = ((rel or {}).get("data") or {}).get("id") or ""
    return raw.split("_", 1)[1] if raw.startswith("solana_") else raw


def _dt(s: str | None) -> datetime | None:
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        return None


def flatten_pool(p: dict, included: dict[str, dict] | None = None) -> dict[str, Any]:
    a = p.get("attributes") or {}
    rel = p.get("relationships") or {}
    base_mint = _id(rel.get("base_token"))
    tok = (included or {}).get(f"solana_{base_mint}", {}).get("attributes", {})
    tx = a.get("transactions") or {}
    return {
        "pool": a.get("address"),
        "name": a.get("name") or "",
        "symbol": tok.get("symbol") or (a.get("name") or "").split(" / ")[0],
        "dex_id": _id(rel.get("dex")),
        "base_mint": base_mint,
        "quote_mint": _id(rel.get("quote_token")),
        "created_at": _dt(a.get("pool_created_at")),
        "price_usd": _f(a.get("base_token_price_usd")),
        "liquidity_usd": _f(a.get("reserve_in_usd")) or 0.0,
        "fdv_usd": _f(a.get("fdv_usd")),
        "volume": {k: _f(v) or 0.0 for k, v in (a.get("volume_usd") or {}).items()},
        "price_change": {k: _f(v) or 0.0 for k, v in (a.get("price_change_percentage") or {}).items()},
        "txns": {k: {"buys": int(v.get("buys") or 0), "sells": int(v.get("sells") or 0),
                     "buyers": int(v.get("buyers") or 0), "sellers": int(v.get("sellers") or 0)}
                 for k, v in tx.items() if isinstance(v, dict)},
        "source": "geckoterminal",
    }


class GeckoTerminal:
    def __init__(self, http, network: str = "solana"):
        self.http, self.net = http, network

    async def _pools(self, path: str, ttl: float) -> list[dict]:
        d = await self.http.get_json(f"{BASE}/{path}", ttl=ttl)
        if not isinstance(d, dict):
            return []
        inc = {i.get("id"): i for i in d.get("included") or []}
        return [flatten_pool(p, inc) for p in d.get("data") or []]

    async def new_pools(self, page: int = 1) -> list[dict]:
        return await self._pools(f"networks/{self.net}/new_pools?page={page}&include=base_token,dex", ttl=20)

    async def trending(self, duration: str = "1h", page: int = 1) -> list[dict]:
        return await self._pools(
            f"networks/{self.net}/trending_pools?page={page}&duration={duration}&include=base_token,dex", ttl=120)

    async def pool(self, pool: str) -> dict | None:
        out = await self._pools(f"networks/{self.net}/pools/{pool}?include=base_token,dex", ttl=20)
        return out[0] if out else None

    async def ohlcv(self, pool: str, timeframe: str = "minute", aggregate: int = 5, limit: int = 100,
                    before: int | None = None, ttl: float = 30) -> list[Candle]:
        q = f"aggregate={aggregate}&limit={limit}&currency=usd"
        if before:
            q += f"&before_timestamp={before}"
        d = await self.http.get_json(f"{BASE}/networks/{self.net}/pools/{pool}/ohlcv/{timeframe}?{q}", ttl=ttl)
        try:
            rows = d["data"]["attributes"]["ohlcv_list"]
        except (TypeError, KeyError):
            return []
        out = []
        for r in rows:
            try:
                out.append(Candle(ts=int(r[0]), o=float(r[1]), h=float(r[2]), l=float(r[3]), c=float(r[4]),
                                  v=float(r[5] or 0)))
            except (TypeError, ValueError, IndexError):
                continue
        return sorted(out, key=lambda c: c.ts)

    async def trades(self, pool: str, min_usd: float = 0, ttl: float = 20) -> list[Trade]:
        q = f"?trade_volume_in_usd_greater_than={min_usd:g}" if min_usd else ""
        d = await self.http.get_json(f"{BASE}/networks/{self.net}/pools/{pool}/trades{q}", ttl=ttl)
        out = []
        for t in (d or {}).get("data") or [] if isinstance(d, dict) else []:
            a = t.get("attributes") or {}
            if a.get("is_anomalous"):
                continue
            ts = _dt(a.get("block_timestamp"))
            kind = a.get("kind")
            if ts is None or kind not in ("buy", "sell"):
                continue
            out.append(Trade(ts=ts, wallet=a.get("tx_from_address") or "", kind=kind,
                             usd=_f(a.get("volume_in_usd")) or 0.0,
                             price_usd=_f(a.get("price_to_in_usd") if kind == "buy" else a.get("price_from_in_usd")),
                             tx=a.get("tx_hash") or ""))
        return out

    async def token_prices(self, mints: list[str]) -> dict[str, float]:
        d = await self.http.get_json(f"{BASE}/simple/networks/{self.net}/token_price/{','.join(mints)}", ttl=60)
        try:
            raw = d["data"]["attributes"]["token_prices"]
        except (TypeError, KeyError):
            return {}
        return {k: float(v) for k, v in raw.items() if v is not None}
