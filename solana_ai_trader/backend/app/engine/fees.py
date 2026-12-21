"""Gebühren- und Slippage-Modell (gemeinsam für Liquiditäts-Agent, Paper-Broker und Backtests)."""
from __future__ import annotations

from pydantic import BaseModel

from app.core.settings import Settings


def price_impact(size_usd: float, liquidity_usd: float) -> float:
    """Preisimpact als Anteil (0–1) für einen Swap in einem Constant-Product-Pool.
    Die Quote-Seite des Pools ist ~ die Hälfte der gemeldeten Liquidität."""
    if size_usd <= 0:
        return 0.0
    quote_reserve = max(liquidity_usd, 0.0) / 2
    if quote_reserve <= 0:
        return 1.0
    return size_usd / (quote_reserve + size_usd)


class CostBreakdown(BaseModel):
    size_usd: float
    pool_fee_usd: float
    impact_usd: float
    latency_usd: float
    network_usd: float
    rent_usd: float          # Token-Konto-Miete (nur beim Kauf, bei vollem Verkauf erstattet)
    impact_pct: float

    @property
    def total_usd(self) -> float:
        return self.pool_fee_usd + self.impact_usd + self.latency_usd + self.network_usd + self.rent_usd


class FeeModel:
    def __init__(self, settings: Settings):
        self.f = settings.fees

    def _costs(self, size_usd: float, liquidity_usd: float, sol_price: float, dex_id: str | None,
               rent: bool) -> CostBreakdown:
        size_usd = max(size_usd, 0.0)
        imp = price_impact(size_usd, liquidity_usd)
        sol = sol_price if sol_price > 0 else 0.0
        return CostBreakdown(
            size_usd=size_usd,
            pool_fee_usd=size_usd * self.f.pool_fee(dex_id) / 100,
            impact_usd=size_usd * imp,
            latency_usd=size_usd * self.f.latency_slippage_pct / 100,
            network_usd=(self.f.base_fee_sol + self.f.priority_fee_sol) * sol,
            rent_usd=self.f.ata_rent_sol * sol if rent else 0.0,
            impact_pct=imp * 100,
        )

    def buy_cost(self, size_usd, liquidity_usd, sol_price, dex_id=None, new_account=True) -> CostBreakdown:
        return self._costs(size_usd, liquidity_usd, sol_price, dex_id, rent=new_account)

    def sell_cost(self, size_usd, liquidity_usd, sol_price, dex_id=None) -> CostBreakdown:
        return self._costs(size_usd, liquidity_usd, sol_price, dex_id, rent=False)

    def roundtrip_pct(self, size_usd: float, liquidity_usd: float, sol_price: float, dex_id: str | None = None) -> float:
        """Kosten von Kauf + Verkauf in % der Positionsgröße (Miete wird erstattet und zählt nicht)."""
        if size_usd <= 0:
            return 0.0
        b = self.buy_cost(size_usd, liquidity_usd, sol_price, dex_id, new_account=False)
        s = self.sell_cost(size_usd, liquidity_usd, sol_price, dex_id)
        return (b.total_usd + s.total_usd) / size_usd * 100
