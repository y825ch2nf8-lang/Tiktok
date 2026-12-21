"""Async-HTTP mit Rate-Limit pro Host, Retries, kurzem Cache und Statistik pro Datenquelle."""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any, Awaitable, Callable
from urllib.parse import urlparse

import httpx

log = logging.getLogger(__name__)

# Mindestabstand zwischen zwei Anfragen an denselben Host (Sekunden)
DEFAULT_HOST_INTERVAL = {
    "api.geckoterminal.com": 2.1,   # ~30 Anfragen/min ohne Key
    "api.dexscreener.com": 0.25,
    "api.rugcheck.xyz": 0.5,
    "api.telegram.org": 0.1,
}
MAX_INTERVAL = 15.0


class AsyncHttp:
    def __init__(self, client: httpx.AsyncClient | None = None, host_interval: dict[str, float] | None = None,
                 cache_ttl: float = 30, max_attempts: int = 5, timeout: float = 20,
                 sleep: Callable[[float], Awaitable[None]] = asyncio.sleep):
        self.client = client or httpx.AsyncClient(timeout=timeout, headers={
            "Accept": "application/json", "User-Agent": "solana-ai-trader/0.1"})
        self.base_interval = dict(DEFAULT_HOST_INTERVAL if host_interval is None else host_interval)
        self.interval = dict(self.base_interval)
        self.cache_ttl, self.max_attempts, self.sleep = cache_ttl, max_attempts, sleep
        self._last: dict[str, float] = {}
        self._locks: dict[str, asyncio.Lock] = {}
        self._cache: dict[str, tuple[float, Any]] = {}
        self.stats: dict[str, dict[str, Any]] = {}

    def _stat(self, host: str) -> dict[str, Any]:
        return self.stats.setdefault(host, {"ok": 0, "errors": 0, "last_error": None, "last_ok": None})

    async def _throttle(self, host: str) -> None:
        wait = self.interval.get(host, 0.0) - (time.monotonic() - self._last.get(host, 0.0))
        if wait > 0:
            await self.sleep(wait)
        self._last[host] = time.monotonic()

    async def get_json(self, url: str, ttl: float | None = None, headers: dict | None = None) -> Any:
        ttl = self.cache_ttl if ttl is None else ttl
        hit = self._cache.get(url)
        if hit and ttl > 0 and time.monotonic() - hit[0] < ttl:
            return hit[1]
        data = await self._request("GET", url, headers=headers)
        if data is not None and ttl > 0:
            self._cache[url] = (time.monotonic(), data)
            if len(self._cache) > 5000:
                self._cache.clear()
        return data

    async def post_json(self, url: str, body: Any, headers: dict | None = None) -> Any:
        return await self._request("POST", url, json=body, headers=headers)

    async def _request(self, method: str, url: str, json: Any = None, headers: dict | None = None) -> Any:
        host = urlparse(url).hostname or ""
        st = self._stat(host)
        base = self.base_interval.get(host, 0.0)
        lock = self._locks.setdefault(host, asyncio.Lock())
        async with lock:
            for attempt in range(self.max_attempts):
                await self._throttle(host)
                try:
                    r = await self.client.request(method, url, json=json, headers=headers)
                except httpx.HTTPError as e:
                    st["last_error"] = f"{type(e).__name__}: {e}"[:200]
                    await self.sleep(min(1 + 2 * attempt, 10))
                    continue
                if r.status_code == 429:
                    self.interval[host] = min(max(self.interval.get(host, base), 1.0) * 1.6, MAX_INTERVAL)
                    st["last_error"] = "429 rate limit"
                    log.info("Rate-Limit %s – Abstand %.1f s", host, self.interval[host])
                    continue
                if r.status_code >= 500:
                    st["last_error"] = f"{r.status_code} server error"
                    await self.sleep(min(1 + 2 * attempt, 10))
                    continue
                if r.status_code >= 400:
                    st["errors"] += 1
                    st["last_error"] = f"{r.status_code} {r.reason_phrase}"
                    return None
                self.interval[host] = max(base, self.interval.get(host, base) * 0.9)
                try:
                    data = r.json()
                except ValueError:
                    st["errors"] += 1
                    st["last_error"] = "kein JSON"
                    return None
                st["ok"] += 1
                st["last_ok"] = time.time()
                return data
        st["errors"] += 1
        log.warning("Aufgegeben nach %d Versuchen: %s (%s)", self.max_attempts, host, st["last_error"])
        return None

    async def aclose(self) -> None:
        await self.client.aclose()
