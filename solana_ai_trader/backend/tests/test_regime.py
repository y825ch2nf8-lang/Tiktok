from app.agents.regime import RegimeDetector
from app.core.models import Candle, Regime
from app.core.settings import load_settings


def hourly(closes):
    return [Candle(ts=i * 3600, o=c, h=c * 1.002, l=c * 0.998, c=c) for i, c in enumerate(closes)]


def test_crash_with_high_vol_is_risk_off():
    closes = [100 * (1 - 0.007 * i) * (1.03 if i % 2 else 0.97) for i in range(30)]
    st = RegimeDetector(load_settings()).evaluate(hourly(closes), hourly([100.0] * 30), breadth=0.4)
    assert st.regime == Regime.RISK_OFF


def test_calm_rise_is_bullish():
    closes = [100 * (1 + 0.002 * i) for i in range(30)]
    st = RegimeDetector(load_settings()).evaluate(hourly(closes), hourly([100.0] * 30), breadth=0.5)
    assert st.regime == Regime.BULLISH
    assert st.profile.size_mult == 1.0


def test_missing_data_is_sideways_low_confidence():
    st = RegimeDetector(load_settings()).evaluate([], [], breadth=None)
    assert st.regime == Regime.SIDEWAYS and st.confidence <= 0.3
