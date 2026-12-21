"""RugCheck (öffentlich, ohne Key). Liefert Mint/Freeze, Holder, LP-Status, Insider-Netzwerke, Risiken."""
from __future__ import annotations

BASE = "https://api.rugcheck.xyz/v1"


class RugCheck:
    def __init__(self, http):
        self.http = http

    async def report(self, mint: str) -> dict | None:
        d = await self.http.get_json(f"{BASE}/tokens/{mint}/report", ttl=300)
        return d if isinstance(d, dict) and d.get("mint") else None
