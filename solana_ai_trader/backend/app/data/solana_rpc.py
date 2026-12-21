"""Solana JSON-RPC (Standard-Methoden). Doku: https://solana.com/docs/rpc"""
from __future__ import annotations

import itertools
from typing import Any

TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"


class RpcError(Exception):
    pass


class SolanaRpc:
    def __init__(self, http, url: str):
        self.http, self.url = http, url
        self._ids = itertools.count(1)

    async def call(self, method: str, params: list | None = None) -> Any:
        body = {"jsonrpc": "2.0", "id": next(self._ids), "method": method, "params": params or []}
        d = await self.http.post_json(self.url, body)
        if not isinstance(d, dict):
            raise RpcError(f"{method}: keine Antwort vom RPC")
        if d.get("error"):
            err = d["error"]
            raise RpcError(f"{method}: {err.get('message', err)}")
        return d.get("result")

    async def get_mint_info(self, mint: str) -> dict | None:
        res = await self.call("getAccountInfo", [mint, {"encoding": "jsonParsed", "commitment": "confirmed"}])
        val = (res or {}).get("value")
        if not val:
            return None
        parsed = (val.get("data") or {}).get("parsed") or {}
        info = dict(parsed.get("info") or {})
        owner = val.get("owner")
        info["program"] = {TOKEN_PROGRAM: "spl-token", TOKEN_2022_PROGRAM: "token-2022"}.get(owner, owner)
        return info

    async def get_balance(self, pubkey: str) -> int:
        res = await self.call("getBalance", [pubkey, {"commitment": "confirmed"}])
        return int((res or {}).get("value") or 0)

    async def get_token_balance(self, owner: str, mint: str) -> float:
        res = await self.call("getTokenAccountsByOwner",
                              [owner, {"mint": mint}, {"encoding": "jsonParsed", "commitment": "confirmed"}])
        total = 0.0
        for acc in (res or {}).get("value") or []:
            amt = (((acc.get("account") or {}).get("data") or {}).get("parsed") or {}).get("info", {}) \
                .get("tokenAmount", {})
            total += float(amt.get("uiAmount") or 0)
        return total

    async def get_token_balance_raw(self, owner: str, mint: str) -> int:
        """Summe der Token-Konten in kleinsten Einheiten (exakt, ohne Rundung)."""
        res = await self.call("getTokenAccountsByOwner",
                              [owner, {"mint": mint}, {"encoding": "jsonParsed", "commitment": "confirmed"}])
        total = 0
        for acc in (res or {}).get("value") or []:
            amt = (((acc.get("account") or {}).get("data") or {}).get("parsed") or {}).get("info", {}) \
                .get("tokenAmount", {})
            total += int(amt.get("amount") or 0)
        return total

    async def get_block_height(self) -> int:
        return int(await self.call("getBlockHeight", [{"commitment": "confirmed"}]) or 0)

    async def send_transaction(self, tx_b64: str, skip_preflight: bool = False, max_retries: int = 2) -> str:
        return await self.call("sendTransaction", [tx_b64, {"encoding": "base64", "skipPreflight": skip_preflight,
                                                            "preflightCommitment": "confirmed",
                                                            "maxRetries": max_retries}])

    async def get_signature_statuses(self, signatures: list[str]) -> list[dict | None]:
        res = await self.call("getSignatureStatuses", [signatures, {"searchTransactionHistory": False}])
        return list((res or {}).get("value") or [])

    async def get_transaction(self, signature: str) -> dict | None:
        return await self.call("getTransaction", [signature, {"encoding": "jsonParsed", "commitment": "confirmed",
                                                              "maxSupportedTransactionVersion": 0}])
