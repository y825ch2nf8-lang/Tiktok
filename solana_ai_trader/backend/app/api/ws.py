"""WebSocket /ws: schickt jedes Event des Bots sofort ans Dashboard (nur lesend, kein Token nötig)."""
from __future__ import annotations

import asyncio
import contextlib

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.events import Event, json_safe
from app.core.models import utcnow

router = APIRouter()
REPLAY = 50


def _msg(ev: Event, replay: bool = False) -> dict:
    return {"type": ev.type, "data": json_safe(ev.data), "ts": ev.ts.isoformat(), "replay": replay}


@router.websocket("/ws")
async def events(ws: WebSocket) -> None:
    orch = ws.app.state.orch
    await ws.accept()
    q = orch.bus.subscribe_queue()
    sender: asyncio.Task | None = None
    try:
        await ws.send_json({"type": "hello", "ts": utcnow().isoformat(), "replay": False,
                            "data": {"mode": getattr(orch.broker, "mode", "paper"), "running": orch.running}})
        for ev in list(orch.bus.history)[-REPLAY:]:
            await ws.send_json(_msg(ev, replay=True))

        async def pump() -> None:
            while True:
                await ws.send_json(_msg(await q.get()))

        sender = asyncio.create_task(pump())
        while True:  # hält die Verbindung; erkennt das Schließen durch den Browser
            await ws.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        orch.bus.unsubscribe(q)
        if sender:
            sender.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await sender
