"""Technische Indikatoren als reine Funktionen (keine Netzwerkzugriffe, robust gegen kurze/leere Reihen)."""
from __future__ import annotations

import math

from app.core.models import Candle


def pct_change(new: float | None, old: float | None) -> float | None:
    if new is None or old is None or old == 0:
        return None
    return (new / old - 1) * 100


def ema(xs: list[float], n: int) -> list[float]:
    if not xs:
        return []
    k = 2 / (n + 1)
    out = [xs[0]]
    for x in xs[1:]:
        out.append(x * k + out[-1] * (1 - k))
    return out


def sma(xs: list[float], n: int) -> float | None:
    return sum(xs[-n:]) / n if len(xs) >= n else None


def rsi(xs: list[float], n: int = 14) -> float | None:
    if len(xs) < n + 1:
        return None
    gains = losses = 0.0
    for a, b in zip(xs[:n], xs[1:n + 1]):
        d = b - a
        gains += max(d, 0)
        losses += max(-d, 0)
    ag, al = gains / n, losses / n
    for a, b in zip(xs[n:-1], xs[n + 1:]):
        d = b - a
        ag = (ag * (n - 1) + max(d, 0)) / n
        al = (al * (n - 1) + max(-d, 0)) / n
    if al == 0:
        return 100.0 if ag > 0 else 50.0
    return 100 - 100 / (1 + ag / al)


def macd(xs: list[float], fast: int = 12, slow: int = 26, signal: int = 9):
    if len(xs) < slow + signal:
        return None
    line = [f - s for f, s in zip(ema(xs, fast), ema(xs, slow))]
    sig = ema(line, signal)
    return line[-1], sig[-1], line[-1] - sig[-1]


def bollinger(xs: list[float], n: int = 20, k: float = 2.0):
    if len(xs) < n:
        return None
    w = xs[-n:]
    mid = sum(w) / n
    sd = math.sqrt(sum((x - mid) ** 2 for x in w) / n)
    return mid, mid + k * sd, mid - k * sd


def vwap(candles: list[Candle]) -> float | None:
    if not candles:
        return None
    tp = [(c.h + c.l + c.c) / 3 for c in candles]
    vol = sum(c.v for c in candles)
    if vol <= 0:
        return sum(tp) / len(tp)
    return sum(t * c.v for t, c in zip(tp, candles)) / vol


def atr(candles: list[Candle], n: int = 14) -> float | None:
    if len(candles) < 2:
        return None
    trs = [max(c.h - c.l, abs(c.h - p.c), abs(c.l - p.c)) for p, c in zip(candles, candles[1:])]
    w = trs[-n:]
    return sum(w) / len(w)


def pivots(candles: list[Candle], left: int = 2, right: int = 2) -> tuple[list[float], list[float]]:
    sup, res = [], []
    for i in range(left, len(candles) - right):
        lo, hi = candles[i].l, candles[i].h
        win = candles[i - left:i + right + 1]
        if lo <= min(c.l for c in win) and any(c.l > lo for c in win):
            sup.append(lo)
        if hi >= max(c.h for c in win) and any(c.h < hi for c in win):
            res.append(hi)
    return sup, res


def stdev(xs: list[float]) -> float:
    if len(xs) < 2:
        return 0.0
    m = sum(xs) / len(xs)
    return math.sqrt(sum((x - m) ** 2 for x in xs) / (len(xs) - 1))


def returns(closes: list[float]) -> list[float]:
    return [b / a - 1 for a, b in zip(closes, closes[1:]) if a > 0]


def cv(xs: list[float]) -> float | None:
    """Variationskoeffizient (Streuung relativ zum Mittel)."""
    if len(xs) < 2:
        return None
    m = sum(xs) / len(xs)
    return stdev(xs) / m if m > 0 else None
