"""Gemeinsame Schnittstelle für Paper- und Live-Ausführung."""
from __future__ import annotations

from datetime import datetime
from typing import Protocol

from pydantic import BaseModel, Field

from app.core.models import Position, TokenContext, utcnow


class BrokerError(Exception):
    pass


class Fill(BaseModel):
    side: str                 # buy | sell
    mint: str
    qty: float                # Token-Menge
    price: float              # effektiver Preis pro Token inkl. Kosten
    usd_gross: float          # Betrag zum Marktpreis (vor Kosten)
    usd_net: float            # Kauf: Cash-Abfluss inkl. Kosten/Miete · Verkauf: Cash-Zufluss nach Kosten (+Miete)
    fees_usd: float
    rent_usd: float = 0.0
    client_order_id: str
    mode: str = "paper"
    tx_sig: str | None = None
    ts: datetime = Field(default_factory=utcnow)


class Broker(Protocol):
    mode: str

    async def buy(self, mint: str, size_usd: float, ctx: TokenContext, client_order_id: str) -> Fill: ...

    async def sell(self, position: Position, fraction: float, ctx: TokenContext, reason: str,
                   client_order_id: str) -> Fill: ...

    async def cash_usd(self) -> float: ...
