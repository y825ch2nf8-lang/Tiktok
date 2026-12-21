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


class SourceStatus(BaseModel):
    ok: bool
    fetched_at: datetime = Field(default_factory=utcnow)
    error: str | None = None


class Snapshot(BaseModel):
    ts: datetime
    price_usd: float
    liquidity_usd: float
    volume_h1: float = 0.0
    buys_h1: int = 0
    sells_h1: int = 0
    top10_pct: float | None = None


REQUIRED_SOURCES = ("dexscreener", "ohlcv_5m", "trades", "rugcheck")


class TokenContext(BaseModel):
    """Alles, was die Agenten über einen Token wissen – mit Herkunft jeder Quelle."""
    mint: str
    symbol: str = ""
    name: str = ""
    pool: str | None = None
    dex_id: str | None = None
    quote_mint: str | None = None
    created_at: datetime | None = None
    age_min: float = 0.0
    price_usd: float = 0.0
    liquidity_usd: float = 0.0
    liquidity_reported: bool = False   # True: Quelle meldet den Wert (auch 0 = Pool leer)
    fdv_usd: float | None = None
    volume: dict[str, float] = {}
    txns: dict[str, dict[str, int]] = {}
    price_change: dict[str, float] = {}
    candles: dict[str, list[Candle]] = {}
    trades: list[Trade] = []
    rugcheck: dict[str, Any] | None = None
    onchain_mint: dict[str, Any] | None = None
    socials: list[dict[str, Any]] = []
    websites: list[dict[str, Any]] = []
    boosts: float = 0.0
    has_profile: bool = False
    takeover: bool = False
    found_via: list[str] = []
    sol_price_usd: float = 0.0
    history: list[Snapshot] = []
    sources: dict[str, SourceStatus] = {}
    depth: str = "full"
    fetched_at: datetime = Field(default_factory=utcnow)

    def data_quality(self) -> float:
        required = ("dexscreener",) if self.depth in ("light", "monitor") else REQUIRED_SOURCES
        ok = sum(1 for k in required if self.sources.get(k) and self.sources[k].ok)
        return ok / len(required)

    def vol(self, window: str) -> float:
        return float(self.volume.get(window) or 0.0)

    def tx(self, window: str, side: str) -> int:
        return int((self.txns.get(window) or {}).get(side) or 0)


class Candidate(BaseModel):
    mint: str
    symbol: str = ""
    pool: str | None = None
    dex_id: str | None = None
    created_at: datetime | None = None
    liquidity_usd: float = 0.0
    found_via: set[str] = set()
    first_seen: datetime = Field(default_factory=utcnow)


class Position(BaseModel):
    id: str
    mint: str
    symbol: str = ""
    name: str = ""
    pool: str | None = None
    dex_id: str | None = None
    status: str = "open"                 # open | closed
    mode: str = "paper"                  # paper | live
    opened_at: datetime = Field(default_factory=utcnow)
    closed_at: datetime | None = None
    entry_price: float
    qty: float                           # gekaufte Token-Menge
    remaining_qty: float
    size_usd: float                      # eingesetzter Betrag (vor Kosten)
    cost_usd: float                      # inkl. Kaufkosten
    stop_price: float
    tp_levels: list[list[Any]] = []      # [[preis, anteil, erreicht], ...]
    trail_pct: float = 12
    high_water: float = 0.0
    entry_liquidity: float = 0.0
    realized_usd: float = 0.0            # Erlöse aus Verkäufen (nach Kosten)
    fees_usd: float = 0.0
    rent_usd: float = 0.0                # Token-Konto-Miete (bei vollem Verkauf erstattet)
    last_price: float = 0.0
    last_liquidity: float = 0.0
    narrative: list[str] = []
    decision_score: float = 0.0
    close_reason: str | None = None

    @property
    def tp_hit(self) -> bool:
        return any(bool(l[2]) for l in self.tp_levels)

    @property
    def market_value_usd(self) -> float:
        return self.remaining_qty * self.last_price

    @property
    def pnl_usd(self) -> float:
        return self.realized_usd + self.market_value_usd - self.cost_usd


class StrategyProposal(BaseModel):
    id: str
    created_at: datetime = Field(default_factory=utcnow)
    params: dict[str, Any]
    baseline: dict[str, Any] = {}
    candidate: dict[str, Any] = {}
    improvement_pct: float = 0.0
    n_oos_trades: int = 0
    status: str = "pending"              # pending | approved | rejected
    note: str = ""
