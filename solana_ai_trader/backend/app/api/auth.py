"""Schutz für Steueraktionen: Authorization: Bearer <API_TOKEN>."""
from __future__ import annotations

import hmac

from fastapi import HTTPException, Request


async def require_token(request: Request) -> None:
    expected = request.app.state.orch.s.api_token or ""
    if not expected:
        raise HTTPException(503, "API_TOKEN ist nicht gesetzt – Steueraktionen sind gesperrt. "
                                 "Setze API_TOKEN in der .env oder starte über `python -m app run`.")
    header = request.headers.get("authorization", "")
    scheme, _, given = header.partition(" ")
    if scheme.lower() != "bearer" or not hmac.compare_digest(given.strip().encode(), expected.encode()):
        raise HTTPException(401, "Falscher oder fehlender API-Token", headers={"WWW-Authenticate": "Bearer"})
