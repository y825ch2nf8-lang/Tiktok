"""Performance-Agent (Werkzeugseite): SQLite-Speicher für produzierte Videos und echte Kennzahlen."""
from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

from ..config import resolve

SCHEMA = """
CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY, created TEXT, title TEXT, topic TEXT, category TEXT, hook_style TEXT,
  duration REAL, virality REAL, features TEXT, path TEXT, run_dir TEXT, platform_ids TEXT DEFAULT '{}',
  demo INTEGER DEFAULT 0, account TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT, video_id TEXT, platform TEXT, captured_at TEXT, posted_at TEXT,
  views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, saves INTEGER, follows INTEGER,
  avg_watch_seconds REAL, avg_watch_pct REAL, completion_rate REAL, source TEXT,
  UNIQUE(video_id, platform, captured_at)
);
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, account TEXT, video_id TEXT, sha256 TEXT, caption_hash TEXT,
  mode TEXT, status TEXT, scheduled_at TEXT, posted_at TEXT, platform_post_id TEXT, bundle TEXT,
  detail TEXT, created TEXT
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, run_id TEXT, account TEXT, sender TEXT, recipient TEXT,
  kind TEXT, subject TEXT, payload TEXT, status TEXT DEFAULT 'new'
);
"""
MIGRATIONS = [("videos", "account", "TEXT DEFAULT ''")]
METRIC_FIELDS = ["views", "likes", "comments", "shares", "saves", "follows", "avg_watch_seconds", "avg_watch_pct",
                 "completion_rate"]


class Store:
    def __init__(self, path: Optional[Path] = None) -> None:
        self.path = Path(path or resolve("data/fcm.sqlite"))
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.conn() as c:
            c.executescript(SCHEMA)
            for table, col, typ in MIGRATIONS:          # ältere Datenbanken nachrüsten
                if col not in {r[1] for r in c.execute(f"PRAGMA table_info({table})")}:
                    c.execute(f"ALTER TABLE {table} ADD COLUMN {col} {typ}")

    @contextmanager
    def conn(self) -> Iterator[sqlite3.Connection]:
        c = sqlite3.connect(self.path)
        c.row_factory = sqlite3.Row
        try:
            yield c
            c.commit()
        finally:
            c.close()

    def add_video(self, vid: str, **kw: Any) -> None:
        kw = {k: (json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v) for k, v in kw.items()}
        cols = ["id"] + list(kw)
        with self.conn() as c:
            c.execute(f"INSERT OR REPLACE INTO videos ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})",
                      [vid] + list(kw.values()))

    def add_metrics(self, video_id: str, platform: str, captured_at: str, source: str = "manual",
                    posted_at: str = "", **m: Any) -> None:
        vals = [m.get(f) for f in METRIC_FIELDS]
        with self.conn() as c:
            c.execute(f"INSERT OR REPLACE INTO metrics (video_id, platform, captured_at, posted_at, source, "
                      f"{','.join(METRIC_FIELDS)}) VALUES (?,?,?,?,?,{','.join('?' * len(METRIC_FIELDS))})",
                      [video_id, platform, captured_at, posted_at, source] + vals)

    def videos(self, account: Optional[str] = None) -> List[Dict[str, Any]]:
        q, args = "SELECT * FROM videos", []
        if account is not None:
            q, args = q + " WHERE account=?", [account]
        with self.conn() as c:
            rows = [dict(r) for r in c.execute(q + " ORDER BY created", args)]
        for r in rows:
            r["features"] = json.loads(r["features"] or "{}")
            r["platform_ids"] = json.loads(r["platform_ids"] or "{}")
        return rows

    def latest_metrics(self, account: Optional[str] = None) -> List[Dict[str, Any]]:
        """Jeweils letzter Snapshot pro Video und Plattform."""
        q = """SELECT m.* FROM metrics m JOIN (SELECT video_id, platform, MAX(captured_at) mx FROM metrics
               GROUP BY video_id, platform) l ON m.video_id=l.video_id AND m.platform=l.platform AND m.captured_at=l.mx"""
        args: List[Any] = []
        if account is not None:
            q += " JOIN videos v ON v.id=m.video_id WHERE v.account=?"
            args = [account]
        with self.conn() as c:
            return [dict(r) for r in c.execute(q, args)]

    # ---- Posting-Register (verhindert doppelte Veröffentlichungen)
    def add_post(self, **kw: Any) -> int:
        cols = list(kw)
        with self.conn() as c:
            cur = c.execute(f"INSERT INTO posts ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})", list(kw.values()))
            return int(cur.lastrowid)

    def update_post(self, post_id: int, **kw: Any) -> None:
        with self.conn() as c:
            c.execute(f"UPDATE posts SET {','.join(k + '=?' for k in kw)} WHERE id=?", list(kw.values()) + [post_id])

    def posts(self, account: Optional[str] = None, status: Optional[str] = None) -> List[Dict[str, Any]]:
        q, args = "SELECT * FROM posts WHERE 1=1", []
        if account is not None:
            q, args = q + " AND account=?", args + [account]
        if status is not None:
            q, args = q + " AND status=?", args + [status]
        with self.conn() as c:
            return [dict(r) for r in c.execute(q + " ORDER BY id", args)]

    def find_video(self, key: str) -> Optional[str]:
        """Video über ID, Plattform-ID oder (unscharf) über den Titel finden."""
        key_l = key.strip().lower()
        vids = self.videos()
        for v in vids:
            if v["id"] == key or key in v["platform_ids"].values():
                return v["id"]
        for v in vids:
            t = (v["title"] or "").lower()
            if t and (t in key_l or key_l in t):
                return v["id"]
        return None

    def delete_demo(self) -> int:
        with self.conn() as c:
            ids = [r[0] for r in c.execute("SELECT id FROM videos WHERE demo=1")]
            c.executemany("DELETE FROM metrics WHERE video_id=?", [(i,) for i in ids])
            c.execute("DELETE FROM videos WHERE demo=1")
        return len(ids)
