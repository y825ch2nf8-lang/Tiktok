"""Stil E „Story-Illustration“ für den Story-Renderer: Figuren und Kulissen mit skia (figstyle), Ausgabe als PIL-RGBA.

Aktiv, wenn die story.json `"style": "E"` setzt. Figuren tragen dann ein `figure`-Dict (Felder wie in
figstyle.CHARS), Kulissen heißen `parking`, `street`, `bon` (siehe docs/STORY_FORMAT.md).
"""
from __future__ import annotations

from pathlib import Path
from typing import Dict, Optional, Tuple

import numpy as np
import skia
from PIL import Image

from . import figstyle as F
from .cartoon import SH, SW

STYLE = F.STYLES["E"]
FOOT = 905                                    # Fußlinie in der Figuren-Zelle (CW×CH)
CAST_DEFAULT = {"x": 0.5, "y": 1900, "scale": 1.15}

LOOK_DEFAULT = {"skin": "#EDC09A", "hair": "short", "hair_c": "#4A3426", "iris": "#4A5A6A", "top": "hoodie",
                "top_c": "#5E7FA0", "top2": "#F1E6CF", "pants_c": "#33415C", "shoe_c": "#2A2A2A"}


def to_pil(surface: skia.Surface) -> Image.Image:
    arr = surface.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType, alphaType=skia.kUnpremul_AlphaType)
    return Image.fromarray(np.ascontiguousarray(arr), "RGBA")


def look(fig: Optional[Dict], cid: str = "x") -> Dict:
    return {**LOOK_DEFAULT, "id": cid, **(fig or {})}


def sprite(fig: Dict, cid: str, k: float, expr: str = "neutral", talk: bool = False, blink: bool = False, step: int = 0,
           back: bool = False, pose: Optional[Dict] = None, prop: Optional[str] = None, flip: bool = False,
           extra: Optional[Dict] = None) -> Image.Image:
    """Figur als RGBA-Bild (Größe CW·k × CH·k, Füße bei y = 905·k)."""
    c = look(fig, cid)
    c.update(expr=expr, talk=talk, blink=blink, step=step, back=back)
    if pose is not None:
        c["pose"] = pose
    if prop is not None:
        c["prop"] = prop or None
    c.update(extra or {})
    w, h = max(1, int(F.CW * k)), max(1, int(F.CH * k))
    surf = skia.Surface(w, h)
    with surf as cv:
        cv.clear(skia.ColorTRANSPARENT)
        cv.scale(k, k)
        F.figure(F.Painter(cv, STYLE), c, STYLE)
    im = to_pil(surf)
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im


# ------------------------------------------------------------------ Kulissen (bg, fg, meta) wie cartoon.SETS
def _meta(**kw) -> Dict:
    return {"cast_default": dict(CAST_DEFAULT), **kw}


def _empty() -> Image.Image:
    return Image.new("RGBA", (SW, SH), (0, 0, 0, 0))


def parking(kind: str = "dusk", bike=None, bus: bool = False, crowd: int = 0, carts: bool = True, seed: int = 0,
            floor: float = 1900, k: float = 1.0) -> Tuple[Image.Image, Image.Image, Dict]:
    surf = skia.Surface(SW, SH)
    with surf as cv:
        F.parking(cv, SW, SH, floor, k, kind, bike, bus, crowd, carts, seed)
    return to_pil(surf), _empty(), _meta(floor=floor)


def street(kind: str = "day", seed: int = 0, floor: float = 1900, k: float = 1.25) -> Tuple[Image.Image, Image.Image, Dict]:
    surf = skia.Surface(SW, SH)
    with surf as cv:
        F.street(cv, SW, SH, floor, k, seed)
    return to_pil(surf), _empty(), _meta(floor=floor)


def bon(glow: bool = False, flipped: bool = False, kind: str = "dusk", seed: int = 0) -> Tuple[Image.Image, Image.Image, Dict]:
    """Insert-Einstellung: der Pfandbon groß in der Hand, Parkplatz unscharf dahinter."""
    base = skia.Surface(SW, SH)
    with base as cv:
        F.parking(cv, SW, SH, 1900, 1.0, kind, None, False, 0, True, seed)
    bgimg = base.makeImageSnapshot()
    surf = skia.Surface(SW, SH)
    with surf as cv:
        F.receipt_closeup(cv, SW, SH, glow, flipped, seed, bgimg)
    return to_pil(surf), _empty(), _meta(floor=1900)


