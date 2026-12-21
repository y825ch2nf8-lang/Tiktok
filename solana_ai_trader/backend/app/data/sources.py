"""Bündelt alle Datenquellen auf einem gemeinsamen HTTP-Client."""
from __future__ import annotations

from app.data.dexscreener import DexScreener
from app.data.geckoterminal import GeckoTerminal
from app.data.http import AsyncHttp
from app.data.rugcheck import RugCheck
from app.data.solana_rpc import SolanaRpc


class Sources:
    def __init__(self, settings, http: AsyncHttp | None = None):
        self.http = http or AsyncHttp()
        self.dex = DexScreener(self.http)
        self.gt = GeckoTerminal(self.http)
        self.rugcheck = RugCheck(self.http)
        self.rpc = SolanaRpc(self.http, settings.solana_rpc_url)

    async def aclose(self) -> None:
        await self.http.aclose()
