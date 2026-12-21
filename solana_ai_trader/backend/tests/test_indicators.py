from app.agents import indicators as ind
from app.core.models import Candle


def test_rsi_rising_is_high_and_short_is_none():
    xs = [float(i) for i in range(1, 40)]
    assert ind.rsi(xs) > 90
    assert ind.rsi([1.0, 2.0]) is None


def test_ema_constant():
    assert ind.ema([1.0] * 30, 10)[-1] == 1.0
    assert ind.ema([], 10) == []


def test_bollinger_constant_bands_equal():
    mid, up, low = ind.bollinger([2.0] * 25)
    assert mid == up == low == 2.0
    assert ind.bollinger([1.0] * 5) is None


def test_macd_needs_enough_data():
    assert ind.macd([1.0] * 10) is None
    m, s, h = ind.macd([float(i) for i in range(60)])
    assert m > 0 and h is not None


def test_tiny_prices_no_exception():
    xs = [1e-12 * (1 + i * 0.01) for i in range(60)]
    assert ind.rsi(xs) is not None
    candles = [Candle(ts=i, o=x, h=x, l=x, c=x, v=0) for i, x in enumerate(xs)]
    assert ind.vwap(candles) > 0
    assert ind.atr(candles) is not None
    assert ind.pct_change(1, 0) is None


def test_pivots_find_swing_points():
    prices = [1, 2, 3, 2, 1, 2, 3, 4, 3, 2, 3]
    candles = [Candle(ts=i, o=p, h=p, l=p, c=p) for i, p in enumerate(prices)]
    sup, res = ind.pivots(candles)
    assert 1 in sup and 3 in res
