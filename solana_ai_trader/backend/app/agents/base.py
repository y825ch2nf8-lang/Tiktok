"""Basis aller Agenten: Blackboard (gemeinsames Wissen eines Durchlaufs) und Beleg-Sammler."""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from pydantic import BaseModel, ConfigDict

from app.core.models import (AgentReport, Evidence, EvidenceKind, Regime, RiskStatus, Signal, TokenContext,
                             clamp)
from app.core.settings import RegimeProfile, Settings


class PositionView(BaseModel):
    mint: str
    symbol: str = ""
    name: str = ""
    size_usd: float = 0.0
    entry_price: float = 0.0
    narrative: list[str] = []


class PortfolioView(BaseModel):
    cash_usd: float
    equity_usd: float
    start_equity_usd: float
    eur_usd: float
    max_trade_usd: float
    reserve_usd: float
    open_positions: list[PositionView] = []
    price_history: dict[str, list[float]] = {}   # für Korrelationen offener Positionen

    @classmethod
    def initial(cls, s: Settings, eur_usd: float) -> "PortfolioView":
        start = s.risk.start_capital_eur * eur_usd
        return cls(cash_usd=start, equity_usd=start, start_equity_usd=start, eur_usd=eur_usd,
                   max_trade_usd=s.risk.max_trade_eur * eur_usd, reserve_usd=s.risk.reserve_eur * eur_usd)


class RegimeState(BaseModel):
    regime: Regime = Regime.SIDEWAYS
    confidence: float = 0.2
    metrics: dict[str, Any] = {}
    profile: RegimeProfile = RegimeProfile()
    summary: str = "Noch keine Marktdaten"


class Blackboard(BaseModel):
    model_config = ConfigDict(arbitrary_types_allowed=True)

    settings: Settings
    portfolio: PortfolioView
    regime: RegimeState = RegimeState()
    risk_status: RiskStatus = RiskStatus.NORMAL
    risk_reason: str = ""
    reports: dict[str, AgentReport] = {}
    narratives: dict[str, float] = {}
    wallet_book: Any = None


class Ev:
    """Sammelt Belege getrennt nach Fakt / Verdacht / fehlt."""

    def __init__(self, source: str = ""):
        self.items: list[Evidence] = []
        self.source = source

    def _add(self, kind, code, msg, value=None, severity="info", source=None):
        self.items.append(Evidence(kind=kind, code=code, message=msg, value=value, severity=severity,
                                   source=source if source is not None else self.source))

    def fact(self, code, msg, value=None, severity="info", source=None):
        self._add(EvidenceKind.FACT, code, msg, value, severity, source)

    def suspicion(self, code, msg, value=None, severity="medium", source=None):
        self._add(EvidenceKind.SUSPICION, code, msg, value, severity, source)

    def missing(self, code, msg, severity="low", source=None):
        self._add(EvidenceKind.MISSING, code, msg, None, severity, source)

    def has(self, severity: str) -> bool:
        return any(e.severity == severity for e in self.items)


class Agent(ABC):
    name: str = "agent"
    title: str = "Agent"

    @abstractmethod
    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport: ...

    def report(self, score: float, confidence: float, data_quality: float, signal: Signal | None = None,
               ev: Ev | None = None, metrics: dict | None = None, summary: str = "") -> AgentReport:
        score = clamp(score)
        if signal is None:
            signal = Signal.BULLISH if score >= 60 else Signal.BEARISH if score <= 40 else Signal.NEUTRAL
        return AgentReport(agent=self.name, score=round(score, 1), confidence=round(clamp(confidence, 0, 1), 3),
                           data_quality=round(clamp(data_quality, 0, 1), 3), signal=signal,
                           evidence=ev.items if ev else [], metrics=metrics or {}, summary=summary or self.title)
