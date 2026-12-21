"""Datenquellen für Backtests: eigener Recorder (maßgeblich), GeckoTerminal-Kerzen, Demo-Markt.

Ehrlicher Hinweis: Sicherheits- und Wallet-Daten gibt es historisch nicht. GeckoTerminal-Kerzen enthalten nur
Coins, die noch existieren (Survivorship-Bias) – Ergebnisse darauf sind zu optimistisch.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import timezone

from app.core.models import Candle

log = logging.getLogger(__name__)
STEP = 300


@dataclass
class TokenSeries:
    mint: str
    candles_5m: list[Candle]
    liquidity: list[float] | float = 0.0
    security: dict | None = None
    symbol: str = ""
    dex_id: str | None = None
    source: str = field(default="")

    def __post_init__(self) -> None:
        self.candles_5m = sorted(self.candles_5m, key=lambda c: c.ts)
        n = len(self.candles_5m)
        if not isinstance(self.liquidity, list):
            self.liquidity = [float(self.liquidity or 0.0)] * n
        elif len(self.liquidity) != n:
            last = self.liquidity[-1] if self.liquidity else 0.0
            self.liquidity = (list(self.liquidity) + [last] * n)[:n]


def _epoch(dt) -> int:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return int(dt.timestamp())


class BacktestData:
    @staticmethod
    async def from_recorder(repo, min_points: int = 50, max_tokens: int = 500) -> list[TokenSeries]:
        """5-Minuten-Kerzen aus den eigenen Snapshots (Preis, Liquidität, Volumen, Top-10) – vorwärts aufgezeichnet."""
        out: list[TokenSeries] = []
        for mint in (await repo.snapshot_mints())[:max_tokens * 4]:
            snaps = await repo.snapshots(mint, limit=100_000)
            if len(snaps) < min_points:
                continue
            buckets: dict[int, list] = {}
            for s in snaps:
                if s.price_usd > 0:
                    buckets.setdefault(_epoch(s.ts) // STEP * STEP, []).append(s)
            candles, liq = [], []
            for ts in sorted(buckets):
                b = buckets[ts]
                prices = [x.price_usd for x in b]
                candles.append(Candle(ts=ts, o=prices[0], h=max(prices), l=min(prices), c=prices[-1],
                                      v=sum(x.volume_h1 for x in b) / len(b) / 12))
                liq.append(b[-1].liquidity_usd)
            sec = None
            analysis = await repo.latest_analysis(mint)
            if analysis:
                rug = ((analysis.get("reports") or {}).get("rug_detector") or {}).get("metrics") or {}
                sec = {"rug_risk": rug.get("rug_risk")}
            out.append(TokenSeries(mint=mint, candles_5m=candles, liquidity=liq, security=sec,
                                   symbol=(analysis or {}).get("symbol", ""), source="recorder"))
            if len(out) >= max_tokens:
                break
        return out

    @staticmethod
    async def from_geckoterminal(gt, pools: list[dict], limit: int = 1000) -> list[TokenSeries]:
        """Historische 5-Minuten-Kerzen über GeckoTerminal (Liquidität = heutiger Wert, Sicherheit unbekannt)."""
        out = []
        for p in pools:
            try:
                cs = await gt.ohlcv(p["pool"], "minute", 5, limit)
            except Exception as e:
                log.warning("Kerzen für %s nicht ladbar: %s", p.get("pool"), e)
                continue
            if len(cs) < 50:
                continue
            out.append(TokenSeries(mint=p.get("mint") or p["pool"], candles_5m=cs,
                                   liquidity=float(p.get("liquidity_usd") or 0.0), security=None,
                                   symbol=p.get("symbol") or "", dex_id=p.get("dex_id"), source="geckoterminal"))
        return out

    @staticmethod
    def from_demo(demo_sources) -> list[TokenSeries]:
        m = demo_sources.market
        return [TokenSeries(mint=t.mint, candles_5m=m.candles(t.minutes, 1, 5, 100_000), liquidity=t.liq,
                            symbol=t.symbol, dex_id=t.dex_id, source="demo") for t in m.tokens.values()]
