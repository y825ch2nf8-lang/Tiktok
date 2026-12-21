"""Async-Datenbankverbindung."""
from __future__ import annotations

import asyncio
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.storage.tables import Base


class _SerializedSession:
    """Eine gemeinsame In-Memory-Verbindung verträgt keine parallelen Transaktionen → nacheinander."""

    def __init__(self, maker, lock: asyncio.Lock):
        self.maker, self.lock, self.s = maker, lock, None

    async def __aenter__(self) -> AsyncSession:
        await self.lock.acquire()
        try:
            self.s = self.maker()
            return await self.s.__aenter__()
        except BaseException:
            self.lock.release()
            raise

    async def __aexit__(self, *exc):
        try:
            return await self.s.__aexit__(*exc)
        finally:
            self.lock.release()


class Database:
    def __init__(self, url: str):
        self.url = url
        kw: dict = {}
        self._lock: asyncio.Lock | None = None
        if url.startswith("sqlite"):
            if ":memory:" in url or url.rstrip("/").endswith("sqlite+aiosqlite:"):
                kw = {"poolclass": StaticPool, "connect_args": {"check_same_thread": False}}
                self._lock = asyncio.Lock()
            else:
                path = url.split("///", 1)[-1]
                if path:
                    Path(path).parent.mkdir(parents=True, exist_ok=True)
        else:
            kw = {"pool_pre_ping": True, "pool_size": 5, "max_overflow": 5}
        self.engine = create_async_engine(url, **kw)
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False, class_=AsyncSession)

    async def init(self) -> None:
        async with self.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    def session(self):
        if self._lock is not None:
            return _SerializedSession(self.sessions, self._lock)
        return self.sessions()

    async def close(self) -> None:
        await self.engine.dispose()
