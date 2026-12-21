"""Collector: baut aus allen Quellen einen TokenContext. Fehler einer Quelle werden vermerkt, nie geworfen."""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable

from app.core.models import SourceStatus, Snapshot, TokenContext, utcnow
from app.data.dexscreener import best_pair

log = logging.getLogger(__name__)
SOL_MINT = "So11111111111111111111111111111111111111112"

HistoryProvider = Callable[[str], Awaitable[list[Snapshot]]]


def _f(x: Any, default: float = 0.0) -> float:
    try:
        return float(x) if x is not None else default
    except (TypeError, ValueError):
        return default


class Collector:
    def __init__(self, sources, settings, history: HistoryProvider | None = None,
                 sol_price: Callable[[], float] | None = None):
        self.src, self.settings, self.history, self.sol_price = sources, settings, history, sol_price

    async def build(self, mint: str, pool: str | None = None, depth: str = "full",
                    found_via: list[str] | None = None) -> TokenContext:
        ctx = TokenContext(mint=mint, pool=pool, depth=depth, found_via=sorted(found_via or []))
        await self._dexscreener(ctx)
        if depth == "monitor":
            await self._ohlcv(ctx, only=("5m",))
        if depth == "full":
            await asyncio.gather(self._ohlcv(ctx), self._trades(ctx), self._rugcheck(ctx), self._onchain(ctx))
            if self.history:
                try:
                    ctx.history = await self.history(mint)
                except Exception as e:  # Historie ist optional
                    log.debug("Historie für %s nicht ladbar: %s", mint, e)
        if not ctx.sol_price_usd and self.sol_price:
            ctx.sol_price_usd = self.sol_price() or 0.0
        return ctx

    async def _guard(self, ctx: TokenContext, name: str, coro) -> Any:
        try:
            res = await coro
        except Exception as e:
            ctx.sources[name] = SourceStatus(ok=False, error=f"{type(e).__name__}: {e}"[:200])
            return None
        ok = bool(res)
        ctx.sources[name] = SourceStatus(ok=ok, error=None if ok else "keine Daten")
        return res

    async def _dexscreener(self, ctx: TokenContext) -> None:
        pairs = await self._guard(ctx, "dexscreener", self.src.dex.tokens([ctx.mint]))
        p = best_pair(pairs or [], ctx.mint)
        if ctx.pool and pairs:
            p = next((x for x in pairs if x.get("pairAddress") == ctx.pool), p)
        if not p:
            ctx.sources["dexscreener"] = SourceStatus(ok=False, error="kein Pool gefunden")
            return
        ctx.sources["dexscreener"] = SourceStatus(ok=True)
        base = p.get("baseToken") or {}
        info = p.get("info") or {}
        ctx.symbol = base.get("symbol") or ctx.symbol
        ctx.name = base.get("name") or ctx.name
        ctx.pool = p.get("pairAddress") or ctx.pool
        ctx.dex_id = p.get("dexId")
        ctx.quote_mint = (p.get("quoteToken") or {}).get("address")
        ctx.price_usd = _f(p.get("priceUsd"))
        liq = (p.get("liquidity") or {}).get("usd")
        ctx.liquidity_usd, ctx.liquidity_reported = _f(liq), liq is not None
        ctx.fdv_usd = _f(p.get("fdv"), None) if p.get("fdv") is not None else None
        ctx.volume = {k: _f(v) for k, v in (p.get("volume") or {}).items()}
        ctx.txns = {k: {"buys": int(v.get("buys") or 0), "sells": int(v.get("sells") or 0)}
                    for k, v in (p.get("txns") or {}).items() if isinstance(v, dict)}
        ctx.price_change = {k: _f(v) for k, v in (p.get("priceChange") or {}).items()}
        created = p.get("pairCreatedAt")
        if created:
            ctx.created_at = datetime.fromtimestamp(int(created) / 1000, tz=timezone.utc)
            ctx.age_min = max(0.0, (utcnow() - ctx.created_at).total_seconds() / 60)
        ctx.socials = list(info.get("socials") or [])
        ctx.websites = list(info.get("websites") or [])
        ctx.has_profile = bool(info)
        ctx.boosts = _f((p.get("boosts") or {}).get("active"))
        ctx.takeover = "takeover" in ctx.found_via
        native = _f(p.get("priceNative"))
        if ctx.quote_mint == SOL_MINT and native > 0 and ctx.price_usd > 0:
            ctx.sol_price_usd = ctx.price_usd / native

    async def _ohlcv(self, ctx: TokenContext, only: tuple[str, ...] = ("1m", "5m", "15m")) -> None:
        if not ctx.pool:
            for k in only:
                ctx.sources[f"ohlcv_{k}"] = SourceStatus(ok=False, error="kein Pool")
            return
        for key, agg, limit in (("1m", 1, 120), ("5m", 5, 144), ("15m", 15, 96)):
            if key not in only:
                continue
            ctx.candles[key] = await self._guard(ctx, f"ohlcv_{key}",
                                                 self.src.gt.ohlcv(ctx.pool, "minute", agg, limit)) or []

    async def _trades(self, ctx: TokenContext) -> None:
        if not ctx.pool:
            ctx.sources["trades"] = SourceStatus(ok=False, error="kein Pool")
            return
        ctx.trades = await self._guard(ctx, "trades", self.src.gt.trades(ctx.pool)) or []

    async def _rugcheck(self, ctx: TokenContext) -> None:
        ctx.rugcheck = await self._guard(ctx, "rugcheck", self.src.rugcheck.report(ctx.mint))

    async def _onchain(self, ctx: TokenContext) -> None:
        ctx.onchain_mint = await self._guard(ctx, "solana_rpc", self.src.rpc.get_mint_info(ctx.mint))
