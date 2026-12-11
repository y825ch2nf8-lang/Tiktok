"""SEO-Agent (Werkzeugseite): Titel, Caption, Hashtags und YouTube-Metadaten.

Ohne LLM regelbasiert. Der Claude-Code-Subagent `seo-optimizer` kann seo.json im Run-Ordner
überschreiben – die Pipeline übernimmt dann seine Version.
"""
from __future__ import annotations

import re
from typing import Dict, List

from ..config import Cfg
from ..models import Script

BASE_TAGS = ["wissen", "lernenmittiktok", "fakten", "erklärt"]
CATEGORY_TAGS: Dict[str, List[str]] = {
    "Psychologie": ["psychologie", "psychologiefakten", "mindset"],
    "Wissenschaft": ["wissenschaft", "science", "physik"],
    "Geld": ["geld", "finanzen", "sparen"],
    "Technik": ["technik", "tech", "technologie"],
    "KI": ["ki", "künstlicheintelligenz", "ai"],
    "Geschichte": ["geschichte", "history", "historisch"],
    "Natur": ["natur", "tiere", "tierfakten"],
    "Körper": ["körper", "gesundheit", "biologie"],
}
STOP = set("der die das und ist ein eine einen du es in zu den dem mit nicht auf für sich von dass wie sie er wir "
           "ich auch so aber hat haben wird werden kann noch nur mal oder wenn als bei dein deine dir dich was warum "
           "weil sind war wurde dann denn doch schon mehr sehr hier jetzt diese dieser dieses".split())


def keywords(text: str, n: int = 8) -> List[str]:
    words = re.findall(r"[A-Za-zÄÖÜäöüß]{4,}", text)
    freq: Dict[str, int] = {}
    for w in words:
        lw = w.lower()
        if lw in STOP:
            continue
        freq[lw] = freq.get(lw, 0) + (2 if w[0].isupper() else 1)
    return [w for w, _ in sorted(freq.items(), key=lambda x: -x[1])[:n]]


def build(script: Script, cfg: Cfg, playbook: dict | None = None, duration: float = 0.0) -> dict:
    playbook = playbook or {}
    kws = keywords(script.topic + " " + script.full_text)
    tags = list(dict.fromkeys(
        [re.sub(r"\W", "", k) for k in kws[:2]] + CATEGORY_TAGS.get(script.category, [])[:2] + BASE_TAGS))
    tags = [t for t in tags if t][: int(cfg.export.max_hashtags)]
    hook = script.scenes[0].text.strip()
    title = script.title or script.topic
    caption = f"{hook} 🤯\n\n{title} – erklärt in {int(round(duration or 40))} Sekunden.\n" \
              f"Schreib in die Kommentare, was ich als Nächstes erklären soll 👇"
    caption = caption[:2000] + "\n\n" + " ".join(f"#{t}" for t in tags)
    yt_title = (title if len(title) <= 80 else title[:77] + "…") + " #shorts"
    desc_lines = [hook, "", script.full_text[:600], ""]
    if script.sources:
        desc_lines += ["Quellen:"] + [f"- {s}" for s in script.sources] + [""]
    desc_lines.append(" ".join(f"#{t}" for t in tags))
    best_hours = playbook.get("best_post_hours") or [18, 19, 20]
    return {
        "tiktok": {"caption": caption, "hashtags": tags, "cover_text": (script.scenes[0].headline or title)[:40]},
        "youtube_shorts": {"title": yt_title[:100], "description": "\n".join(desc_lines)[:4900],
                           "tags": list(dict.fromkeys(kws + tags))[:15]},
        "keywords": kws,
        "posting": {"recommended_hours_local": best_hours,
                    "note": "Upload erfolgt manuell – die Maschine veröffentlicht nichts automatisch."},
    }
