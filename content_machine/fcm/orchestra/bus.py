"""Nachrichten-Bus: so reden die Agenten miteinander.

Jede Übergabe ist eine strukturierte Nachricht (SQLite-Tabelle `messages` + lesbare Kopie
data/accounts/<acc>/runs/<run>/messages.jsonl):

    sender → recipient · kind · subject · payload(JSON)

kind:
  task     Auftrag (Master → Agent)
  result   Ergebnis mit Artefakten (Agent → Master / nächster Agent)
  reject   Ablehnung mit Gründen (z. B. Viralitäts-Agent → Skript-Agent: „Hook zu schwach“)
  fix      Korrekturauftrag (QA → Schnitt: „Lautheit -17 LUFS“)
  insight  Erkenntnis aus echten Daten (Optimierung → alle)
  error    Fehler, den der Master behandeln muss

Claude-Code-Subagenten nutzen denselben Bus über die CLI (`python -m fcm bus …`), so sprechen
Python-Agenten und Claude-Agenten eine Sprache.
"""
from __future__ import annotations

import datetime as dt
import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

from ..analytics.store import Store
from ..config import resolve

KINDS = ("task", "result", "reject", "fix", "insight", "error")


@dataclass
class Message:
    sender: str
    recipient: str
    kind: str
    subject: str
    payload: Dict[str, Any] = field(default_factory=dict)
    run_id: str = ""
    account: str = ""
    ts: str = ""
    id: int = 0
    status: str = "new"


class Bus:
    def __init__(self, store: Optional[Store] = None, run_dir: Optional[Path] = None) -> None:
        self.store = store or Store()
        self.run_dir = run_dir

    def send(self, msg: Message) -> Message:
        if msg.kind not in KINDS:
            raise ValueError(f"unbekannte Nachrichtenart {msg.kind}")
        msg.ts = msg.ts or dt.datetime.now().isoformat(timespec="seconds")
        with self.store.conn() as c:
            cur = c.execute("INSERT INTO messages (ts, run_id, account, sender, recipient, kind, subject, payload, status)"
                            " VALUES (?,?,?,?,?,?,?,?,?)",
                            (msg.ts, msg.run_id, msg.account, msg.sender, msg.recipient, msg.kind, msg.subject,
                             json.dumps(msg.payload, ensure_ascii=False, default=str), msg.status))
            msg.id = int(cur.lastrowid)
        if self.run_dir:
            self.run_dir.mkdir(parents=True, exist_ok=True)
            with (self.run_dir / "messages.jsonl").open("a", encoding="utf-8") as f:
                f.write(json.dumps(asdict(msg), ensure_ascii=False, default=str) + "\n")
        return msg

    def query(self, recipient: Optional[str] = None, run_id: Optional[str] = None, kind: Optional[str] = None,
              status: Optional[str] = None, account: Optional[str] = None, limit: int = 200) -> List[Message]:
        q, args = "SELECT * FROM messages WHERE 1=1", []
        for col, val in (("recipient", recipient), ("run_id", run_id), ("kind", kind), ("status", status),
                         ("account", account)):
            if val is not None:
                if col == "recipient":
                    q += " AND (recipient=? OR recipient='all')"
                else:
                    q += f" AND {col}=?"
                args.append(val)
        q += " ORDER BY id DESC LIMIT ?"
        args.append(limit)
        with self.store.conn() as c:
            rows = [dict(r) for r in c.execute(q, args)]
        return [Message(**{**r, "payload": json.loads(r["payload"] or "{}")}) for r in reversed(rows)]

    def inbox(self, recipient: str, account: Optional[str] = None) -> List[Message]:
        return self.query(recipient=recipient, status="new", account=account)

    def ack(self, msg_id: int, status: str = "done") -> None:
        with self.store.conn() as c:
            c.execute("UPDATE messages SET status=? WHERE id=?", (status, msg_id))


def run_dir(account: str, run_id: str) -> Path:
    return resolve(f"data/accounts/{account}/runs/{run_id}")
