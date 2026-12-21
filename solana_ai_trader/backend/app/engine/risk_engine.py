"""Risk-Engine: Tagesverlust, Gesamtverlust (Not-Aus), Verlustserie, Positionslimit. Zustand übersteht Neustarts."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Awaitable, Callable
from zoneinfo import ZoneInfo

from app.core.models import RiskStatus, utcnow
from app.core.settings import Settings

log = logging.getLogger(__name__)
KV_KEY = "risk_state"
Notify = Callable[[str, str, dict], Awaitable[None]]


class RiskEngine:
    def __init__(self, settings: Settings, repo, eur_usd: Callable[[], float], notify: Notify | None = None):
        self.s, self.repo, self.eur_usd, self.notify = settings, repo, eur_usd, notify
        self.tz = ZoneInfo(settings.risk.timezone)
        self.state: dict = {}

    # --- Zustand ---------------------------------------------------------------------------
    def _day(self, now: datetime) -> str:
        return now.astimezone(self.tz).date().isoformat()

    def _next_midnight(self, now: datetime) -> datetime:
        local = now.astimezone(self.tz)
        return (local + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)

    async def load(self, start_equity_usd: float, now: datetime | None = None) -> None:
        now = now or utcnow()
        stored = await self.repo.get_kv(KV_KEY)
        self.state = stored or {"status": RiskStatus.NORMAL.value, "reason": "", "paused_until": None,
                                "pause_kind": None, "day": self._day(now), "day_start_equity": start_equity_usd,
                                "start_equity": start_equity_usd, "loss_streak": 0}
        if not stored:
            await self._save()

    async def _save(self) -> None:
        await self.repo.set_kv(KV_KEY, self.state)

    async def _event(self, kind: str, message: str, data: dict | None = None) -> None:
        log.warning("Risiko: %s – %s", kind, message)
        await self.repo.add_risk_event(kind, message, data or {})
        if self.notify:
            await self.notify(kind, message, data or {})

    def _refresh(self, now: datetime) -> None:
        st = self.state
        if st.get("status") == RiskStatus.PAUSED.value and st.get("paused_until"):
            if now >= datetime.fromisoformat(st["paused_until"]):
                st.update(status=RiskStatus.NORMAL.value, reason="Pause beendet", paused_until=None, pause_kind=None)

    def status(self, now: datetime | None = None) -> RiskStatus:
        self._refresh(now or utcnow())
        return RiskStatus(self.state.get("status", RiskStatus.NORMAL.value))

    @property
    def reason(self) -> str:
        return self.state.get("reason", "")

    # --- Eingänge --------------------------------------------------------------------------
    async def on_equity(self, equity_usd: float, now: datetime | None = None) -> None:
        now = now or utcnow()
        st, eur = self.state, self.eur_usd() or self.s.eur_usd_fallback
        before = (st.get("status"), st.get("reason"))
        self._refresh(now)
        if self._day(now) != st.get("day"):
            st["day"], st["day_start_equity"] = self._day(now), equity_usd
        total_loss_eur = (st["start_equity"] - equity_usd) / eur
        daily_loss_eur = (st["day_start_equity"] - equity_usd) / eur
        if st["status"] == RiskStatus.KILLED.value:
            pass
        elif total_loss_eur >= self.s.risk.total_loss_kill_eur:
            st.update(status=RiskStatus.KILLED.value, paused_until=None, pause_kind=None,
                      reason=f"Gesamtverlust {total_loss_eur:.2f} € ≥ {self.s.risk.total_loss_kill_eur:.0f} € – Not-Aus")
            await self._event("kill_switch", st["reason"], {"equity_usd": equity_usd})
        elif st["status"] == RiskStatus.PAUSED.value:
            pass
        elif daily_loss_eur >= self.s.risk.daily_loss_limit_eur:
            until = self._next_midnight(now)
            st.update(status=RiskStatus.PAUSED.value, paused_until=until.isoformat(), pause_kind="daily",
                      reason=f"Tagesverlust {daily_loss_eur:.2f} € ≥ {self.s.risk.daily_loss_limit_eur:.0f} € – "
                             f"Pause bis {until:%d.%m. %H:%M}")
            await self._event("daily_limit", st["reason"], {"equity_usd": equity_usd})
        elif (daily_loss_eur >= self.s.risk.daily_loss_limit_eur * 0.5
              or total_loss_eur >= self.s.risk.total_loss_kill_eur * 0.5):
            st.update(status=RiskStatus.CAUTION.value,
                      reason=f"Vorsicht: heute {daily_loss_eur:.2f} €, gesamt {total_loss_eur:.2f} € Verlust")
        else:
            st.update(status=RiskStatus.NORMAL.value, reason="")
        if (st.get("status"), st.get("reason")) != before:
            await self._save()

    async def on_trade_closed(self, pnl_usd: float, now: datetime | None = None) -> None:
        now = now or utcnow()
        st = self.state
        st["loss_streak"] = st.get("loss_streak", 0) + 1 if pnl_usd < 0 else 0
        if st["loss_streak"] >= self.s.risk.loss_streak and st.get("status") in (RiskStatus.NORMAL.value,
                                                                                  RiskStatus.CAUTION.value):
            until = now + timedelta(hours=self.s.risk.loss_streak_pause_h)
            st.update(status=RiskStatus.PAUSED.value, paused_until=until.isoformat(), pause_kind="streak",
                      reason=f"{st['loss_streak']} Verluste in Folge – Pause bis {until.astimezone(self.tz):%H:%M}",
                      loss_streak=0)
            await self._event("loss_streak", st["reason"])
        await self._save()

    def approve(self, size_usd: float, open_count: int, now: datetime | None = None) -> tuple[bool, str, float]:
        st = self.status(now)
        if st == RiskStatus.KILLED:
            return False, f"Not-Aus aktiv: {self.reason}", 0.0
        if st == RiskStatus.PAUSED:
            return False, f"Pause: {self.reason}", 0.0
        if open_count >= self.s.risk.max_open_positions:
            return False, "Maximale Anzahl offener Positionen erreicht", 0.0
        if size_usd <= 0:
            return False, "Positionsgröße 0", 0.0
        if st == RiskStatus.CAUTION:
            return True, "Vorsicht-Modus: halbe Größe", size_usd * 0.5
        return True, "ok", size_usd

    async def kill(self, reason: str) -> None:
        self.state.update(status=RiskStatus.KILLED.value, reason=f"Not-Aus: {reason}", paused_until=None)
        await self._save()
        await self._event("kill_switch", self.state["reason"])

    async def resume(self) -> None:
        """Manuell fortsetzen. Liegt der Gesamtverlust weiter über der Grenze, greift der Not-Aus sofort wieder."""
        self.state.update(status=RiskStatus.NORMAL.value, reason="manuell fortgesetzt", paused_until=None,
                          pause_kind=None, loss_streak=0)
        await self._save()
        await self._event("resume", "Trading manuell fortgesetzt")

    def snapshot(self) -> dict:
        return {**self.state, "status": self.status().value}
