"""Event-Bus: In-Memory (lokal/Tests) oder über Redis Pub/Sub (Docker, mehrere Prozesse)."""
from __future__ import annotations

import asyncio
import json
import logging
from collections import deque
from datetime import datetime
from typing import Any, AsyncIterator

from pydantic import BaseModel, Field

from app.core.models import utcnow

log = logging.getLogger(__name__)


class Event(BaseModel):
    type: str
    data: dict[str, Any] = {}
    ts: datetime = Field(default_factory=utcnow)


class EventBus:
    def __init__(self, history: int = 300):
        self._subs: set[asyncio.Queue] = set()
        self.history: deque[Event] = deque(maxlen=history)

    def subscribe_queue(self, maxsize: int = 1000) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=maxsize)
        self._subs.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue) -> None:
        self._subs.discard(q)

    async def subscribe(self) -> AsyncIterator[Event]:
        q = self.subscribe_queue()
        try:
            while True:
                yield await q.get()
        finally:
            self.unsubscribe(q)

    def _dispatch(self, ev: Event) -> None:
        self.history.append(ev)
        for q in list(self._subs):
            try:
                q.put_nowait(ev)
            except asyncio.QueueFull:  # langsamer Zuhörer verliert alte Events, der Bot blockiert nie
                try:
                    q.get_nowait()
                    q.put_nowait(ev)
                except (asyncio.QueueEmpty, asyncio.QueueFull):
                    pass

    async def publish(self, type: str, data: dict[str, Any] | None = None) -> None:
        self._dispatch(Event(type=type, data=data or {}))

    async def start(self) -> None:
        return None

    async def stop(self) -> None:
        return None


class RedisEventBus(EventBus):
    """Veröffentlicht jedes Event im Redis-Kanal und verteilt empfangene Events an lokale Zuhörer."""

    CHANNEL = "solana_ai_trader:events"

    def __init__(self, url: str, history: int = 300):
        super().__init__(history)
        import redis.asyncio as aioredis
        self.redis = aioredis.from_url(url, decode_responses=True)
        self._task: asyncio.Task | None = None

    async def start(self) -> None:
        await self.redis.ping()
        self._task = asyncio.create_task(self._listen())

    async def _listen(self) -> None:
        pubsub = self.redis.pubsub()
        await pubsub.subscribe(self.CHANNEL)
        try:
            async for msg in pubsub.listen():
                if msg.get("type") != "message":
                    continue
                try:
                    self._dispatch(Event.model_validate_json(msg["data"]))
                except ValueError:
                    log.warning("Ungültiges Event aus Redis verworfen")
        finally:
            await pubsub.unsubscribe(self.CHANNEL)

    async def publish(self, type: str, data: dict[str, Any] | None = None) -> None:
        ev = Event(type=type, data=data or {})
        try:
            await self.redis.publish(self.CHANNEL, ev.model_dump_json())
        except Exception as e:  # Redis weg -> lokal weiter, nichts geht verloren
            log.warning("Redis publish fehlgeschlagen (%s) – lokal verteilt", e)
            self._dispatch(ev)

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
        await self.redis.aclose()


def json_safe(obj: Any) -> Any:
    return json.loads(json.dumps(obj, default=str))
