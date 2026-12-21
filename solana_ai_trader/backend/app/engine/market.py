"""Marktüberblick: SOL, BTC (cbBTC), EUR/USD (EURC), Trend-Coins, Breite, Narrative und Markt-Regime."""
from __future__ import annotations

import logging

from pydantic import BaseModel, Field

from app.agents import indicators as ind
from app.agents.base import RegimeState
from app.agents.regime import RegimeDetector
from app.agents.trend_radar import narrative_heat
from app.core.models import utcnow
from app.core.settings import Settings
from app.data.dexscreener import best_pair

log = logging.getLogger(__name__)
SOL = "So11111111111111111111111111111111111111112"
CBBTC = "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij"
EURC = "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr"


class MarketState(BaseModel):
    sol_price: float = 0.0
    sol_change_24h: float | None = None
    sol_volume_24h: float | None = None
    sol_vol_daily_pct: float | None = None
    btc_price: float = 0.0
    btc_change_24h: float | None = None
    eur_usd: float = 1.07
    breadth: float | None = None
    regime: RegimeState = RegimeState()
    trending: list[dict] = []
    narratives: dict[str, float] = {}
    sol_candles: list[dict] = []
    updated_at: str = Field(default_factory=lambda: utcnow().isoformat())


class MarketService:
    def __init__(self, settings: Settings, sources):
        self.s, self.src = settings, sources
        self.detector = RegimeDetector(settings)
        self.state = MarketState(eur_usd=settings.eur_usd_fallback)

    async def refresh(self) -> MarketState:
        st = MarketState(eur_usd=self.state.eur_usd or self.s.eur_usd_fallback)
        sol_c, btc_c = [], []
        try:
            pairs = await self.src.dex.tokens([SOL, CBBTC, EURC], ttl=60)
        except Exception as e:
            log.warning("Marktdaten DexScreener: %s", e)
            pairs = []
        sol_p, btc_p, eur_p = best_pair(pairs, SOL), best_pair(pairs, CBBTC), best_pair(pairs, EURC)
        if sol_p:
            st.sol_price = float(sol_p.get("priceUsd") or 0)
            st.sol_volume_24h = float((sol_p.get("volume") or {}).get("h24") or 0)
            sol_c = await self._candles(sol_p["pairAddress"])
        if btc_p:
            st.btc_price = float(btc_p.get("priceUsd") or 0)
            btc_c = await self._candles(btc_p["pairAddress"])
        if eur_p and float(eur_p.get("priceUsd") or 0) > 0.5:
            st.eur_usd = float(eur_p["priceUsd"])
        trending = []
        try:
            for dur in self.s.scanner.trending_durations[-1:]:
                trending = await self.src.gt.trending(dur, 1)
        except Exception as e:
            log.warning("Trend-Liste: %s", e)
        memes = [p for p in trending if p.get("dex_id") in self.s.scanner.graduated_dexes]
        if memes:
            st.breadth = sum(1 for p in memes if (p.get("price_change") or {}).get("h1", 0) > 0) / len(memes)
        st.trending = [{"symbol": p.get("symbol"), "mint": p.get("base_mint"), "pool": p.get("pool"),
                        "h1": (p.get("price_change") or {}).get("h1"), "h24": (p.get("price_change") or {}).get("h24"),
                        "liquidity_usd": p.get("liquidity_usd"), "volume_h24": (p.get("volume") or {}).get("h24"),
                        "dex_id": p.get("dex_id")} for p in trending[:20]]
        st.narratives = narrative_heat([p.get("name") or "" for p in trending], [p.get("symbol") or "" for p in trending])
        st.regime = self.detector.evaluate(sol_c, btc_c, st.breadth)
        st.sol_change_24h = st.regime.metrics.get("sol_change_24h")
        st.btc_change_24h = st.regime.metrics.get("btc_change_24h")
        st.sol_vol_daily_pct = st.regime.metrics.get("sol_vol_daily_pct")
        st.sol_candles = [{"ts": c.ts, "c": c.c} for c in sol_c[-48:]]
        self.state = st
        return st

    async def _candles(self, pool: str):
        try:
            return await self.src.gt.ohlcv(pool, "hour", 1, 48, ttl=600)
        except Exception as e:
            log.warning("Stundenkerzen %s: %s", pool, e)
            return []
