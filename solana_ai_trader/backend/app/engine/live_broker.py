"""Live-Broker über Jupiter: Quote → Impact-Prüfung → Swap-Transaktion → signieren → senden → bestätigen → Füllung.

Schutzregeln:
- Kapitaldeckel: nutzbar sind höchstens live.max_capital_eur minus investiertem Geld und realisierten Verlusten,
  egal wie viel im Wallet liegt.
- Kauf nur, wenn der effektive Quote-Preis nicht mehr als (Impact-Limit + Pool-Gebühr + Latenz) über dem Marktpreis liegt.
- Wiederholung (frische Quote) nur, wenn die alte Transaktion nachweislich nicht mehr landen kann (Blockhash abgelaufen)
  oder on-chain fehlgeschlagen ist. Unklarer Status → kein neuer Versuch (Schutz vor Doppelkauf).
- Füllmenge und Preis kommen aus getTransaction (pre/post Token-Salden), nicht aus der Quote.
- Zustände je Order: PENDING → SUBMITTED → CONFIRMED | FAILED (Tabelle orders).
"""
from __future__ import annotations

import asyncio
import base64
import logging
import time

from app.core.models import Position, TokenContext
from app.data.jupiter import USDC_MINT, JupiterError
from app.data.solana_rpc import RpcError
from app.engine.broker import BrokerError, Fill

log = logging.getLogger(__name__)
LAMPORTS = 1_000_000_000


class ImpactError(BrokerError):
    """Quote zu schlecht – wird nicht wiederholt, es wird nichts gesendet."""


