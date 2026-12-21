"""Sperren gegen doppelte Trades: lokal (asyncio) oder über Redis (SET NX EX)."""
from __future__ import annotations


class LocalLocks:
    def __init__(self):
        self._held: set[str] = set()

    async def acquire(self, key: str, ttl: int = 120) -> bool:
        if key in self._held:
            return False
        self._held.add(key)
        return True

    async def release(self, key: str) -> None:
        self._held.discard(key)

    async def close(self) -> None:
        return None


class RedisLocks:
    def __init__(self, url: str):
        import redis.asyncio as aioredis
        self.r = aioredis.from_url(url, decode_responses=True)

    async def acquire(self, key: str, ttl: int = 120) -> bool:
        return bool(await self.r.set(f"solana_ai_trader:lock:{key}", "1", nx=True, ex=ttl))

    async def release(self, key: str) -> None:
        await self.r.delete(f"solana_ai_trader:lock:{key}")

    async def close(self) -> None:
        await self.r.aclose()
