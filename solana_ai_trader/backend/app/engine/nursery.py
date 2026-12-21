"""Kinderstube: neue Token warten hier, bis sie alt genug für eine faire Prüfung sind (Ansatz „früh, aber geprüft“)."""
from __future__ import annotations

from datetime import datetime, timedelta

from pydantic import BaseModel

from app.core.models import Candidate, utcnow
from app.core.settings import Settings


class NurseryEntry(BaseModel):
    candidate: Candidate
    added_at: datetime
    checks: int = 0
    last_check: datetime | None = None
    last_action: str | None = None


class Nursery:
    def __init__(self, settings: Settings):
        self.s = settings.nursery
        self.entries: dict[str, NurseryEntry] = {}
        self.dropped: dict[str, str] = {}

    def _age_min(self, e: NurseryEntry, now: datetime) -> float:
        born = e.candidate.created_at or e.candidate.first_seen
        return (now - born).total_seconds() / 60

    def add(self, c: Candidate, now: datetime | None = None) -> bool:
        now = now or utcnow()
        if c.mint in self.dropped:
            return False
        e = self.entries.get(c.mint)
        if e:
            e.candidate.found_via |= c.found_via
            e.candidate.pool = e.candidate.pool or c.pool
            e.candidate.created_at = e.candidate.created_at or c.created_at
            return False
        self.entries[c.mint] = NurseryEntry(candidate=c, added_at=now)
        if len(self.entries) > self.s.max_size:
            oldest = min(self.entries.values(), key=lambda x: x.added_at)
            self.entries.pop(oldest.candidate.mint, None)
        return True

    def expire(self, now: datetime) -> None:
        for mint, e in list(self.entries.items()):
            if self._age_min(e, now) > self.s.max_age_h * 60 or e.checks >= self.s.max_checks:
                self.entries.pop(mint, None)

    def due(self, now: datetime | None = None) -> list[Candidate]:
        now = now or utcnow()
        self.expire(now)
        out = []
        for e in self.entries.values():
            known_age = e.candidate.created_at is not None
            if known_age and self._age_min(e, now) < self.s.min_age_min:
                continue
            if e.last_check and now - e.last_check < timedelta(minutes=self.s.recheck_min):
                continue
            out.append(e.candidate)
        return sorted(out, key=lambda c: -len(c.found_via))

    def mark_checked(self, mint: str, now: datetime | None = None, created_at: datetime | None = None,
                     action: str | None = None) -> None:
        e = self.entries.get(mint)
        if not e:
            return
        e.checks += 1
        e.last_check = now or utcnow()
        e.last_action = action
        if created_at and not e.candidate.created_at:
            e.candidate.created_at = created_at

    def drop(self, mint: str, reason: str) -> None:
        self.entries.pop(mint, None)
        self.dropped[mint] = reason
        if len(self.dropped) > 5000:
            self.dropped.pop(next(iter(self.dropped)))

    def snapshot(self, now: datetime | None = None) -> list[dict]:
        now = now or utcnow()
        return [{"mint": e.candidate.mint, "symbol": e.candidate.symbol, "age_min": round(self._age_min(e, now), 1),
                 "checks": e.checks, "found_via": sorted(e.candidate.found_via), "last_action": e.last_action,
                 "liquidity_usd": e.candidate.liquidity_usd}
                for e in sorted(self.entries.values(), key=lambda x: x.added_at, reverse=True)]
