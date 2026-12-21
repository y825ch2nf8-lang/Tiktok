"""Jupiter Swap API (nur Live-Trading).

Geprüft am 21.12.2026 gegen Primärquellen von Jupiter:
- OpenAPI-Datei: github.com/jup-ag/jupiter-quote-api-node, swagger.yaml (Server https://api.jup.ag/swap/v1,
  GET /quote, POST /swap, Feldnamen von QuoteResponse/SwapRequest/SwapResponse)
- Offizieller Client src/index.ts: mit API-Key → https://api.jup.ag/swap/v1 und Header 'x-api-key';
  ohne Key → https://lite-api.jup.ag/swap/v1.
Nicht verifizierbar (dev.jup.ag im Sandbox-Netz nicht erreichbar): Rate-Limits, Einheit von priceImpactPct.
Deshalb wird der Preisimpact selbst aus inAmount/outAmount gegen den Marktpreis berechnet.
"""
from __future__ import annotations

ENDPOINTS_VERIFIED = True
VERIFIED_SOURCE = ("OpenAPI swagger.yaml + src/index.ts aus github.com/jup-ag/jupiter-quote-api-node (21.12.2026)")
USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"


class JupiterError(Exception):
    pass


class Jupiter:
    def __init__(self, http, api_key: str | None, base_url: str = "https://api.jup.ag/swap/v1"):
        self.http, self.api_key, self.base = http, api_key, base_url.rstrip("/")

    def _headers(self) -> dict | None:
        return {"x-api-key": self.api_key} if self.api_key else None

    async def quote(self, input_mint: str, output_mint: str, amount: int, slippage_bps: int) -> dict:
        if amount <= 0:
            raise JupiterError("Betrag muss größer 0 sein")
        url = (f"{self.base}/quote?inputMint={input_mint}&outputMint={output_mint}&amount={int(amount)}"
               f"&slippageBps={int(slippage_bps)}&swapMode=ExactIn&restrictIntermediateTokens=true")
        q = await self.http.get_json(url, ttl=0, headers=self._headers())
        if not isinstance(q, dict) or not q.get("outAmount") or not q.get("routePlan"):
            raise JupiterError("Keine Route/Quote von Jupiter erhalten")
        return q

    async def swap_tx(self, quote: dict, user_pubkey: str, priority_max_lamports: int) -> dict:
        body = {"quoteResponse": quote, "userPublicKey": user_pubkey, "wrapAndUnwrapSol": True,
                "dynamicComputeUnitLimit": True,
                "prioritizationFeeLamports": {"priorityLevelWithMaxLamports": {
                    "priorityLevel": "high", "maxLamports": int(priority_max_lamports)}}}
        r = await self.http.post_json(f"{self.base}/swap", body, headers=self._headers())
        if not isinstance(r, dict) or not r.get("swapTransaction") or not r.get("lastValidBlockHeight"):
            raise JupiterError("Jupiter hat keine Swap-Transaktion geliefert")
        return r