def altstadt(kind: str = "rathaus", seed: int = 0, floor: float = 1900, k: float = 1.0) -> Tuple[Image.Image, Image.Image, Dict]:
    """Preußische Kleinstadt um 1906 (Fakten-Storys): rathaus | gasse | gefaengnis | schloss."""
    surf = skia.Surface(SW, SH)
    with surf as cv:
        F.altstadt(cv, SW, SH, floor, k, kind, seed)
    return to_pil(surf), _empty(), _meta(floor=floor)


def heist(kind: str = "tresor", seed: int = 0, floor: float = 1900, k: float = 1.0, rauch: bool = False,
          blaulicht: bool = False) -> Tuple[Image.Image, Image.Image, Dict]:
    """Bankraub (Fakten-Storys): tiefgarage | tunnel | tresor | strasse_nacht."""
    surf = skia.Surface(SW, SH)
    with surf as cv:
        F.heist(cv, SW, SH, floor, k, kind, seed, rauch, blaulicht)
    return to_pil(surf), _empty(), _meta(floor=floor)


PLATES = Path(__file__).resolve().parents[2] / "assets" / "plates"


def plate(name: str, folder: str = "heist", floor: float = 1900, flip: bool = False) -> Tuple[Image.Image, Image.Image, Dict]:
    """Fertig gerenderte 3D-Kulisse (Blender, fcm/story/plates_blender.py) als Hintergrund: assets/plates/<folder>/<name>.jpg.
    Die Figuren sind schon im Bild – im Shot also meist kein cast."""
    path = PLATES / folder / (name + ".jpg")
    if not path.exists():
        raise FileNotFoundError(f"3D-Kulisse fehlt: {path} (blender -b -P fcm/story/plates_blender.py -- job.json)")
    im = Image.open(path).convert("RGB")
    if im.size != (SW, SH):                               # auf die Leinwand füllen (Seitenverhältnis halten, mittig beschneiden)
        f = max(SW / im.width, SH / im.height)
        im = im.resize((round(im.width * f), round(im.height * f)), Image.LANCZOS)
        x0, y0 = (im.width - SW) // 2, (im.height - SH) // 2
        im = im.crop((x0, y0, x0 + SW, y0 + SH))
    if flip:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    return im.convert("RGBA"), _empty(), _meta(floor=floor)


def baeckerei(name: str = "BÄCKEREI KURT", price: str = "BRÖTCHEN 0,45 €", seed: int = 0, floor: float = 1900,
              counter: float = 1430, k: float = 1.0) -> Tuple[Image.Image, Image.Image, Dict]:
    """Bäckerei von der Kundenseite: Regal/Schild/Tür hinten, Theke mit Glasvitrine als Vordergrund (Oberkante `counter`)."""
    surf = skia.Surface(SW, SH)
    with surf as cv:
        F.baeckerei(cv, SW, SH, floor, k, name, price, seed)
    fgs = skia.Surface(SW, SH)
    with fgs as cv:
        cv.clear(skia.ColorTRANSPARENT)
        F.baeckerei_fg(cv, SW, SH, counter, k, seed)
    return to_pil(surf), to_pil(fgs), _meta(floor=floor)


SETS = {"baeckerei": baeckerei, "parking": parking, "street": street, "bon": bon, "altstadt": altstadt, "heist": heist, "plate": plate}


# ------------------------------------------------------------------ Gebots-Tracker (Kassenbon)
def tracker(amount: str, items, clock: str, w: int = 360, label: str = "LADENSCHLUSS IN",
            head: str = "HÖCHSTGEBOT") -> Image.Image:
    h = 150 + 46 * len(items) + 120 + 40
    surf = skia.Surface(w + 40, h + 40)
    with surf as cv:
        cv.clear(skia.ColorTRANSPARENT)
        F.bon_tracker(cv, 10, 10, w, amount, list(items), clock, label=label, head=head)
    return to_pil(surf)
