"""DexScreener (öffentlich, ohne Key). Doku: https://docs.dexscreener.com/api/reference"""
from __future__ import annotations

from typing import Any

BASE = "https://api.dexscreener.com"


class DexScreener:
    def __init__(self, http, chain: str = "solana"):
        self.http, self.chain = http, chain

    async def _list(self, path: str, ttl: float = 60) -> list[dict]:
        d = await self.http.get_json(f"{BASE}/{path}", ttl=ttl)
        return d if isinstance(d, list) else []

    async def profiles_latest(self) -> list[dict]:
        return [x for x in await self._list("token-profiles/latest/v1") if x.get("chainId") == self.chain]

    async def boosts_latest(self) -> list[dict]:
        return [x for x in await self._list("token-boosts/latest/v1") if x.get("chainId") == self.chain]

    async def takeovers_latest(self) -> list[dict]:
        return [x for x in await self._list("community-takeovers/latest/v1") if x.get("chainId") == self.chain]

    async def tokens(self, addresses: list[str], ttl: float = 10) -> list[dict]:
        """Alle Pairs zu Token-Adressen (max. 30 pro Anfrage)."""
        out: list[dict] = []
        addrs = list(addresses)
        for i in range(0, len(addrs), 30):
            chunk = ",".join(addrs[i:i + 30])
            out.extend(await self._list(f"tokens/v1/{self.chain}/{chunk}", ttl=ttl))
        return out

    async def pair(self, pair_address: str, ttl: float = 10) -> dict[str, Any] | None:
        d = await self.http.get_json(f"{BASE}/latest/dex/pairs/{self.chain}/{pair_address}", ttl=ttl)
        if not isinstance(d, dict):
            return None
        pairs = d.get("pairs") or ([d["pair"]] if d.get("pair") else [])
        return pairs[0] if pairs else None


def best_pair(pairs: list[dict], mint: str) -> dict | None:
    """Liquidester Pool, in dem `mint` das Basis-Token ist."""
    own = [p for p in pairs if str((p.get("baseToken") or {}).get("address", "")) == mint]
    if not own:
        return None
    return max(own, key=lambda p: ((p.get("liquidity") or {}).get("usd") or 0))
