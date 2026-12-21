"""Markt-Regime: SOL/BTC-Trend, Volatilität und Memecoin-Breite → Strategie-Profil."""
from __future__ import annotations

import math

from app.agents import indicators as ind
from app.agents.base import RegimeState
from app.core.models import Candle, Regime
from app.core.settings import Settings


def _chg(candles: list[Candle], hours: int) -> float | None:
    if len(candles) <= hours:
        return None
    return ind.pct_change(candles[-1].c, candles[-1 - hours].c)


class RegimeDetector:
    def __init__(self, settings: Settings):
        self.s = settings

    def evaluate(self, sol_1h: list[Candle], btc_1h: list[Candle], breadth: float | None) -> RegimeState:
        sol24, btc24 = _chg(sol_1h, 24), _chg(btc_1h, 24)
        sol1 = _chg(sol_1h, 1)
        if sol24 is None:
            return self._state(Regime.SIDEWAYS, 0.2, {"breadth": breadth}, "Zu wenig SOL-Daten – vorsichtig neutral")
        rets = ind.returns([c.c for c in sol_1h[-25:]])
        vol_d = ind.stdev(rets) * math.sqrt(24) * 100
        closes = [c.c for c in sol_1h]
        ema_up = ind.ema(closes, 12)[-1] > ind.ema(closes, 24)[-1]
        m = {"sol_change_24h": round(sol24, 2), "sol_change_h1": round(sol1 or 0.0, 2),
             "btc_change_24h": round(btc24, 2) if btc24 is not None else None,
             "sol_vol_daily_pct": round(vol_d, 2), "breadth": breadth}
        b = breadth if breadth is not None else 0.5
        if sol24 <= -10 or (sol24 <= -6 and (btc24 or 0) <= -5) or b < 0.2:
            return self._state(Regime.RISK_OFF, 0.8, m, f"Risk-Off: SOL {sol24:+.1f} % in 24 h, Breite {b:.0%}")
        if vol_d > 8:
            return self._state(Regime.HIGH_VOL, 0.7, m, f"Hohe Volatilität ({vol_d:.1f} %/Tag)")
        if b >= 0.65 and sol24 > 0:
            return self._state(Regime.MOMENTUM, 0.7, m, f"Momentum: {b:.0%} der Trend-Coins steigen")
        if sol24 >= 3 and ema_up:
            return self._state(Regime.BULLISH, 0.7, m, f"Bullish: SOL {sol24:+.1f} % in 24 h")
        if sol24 <= -3:
            return self._state(Regime.BEARISH, 0.65, m, f"Bearish: SOL {sol24:+.1f} % in 24 h")
        return self._state(Regime.SIDEWAYS, 0.6, m, f"Seitwärts: SOL {sol24:+.1f} % in 24 h")

    def _state(self, regime: Regime, conf: float, metrics: dict, summary: str) -> RegimeState:
        return RegimeState(regime=regime, confidence=conf, metrics=metrics,
                           profile=self.s.regime.profile(regime.value), summary=summary)
