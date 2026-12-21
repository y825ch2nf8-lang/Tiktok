"""Gemeinsame Datenmodelle aller Module."""
from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def clamp(x: float, lo: float = 0.0, hi: float = 100.0) -> float:
    try:
        x = float(x)
    except (TypeError, ValueError):
        return lo
    if x != x:  # NaN
        return lo
    return max(lo, min(hi, x))


class EvidenceKind(str, Enum):
    FACT = "fact"            # verifizierte Tatsache aus einer Datenquelle
    SUSPICION = "suspicion"  # Verdachtsmoment / Muster, nicht bewiesen
    MISSING = "missing"      # Information fehlt


class Evidence(BaseModel):
    kind: EvidenceKind
    code: str
    message: str
    value: Any = None
    source: str = ""
    severity: str = "info"   # info | low | medium | high | critical


class Signal(str, Enum):
    BULLISH = "bullish"
    NEUTRAL = "neutral"
    BEARISH = "bearish"
    BLOCK = "block"


class AgentReport(BaseModel):
    agent: str
    score: float = Field(ge=0, le=100)
    confidence: float = Field(ge=0, le=1)
    data_quality: float = Field(ge=0, le=1)
    signal: Signal
    evidence: list[Evidence] = []
    metrics: dict[str, Any] = {}
    summary: str = ""
    created_at: datetime = Field(default_factory=utcnow)

    @property
    def blocked(self) -> bool:
        return self.signal == Signal.BLOCK


class Action(str, Enum):
    BUY = "BUY"
    SELL = "SELL"
    HOLD = "HOLD"
    WATCH = "WATCH"
    REJECT = "REJECT"


class Decision(BaseModel):
    mint: str
    symbol: str = ""
    action: Action
    score: float = 0
    confidence: float = 0
    reasons: list[str] = []
    blocked_by: list[str] = []
    size_usd: float = 0
    limit_price: float | None = None
    regime: str | None = None
    created_at: datetime = Field(default_factory=utcnow)


class Regime(str, Enum):
    BULLISH = "BULLISH"
    BEARISH = "BEARISH"
    SIDEWAYS = "SIDEWAYS"
    HIGH_VOL = "HIGH_VOL"
    RISK_OFF = "RISK_OFF"
    MOMENTUM = "MOMENTUM"


class RiskStatus(str, Enum):
    NORMAL = "NORMAL"
    CAUTION = "CAUTION"
    PAUSED = "PAUSED"
    KILLED = "KILLED"


class Candle(BaseModel):
    ts: int          # Unix-Sekunden (Kerzenbeginn)
    o: float
    h: float
    l: float
    c: float
    v: float = 0.0


class Trade(BaseModel):
    ts: datetime
    wallet: str
    kind: str        # buy | sell
    usd: float
    price_usd: float | None = None
    tx: str = ""