class LiveBroker:
    mode = "live"

    def __init__(self, settings, jupiter, rpc, keypair, eur_usd, sol_price, deployed_usd=None, repo=None,
                 sleep=asyncio.sleep, poll_s: float = 2.0, clock=time.monotonic):
        if settings.live.quote.upper() != "USDC":
            raise ValueError("Live-Trading unterstützt nur USDC als Handelswährung (live.quote: USDC)")
        self.s, self.jup, self.rpc, self.kp = settings, jupiter, rpc, keypair
        self.eur_usd, self.sol_price, self.deployed_usd, self.repo = eur_usd, sol_price, deployed_usd, repo
        self.sleep, self.poll_s, self.clock = sleep, poll_s, clock
        self.owner = str(keypair.pubkey)
        self._decimals: dict[str, int] = {}

    # --- Hilfen ------------------------------------------------------------------------------
    async def _dec(self, mint: str) -> int:
        if mint not in self._decimals:
            info = await self.rpc.get_mint_info(mint)
            if not info or info.get("decimals") is None:
                raise BrokerError(f"Dezimalstellen für {mint[:8]}… nicht ermittelbar")
            self._decimals[mint] = int(info["decimals"])
        return self._decimals[mint]

    async def _state(self, coid: str, mint: str, side: str, status: str, data: dict) -> None:
        log.info("Order %s %s %s: %s", coid, side, mint[:8], status)
        if self.repo is not None:
            await self.repo.upsert_order(coid, mint, side, status, data)

    async def cash_usd(self) -> float:
        usdc = await self.rpc.get_token_balance(self.owner, USDC_MINT)
        cap = self.s.live.max_capital_eur * (self.eur_usd() or self.s.eur_usd_fallback)
        deployed = await self.deployed_usd() if self.deployed_usd else 0.0
        return max(0.0, min(usdc, cap - deployed))

    def _sign(self, tx_b64: str) -> str:
        from solders.transaction import VersionedTransaction
        tx = VersionedTransaction.from_bytes(base64.b64decode(tx_b64))
        signed = VersionedTransaction(tx.message, [self.kp.signer()])
        return base64.b64encode(bytes(signed)).decode()

    async def _status(self, sig: str) -> str | None:
        st = (await self.rpc.get_signature_statuses([sig]) or [None])[0]
        if not st:
            return None
        if st.get("err"):
            return "failed"
        return "confirmed" if st.get("confirmationStatus") in ("confirmed", "finalized") else None

    async def _confirm(self, sig: str, last_valid: int) -> str:
        """confirmed | failed | expired | unclear"""
        hard_stop = self.clock() + 3 * self.s.live.confirm_timeout_s
        while True:
            st = await self._status(sig)
            if st:
                return st
            if await self.rpc.get_block_height() > last_valid:
                return await self._status(sig) or "expired"     # letzte Prüfung nach Ablauf
            if self.clock() > hard_stop:
                return "unclear"
            await self.sleep(self.poll_s)

    async def _tx_meta(self, sig: str) -> dict:
        for _ in range(5):
            txr = await self.rpc.get_transaction(sig)
            if txr and txr.get("meta"):
                return txr["meta"]
            await self.sleep(self.poll_s)
        raise BrokerError(f"Transaktion {sig[:12]}… bestätigt, aber Details nicht abrufbar – Wallet prüfen")

    def _token_delta(self, meta: dict, mint: str) -> int:
        def total(key):
            return sum(int((b.get("uiTokenAmount") or {}).get("amount") or 0) for b in meta.get(key) or []
                       if b.get("owner") == self.owner and b.get("mint") == mint)
        return total("postTokenBalances") - total("preTokenBalances")

    def _sol_costs(self, meta: dict) -> tuple[float, float]:
        """(Netzwerkgebühr in $, Konto-Miete in $; negativ = Erstattung)"""
        sol = self.sol_price() or 0.0
        fee = int(meta.get("fee") or 0)
        pre, post = (meta.get("preBalances") or [0])[0], (meta.get("postBalances") or [0])[0]
        rent = (pre - post - fee) / LAMPORTS * sol
        return fee / LAMPORTS * sol, rent

    async def _execute(self, side: str, mint: str, input_mint: str, output_mint: str, amount: int, check, coid: str):
        attempts = max(1, self.s.live.max_attempts)
        last = ""
        for attempt in range(1, attempts + 1):
            await self._state(coid, mint, side, "PENDING", {"attempt": attempt, "amount": amount})
            try:
                quote = await self.jup.quote(input_mint, output_mint, amount, self.s.live.max_slippage_bps)
                check(quote)
                swap = await self.jup.swap_tx(quote, self.owner, self.s.live.priority_fee_max_lamports)
                sig = await self.rpc.send_transaction(self._sign(swap["swapTransaction"]), skip_preflight=False)
                await self._state(coid, mint, side, "SUBMITTED", {"attempt": attempt, "sig": sig})
                result = await self._confirm(sig, int(swap["lastValidBlockHeight"]))
            except ImpactError as e:
                await self._state(coid, mint, side, "FAILED", {"error": str(e)})
                raise
            except (JupiterError, RpcError, KeyError, ValueError) as e:
                last = f"{type(e).__name__}: {e}"
                continue
            if result == "confirmed":
                meta = await self._tx_meta(sig)
                if meta.get("err"):
                    last = f"on-chain fehlgeschlagen: {meta['err']}"
                    continue
                await self._state(coid, mint, side, "CONFIRMED", {"sig": sig})
                return sig, meta
            if result == "unclear":
                await self._state(coid, mint, side, "FAILED", {"sig": sig, "error": "Status unklar"})
                raise BrokerError(f"Status von {sig[:12]}… unklar – kein neuer Versuch (Doppelkauf-Schutz). Wallet prüfen!")
            last = "Transaktion abgelaufen" if result == "expired" else "on-chain fehlgeschlagen"
        await self._state(coid, mint, side, "FAILED", {"error": last})
        raise BrokerError(f"Order FAILED nach {attempts} Versuchen: {last}")

    # --- Broker-Schnittstelle --------------------------------------------------------------------
    async def buy(self, mint: str, size_usd: float, ctx: TokenContext, client_order_id: str) -> Fill:
        if ctx.price_usd <= 0 or size_usd <= 0:
            raise BrokerError("Kein gültiger Preis oder Betrag – Kauf abgelehnt")
        cash = await self.cash_usd()
        if size_usd > cash + 1e-6:
            raise BrokerError(f"Kapitaldeckel/Guthaben: nur {cash:.2f} $ verfügbar")
        dq, dt = await self._dec(USDC_MINT), await self._dec(mint)
        limit = self.s.liquidity.max_entry_impact_pct + self.s.fees.pool_fee(ctx.dex_id) + self.s.fees.latency_slippage_pct

        def check(q: dict) -> None:
            out = int(q["outAmount"]) / 10**dt
            if out <= 0:
                raise ImpactError("Quote ohne Token-Ergebnis – Kauf abgelehnt")
            impact = (size_usd / out / ctx.price_usd - 1) * 100
            if impact > limit:
                raise ImpactError(f"Quote-Impact {impact:.1f} % über Limit {limit:.1f} % – nichts gesendet")

        sig, meta = await self._execute("buy", mint, USDC_MINT, mint, int(size_usd * 10**dq), check, client_order_id)
        qty = self._token_delta(meta, mint) / 10**dt
        spent = -self._token_delta(meta, USDC_MINT) / 10**dq
        if qty <= 0 or spent <= 0:
            raise BrokerError(f"Transaktion {sig[:12]}… ohne erkennbare Füllung – Wallet prüfen")
        fee_usd, rent_usd = self._sol_costs(meta)
        rent_usd = max(0.0, rent_usd)
        implicit = max(0.0, spent - qty * ctx.price_usd)
        return Fill(side="buy", mint=mint, qty=qty, price=spent / qty, usd_gross=spent, usd_net=spent + fee_usd + rent_usd,
                    fees_usd=fee_usd + implicit, rent_usd=rent_usd, client_order_id=client_order_id, mode=self.mode,
                    tx_sig=sig)

    async def sell(self, position: Position, fraction: float, ctx: TokenContext, reason: str,
                   client_order_id: str) -> Fill:
        dq, dt = await self._dec(USDC_MINT), await self._dec(position.mint)
        held = await self.rpc.get_token_balance_raw(self.owner, position.mint)
        if held <= 0:
            raise BrokerError("Keine Token mehr im Wallet – Verkauf nicht möglich")
        raw = held if fraction >= 0.999 else min(held, int(position.remaining_qty * fraction * 10**dt))

        def check(q: dict) -> None:   # Verkäufe werden nie wegen Impact blockiert (Kapitalschutz bei Rugs)
            if int(q["outAmount"]) <= 0:
                raise ImpactError("Quote ohne USDC-Ergebnis – Token evtl. nicht verkaufbar (Honeypot?)")

        sig, meta = await self._execute("sell", position.mint, position.mint, USDC_MINT, raw, check, client_order_id)
        qty = -self._token_delta(meta, position.mint) / 10**dt
        got = self._token_delta(meta, USDC_MINT) / 10**dq
        if qty <= 0:
            raise BrokerError(f"Transaktion {sig[:12]}… ohne erkennbaren Verkauf – Wallet prüfen")
        fee_usd, rent_usd = self._sol_costs(meta)
        refund = max(0.0, -rent_usd)
        gross = qty * ctx.price_usd if ctx.price_usd > 0 else got
        return Fill(side="sell", mint=position.mint, qty=qty, price=got / qty, usd_gross=gross,
                    usd_net=got - fee_usd + refund, fees_usd=fee_usd + max(0.0, gross - got), rent_usd=refund,
                    client_order_id=client_order_id, mode=self.mode, tx_sig=sig)
