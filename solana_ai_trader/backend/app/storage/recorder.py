"""Recorder: speichert ab Tag 1 Marktdaten jedes beobachteten Tokens – Grundlage für Backtests."""
from __future__ import annotations

from app.core.models import Snapshot, TokenContext, utcnow


class Recorder:
    def __init__(self, repo):
        self.repo = repo

    async def record(self, ctx: TokenContext, top10_pct: float | None = None) -> None:
        if ctx.price_usd <= 0:
            return
        await self.repo.add_snapshot(ctx.mint, Snapshot(
            ts=utcnow(), price_usd=ctx.price_usd, liquidity_usd=ctx.liquidity_usd, volume_h1=ctx.vol("h1"),
            buys_h1=ctx.tx("h1", "buys"), sells_h1=ctx.tx("h1", "sells"), top10_pct=top10_pct))
