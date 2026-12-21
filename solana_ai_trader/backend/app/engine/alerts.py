"""Alarme: Log, Dashboard (Event-Bus) und optional Telegram (Bot API sendMessage)."""
from __future__ import annotations

import asyncio
import logging

log = logging.getLogger(__name__)
NOTIFY_TYPES = {"alert", "position.opened", "position.closed", "risk.changed"}


class Alerter:
    def __init__(self, settings, bus, http=None):
        self.s, self.bus, self.http = settings, bus, http
        self._task: asyncio.Task | None = None

    @property
    def telegram_enabled(self) -> bool:
        return bool(self.s.telegram_bot_token and self.s.telegram_chat_id and self.http)

    async def risk_notify(self, kind: str, message: str, data: dict) -> None:
        await self.bus.publish("alert", {"level": "critical" if kind in ("kill_switch", "daily_limit") else "warning",
                                         "kind": kind, "message": message})

    async def start(self) -> None:
        self._task = asyncio.create_task(self._run())

    async def _run(self) -> None:
        async for ev in self.bus.subscribe():
            if ev.type not in NOTIFY_TYPES:
                continue
            text = self._format(ev.type, ev.data)
            log.info("Alarm: %s", text)
            if self.telegram_enabled:
                await self.send_telegram(text)

    def _format(self, typ: str, d: dict) -> str:
        if typ == "position.opened":
            return f"🟢 Kauf ({d.get('mode')}): {d.get('symbol')} für {d.get('size_usd')} $"
        if typ == "position.closed":
            return f"🔴 Verkauf: {d.get('symbol')} PnL {d.get('pnl_usd')} $ – {d.get('reason')}"
        return f"⚠️ {d.get('message', typ)}"

    async def send_telegram(self, text: str) -> None:
        url = f"https://api.telegram.org/bot{self.s.telegram_bot_token}/sendMessage"
        try:
            await self.http.post_json(url, {"chat_id": self.s.telegram_chat_id, "text": text[:4000]})
        except Exception as e:  # Alarme dürfen den Bot nie stoppen
            log.warning("Telegram-Alarm fehlgeschlagen: %s", type(e).__name__)

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
