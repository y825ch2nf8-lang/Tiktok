"""Figuren-Sheet: jede Figur einer story.json in 4 Mimiken + Unterscheidbarkeits-Check.

    python -m fcm story-sheet examples/story_kasse.json  →  <story>_figuren.png

Prüft: gültige Look-Werte, Figuren auf einen Blick unterscheidbar (Frisur/Oberteil/Farbe),
Untertitel-Farben verschieden und auf Weiß-Kontur lesbar.
"""
from __future__ import annotations

import colorsys
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw, ImageFont

from . import cartoon

HAIR = ("short", "ponytail", "long", "bun", "curly", "bald", "cap", "fade", "wild", "beanie")
TOPS = ("tshirt", "uniform", "cardigan", "shirt_tie", "hoodie", "tracksuit", "coat")
GLASSES = (None, "round", "square")
SHOW = ("neutral", "happy", "shocked", "angry")


def _hsv(hexc: str) -> Tuple[float, float, float]:
    r, g, b = cartoon.hexc(hexc)[:3]
    return colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)


def _dist(a: str, b: str) -> float:
    ha, sa, va = _hsv(a)
    hb, sb, vb = _hsv(b)
    dh = min(abs(ha - hb), 1 - abs(ha - hb)) * 2
    return dh * min(sa, sb) + abs(va - vb) * 0.6 + abs(sa - sb) * 0.4


def check_cast(story: Dict) -> List[str]:
    issues = []
    chars = {k: v for k, v in story.get("characters", {}).items() if not v.get("pov")}
    for cid, c in chars.items():
        L = {**cartoon.DEFAULT_LOOK, **c.get("look", {})}
        if L["hair"] not in HAIR:
            issues.append(f"{cid}: hair '{L['hair']}' gibt es nicht ({', '.join(HAIR)})")
        if L["top"] not in TOPS:
            issues.append(f"{cid}: top '{L['top']}' gibt es nicht ({', '.join(TOPS)})")
        if L["glasses"] not in GLASSES:
            issues.append(f"{cid}: glasses '{L['glasses']}' gibt es nicht (round, square)")
        _, _, v = _hsv(c.get("color", "#FFFFFF"))
        if v < 0.55:
            issues.append(f"{cid}: Untertitel-Farbe {c.get('color')} zu dunkel für die schwarze Kontur")
    ids = list(chars)
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            la = {**cartoon.DEFAULT_LOOK, **chars[a].get("look", {})}
            lb = {**cartoon.DEFAULT_LOOK, **chars[b].get("look", {})}
            same = sum([la["hair"] == lb["hair"], la["top"] == lb["top"], _dist(la["top_color"], lb["top_color"]) < 0.25,
                        _dist(la["hair_color"], lb["hair_color"]) < 0.2])
            if same >= 3:
                issues.append(f"{a} und {b} sehen sich zu ähnlich (Frisur/Oberteil/Farben) – Silhouette ändern")
            if _dist(chars[a].get("color", "#FFFFFF"), chars[b].get("color", "#FFFFFF")) < 0.2:
                issues.append(f"{a} und {b} haben fast gleiche Untertitel-Farben")
    return issues


def render_sheet(story: Dict, out: Path) -> Path:
    chars = {k: v for k, v in story.get("characters", {}).items() if not v.get("pov")}
    cw, ch = 190, 500
    W, H = cw * len(SHOW) + 40, (ch + 70) * max(1, len(chars)) + 20
    img = Image.new("RGB", (W, H), (236, 238, 244))
    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype(str(Path(cartoon.__file__).resolve().parents[2] / "assets/fonts/Inter-ExtraBold.otf"), 30)
    except Exception:
        font = ImageFont.load_default()
    y = 10
    for cid, c in chars.items():
        d.text((20, y), f"{c.get('name', cid)}", fill=cartoon.hexc(c.get("color", "#222222"))[:3], font=font,
               stroke_width=3, stroke_fill=(20, 20, 26))
        for i, e in enumerate(SHOW):
            spr = cartoon.draw_character(c.get("look", {}), e, "open" if e == "shocked" else "closed")
            spr = spr.resize((cw, int(cw * spr.height / spr.width)))
            img.paste(spr, (20 + i * cw, y + 50), spr)
        y += ch + 70
    img.save(out)
    return out
