"""Paper-Broker: simulierte Ausführung zu echten Kursen mit Gebühren, Preisimpact, Latenz und Konto-Miete."""
from __future__ import annotations

from app.core.models import Position, TokenContext
from app.engine.broker import BrokerError, Fill
from app.engine.fees import FeeModel


class PaperWallet:
    def __init__(self, cash_usd: float):
        self.cash_usd = cash_usd


class PaperBroker:
    mode = "paper"

    def __init__(self, fees: FeeModel, wallet: PaperWallet):
        self.fees, self.wallet = fees, wallet

    async def cash_usd(self) -> float:
        return self.wallet.cash_usd

    async def buy(self, mint: str, size_usd: float, ctx: TokenContext, client_order_id: str) -> Fill:
        if ctx.price_usd <= 0:
            raise BrokerError("Kein gültiger Preis – Kauf abgelehnt")
        if size_usd <= 0:
            raise BrokerError("Positionsgröße 0")
        c = self.fees.buy_cost(size_usd, ctx.liquidity_usd, ctx.sol_price_usd, ctx.dex_id, new_account=True)
        cash_out = size_usd + c.network_usd + c.rent_usd
        if cash_out > self.wallet.cash_usd + 1e-9:
            raise BrokerError(f"Zu wenig Guthaben ({self.wallet.cash_usd:.2f} $ < {cash_out:.2f} $)")
        tokens = (size_usd - c.pool_fee_usd - c.impact_usd - c.latency_usd) / ctx.price_usd
        if tokens <= 0:
            raise BrokerError("Kosten übersteigen den Kaufbetrag")
        self.wallet.cash_usd -= cash_out
        return Fill(side="buy", mint=mint, qty=tokens, price=size_usd / tokens, usd_gross=size_usd, usd_net=cash_out,
                    fees_usd=c.pool_fee_usd + c.impact_usd + c.latency_usd + c.network_usd, rent_usd=c.rent_usd,
                    client_order_id=client_order_id, mode=self.mode)

    async def sell(self, position: Position, fraction: float, ctx: TokenContext, reason: str,
                   client_order_id: str) -> Fill:
        drained = ctx.liquidity_reported and ctx.liquidity_usd <= 0
        if ctx.price_usd <= 0 and not drained:
            raise BrokerError("Kein gültiger Preis – Verkauf nicht simulierbar")
        full = fraction >= 0.999
        qty = position.remaining_qty if full else position.remaining_qty * fraction
        gross = qty * ctx.price_usd
        c = self.fees.sell_cost(gross, ctx.liquidity_usd, ctx.sol_price_usd, ctx.dex_id)
        proceeds = max(0.0, gross - c.pool_fee_usd - c.impact_usd - c.latency_usd) - c.network_usd
        refund = position.rent_usd if full else 0.0
        self.wallet.cash_usd += proceeds + refund
        return Fill(side="sell", mint=position.mint, qty=qty, price=max(0.0, proceeds / qty) if qty > 0 else 0.0,
                    usd_gross=gross, usd_net=proceeds + refund,
                    fees_usd=c.pool_fee_usd + c.impact_usd + c.latency_usd + c.network_usd, rent_usd=refund,
                    client_order_id=client_order_id, mode=self.mode)
