"""Datenmodelle, die zwischen Agenten/Schritten ausgetauscht werden (alle JSON-serialisierbar)."""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class TrendItem:
    title: str
    source: str
    score: float = 0.0             # normierter Quellen-Score 0..1
    url: str = ""
    category: str = ""
    meta: Dict[str, Any] = field(default_factory=dict)


# Layouts, die der Animations-Agent rendern kann
LAYOUTS = ("hook", "fact", "number", "list", "compare", "chart", "quote", "cta")


@dataclass
class Scene:
    text: str                      # gesprochener Text dieser Szene
    layout: str = "fact"           # siehe LAYOUTS
    headline: str = ""             # großes Wort/Satz auf dem Bildschirm (kurz!)
    sub: str = ""                  # kleine Zeile darunter
    number: str = ""               # für layout=number, z. B. "86 Mrd."
    items: List[str] = field(default_factory=list)          # list/compare/chart
    values: List[float] = field(default_factory=list)       # chart
    visual_prompt: str = ""        # Prompt für Bild-KI (englisch)
    icon: str = ""                 # brain|heart|money|clock|eye|bolt|globe|question|warning|star|rocket|chart
    sfx: str = ""                  # whoosh|pop|impact|riser|ding|tick (leer = automatisch)
    emphasis: List[str] = field(default_factory=list)       # Wörter, die in Untertiteln hervorgehoben werden
    start: float = 0.0             # wird nach dem Voice-over gesetzt
    end: float = 0.0


@dataclass
class Script:
    topic: str
    hook: str
    scenes: List[Scene]
    title: str = ""
    hook_style: str = "question"   # question|shock|number|myth|story|you
    category: str = ""
    cta: str = ""
    sources: List[str] = field(default_factory=list)
    hook_variants: List[str] = field(default_factory=list)
    music_mood: str = ""

    @property
    def full_text(self) -> str:
        return " ".join(s.text.strip() for s in self.scenes if s.text.strip())

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @staticmethod
    def from_dict(d: Dict[str, Any]) -> "Script":
        scenes = [Scene(**{k: v for k, v in s.items() if k in Scene.__dataclass_fields__}) for s in d["scenes"]]
        rest = {k: v for k, v in d.items() if k in Script.__dataclass_fields__ and k != "scenes"}
        rest.setdefault("hook", scenes[0].text if scenes else "")
        return Script(scenes=scenes, **rest)


@dataclass
class Word:
    text: str
    start: float
    end: float
    scene: int = 0


@dataclass
class VoiceTrack:
    path: str
    duration: float
    words: List[Word]
    provider: str
    sample_rate: int = 0


@dataclass
class ViralityReport:
    score: float
    breakdown: Dict[str, float]
    issues: List[str]
    suggestions: List[str]


@dataclass
class VideoFeatures:
    """Merkmale eines Videos, aus denen der Lernprozess Zusammenhänge mit der Performance ableitet."""
    hook_style: str
    category: str
    duration_bucket: str
    pacing: str
    music_mood: str
    voice: str
    theme: str
    caption_style: str
    scene_count: int
    words_per_second: float
    virality_score: float
