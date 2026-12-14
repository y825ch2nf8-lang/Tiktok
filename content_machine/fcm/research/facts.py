"""Fakten für Offline-Skripte (wenn weder Claude-Agent noch LLM-API ein Skript liefert).

Reihenfolge: data/accounts/<acc>/facts/<slug>.txt → config/facts/<slug>.txt → examples/*_facts.txt
(Stichwort-Treffer) → Wikipedia-Zusammenfassung (de, offizielle REST-API, Quelle wird vermerkt).
Ein Fakt pro Zeile. Ohne Fakten wird kein Skript erfunden – der Master fragt dann den script-writer.
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import List, Optional, Tuple

import requests

from ..config import resolve
from ..util import log, slugify

UA = {"User-Agent": "fcm-content-machine/1.0 (research; contact: repository owner)"}


def _read(p: Path) -> List[str]:
    return [l.strip("-• \t") for l in p.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]


STOP = {"warum", "wieso", "weshalb", "dein", "deine", "deiner", "deinem", "einen", "einem", "einer", "eines", "nicht",
        "immer", "wirklich", "eigentlich", "kannst", "können", "haben", "sind", "wird", "werden", "macht", "diese",
        "dieser", "unter", "über", "dich", "mich", "sich", "euch", "dein", "sehr", "auch", "noch", "doch", "oder", "aber",
        "dass", "wenn", "nach", "beim", "dann", "denn", "ohne", "eins", "zwei", "drei", "viele", "schneller", "mehr", "sekunden", "erklärt", "niemand", "jeder", "alle", "warum"}


def content_words(text: str) -> set:
    """Inhaltswörter (≥ 4 Buchstaben, ohne Frage-/Füllwörter), grob auf den Wortstamm gekürzt."""
    out = set()
    for w in re.findall(r"[a-zäöüß]{4,}", text.lower().replace("-", " ")):
        if w in STOP:
            continue
        out.add(w[:6])
    return out


def local_facts(idea: str, account: Optional[str] = None) -> Tuple[List[str], str]:
    slug = slugify(idea)
    dirs = ([resolve(f"data/accounts/{account}/facts")] if account else []) + [resolve("config/facts")]
    for d in dirs:
        p = d / f"{slug}.txt"
        if p.exists():
            return _read(p), str(p.relative_to(resolve(".")))
    # unscharf nur bei echter Themen-Übereinstimmung: mind. 2 gemeinsame Inhaltswörter (oder alle, wenn die Idee nur 1 hat)
    words = content_words(idea)
    best, best_n = None, 0
    for p in sorted(list(resolve("examples").glob("*_facts.txt")) + [x for d in dirs if d.exists() for x in d.glob("*.txt")]):
        n = len(words & content_words(p.stem.replace("_", " ")))
        if n > best_n:
            best, best_n = p, n
    if best and best_n >= min(2, len(words)):
        return _read(best), str(best.relative_to(resolve(".")))
    return [], ""


def topic_match(topic: str, body: str) -> Tuple[bool, List[str]]:
    """Passt der Inhalt zum Thema? Mindestens ein Inhaltswort des Themas muss im Text vorkommen."""
    t = content_words(topic)
    hits = sorted(t & content_words(body))
    return (bool(hits) or not t), hits


def wikipedia_facts(idea: str, lang: str = "de", max_facts: int = 6, timeout: float = 10) -> Tuple[List[str], str]:
    q = re.sub(r"^(warum|wie|was|wieso|weshalb|der|die|das)\s+", "", idea.strip().rstrip("?!."), flags=re.I)
    try:
        r = requests.get(f"https://{lang}.wikipedia.org/w/rest.php/v1/search/page", params={"q": q, "limit": 1},
                         headers=UA, timeout=timeout)
        r.raise_for_status()
        pages = r.json().get("pages", [])
        if not pages:
            return [], ""
        key = pages[0]["key"]
        s = requests.get(f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/{key}", headers=UA, timeout=timeout)
        s.raise_for_status()
        text = s.json().get("extract", "")
    except Exception as exc:
        log.info("Wikipedia nicht erreichbar (%s)", type(exc).__name__)
        return [], ""
    sents = [x.strip() for x in re.split(r"(?<=[.!?])\s+", text) if 25 <= len(x.strip()) <= 220]
    return sents[:max_facts], f"https://{lang}.wikipedia.org/wiki/{key}"


def find_facts(idea: str, account: Optional[str] = None, online: bool = True) -> Tuple[List[str], str]:
    facts, src = local_facts(idea, account)
    if len(facts) >= 3:
        return facts, src
    if online:
        facts, src = wikipedia_facts(idea)
        if len(facts) >= 3:
            return facts, src
    return [], ""
