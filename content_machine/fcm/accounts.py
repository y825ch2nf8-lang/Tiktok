"""Mehrere TikTok-Accounts: config/accounts/<id>.yaml.

Jeder Account hat eigene Nische, eigenes Format (explainer | story), eigene Stimme/Farbwelt, eigenen
Posting-Plan, eigene Warteschlange, eigenes Playbook und eigene Ausgabe. Alles, was ein Account nicht
setzt, kommt aus config/default.yaml (+ local.yaml).

    id: kurz_erklaert
    name: "Kurz erklärt"
    handle: "@kurzerklaert"
    format: explainer
    overrides: {channel: {...}, voice: {...}, visuals: {...}}   # beliebige Teile der Hauptkonfiguration
    production: {videos_per_run: 1, min_idea_score: 50, min_virality_score: 70, ab_variants: 3}
    schedule: {timezone: "Europe/Berlin", slots: ["12:15", "18:40"], max_per_day: 2}
    posting: {mode: manual, privacy: SELF_ONLY, token_env: TIKTOK_TOKEN_KURZ_ERKLAERT}
"""
from __future__ import annotations

import copy
from pathlib import Path
from typing import Any, Dict, List

import yaml

from .config import Cfg, _merge, resolve
from .util import FcmError

DEFAULTS: Dict[str, Any] = {
    "format": "explainer",
    "production": {"videos_per_run": 1, "min_idea_score": 50, "min_virality_score": 70, "ab_variants": 3,
                   "max_script_rounds": 2, "max_qa_rounds": 2, "max_idea_candidates": 6},
    "schedule": {"timezone": "Europe/Berlin", "slots": ["12:15", "18:40"], "max_per_day": 2,
                 "use_learned_hours": True},
    "posting": {"mode": "manual", "privacy": "SELF_ONLY", "token_env": "", "allow_comments": True},
    "research": {"seeds": "config/seeds.yaml"},
    "overrides": {},
}


class Account(dict):
    @property
    def id(self) -> str:
        return self["id"]

    def dir(self, *parts: str) -> Path:
        p = resolve("data/accounts") / self.id
        for x in parts:
            p = p / x
        return p

    def output_dir(self) -> Path:
        return resolve("output") / self.id

    def cfg(self, base: Cfg) -> Cfg:
        """Hauptkonfiguration mit den Account-Überschreibungen."""
        c = Cfg(_merge(base, self.get("overrides") or {}))
        c["export"] = dict(c["export"], output_dir=str(self.output_dir()))
        c["script"] = dict(c["script"], min_virality_score=self["production"]["min_virality_score"])
        c["account"] = {"id": self.id, "name": self.get("name", self.id), "format": self["format"]}
        return c


def load_account(ref: str) -> Account:
    path = Path(ref) if ref.endswith((".yaml", ".yml")) else resolve(f"config/accounts/{ref}.yaml")
    if not path.exists():
        raise FcmError(f"Account nicht gefunden: {ref} (erwartet {path})")
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    acc = Account(_merge(copy.deepcopy(DEFAULTS), data))
    acc.setdefault("id", path.stem)
    if acc["format"] not in ("explainer", "story"):
        raise FcmError(f"{acc.id}: format muss explainer oder story sein")
    if acc["posting"]["mode"] not in ("manual", "tiktok_api"):
        raise FcmError(f"{acc.id}: posting.mode muss manual oder tiktok_api sein")
    for d in ("queue", "metrics_import", "runs", "facts"):
        acc.dir(d).mkdir(parents=True, exist_ok=True)
    return acc


def list_accounts() -> List[Account]:
    return [load_account(p.stem) for p in sorted(resolve("config/accounts").glob("*.yaml"))]
