"""Schrift-Helfer: Fonts laden, Text umbrechen/einpassen, Text-Sprites mit Kontur und Schatten."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import List, Optional, Sequence, Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from ..config import ROOT

FONT_FILES = {
    "black": ["assets/fonts/Inter-Black.otf", "/usr/share/fonts/opentype/inter/Inter-Black.otf"],
    "bold": ["assets/fonts/Inter-ExtraBold.otf", "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"],
    "semi": ["assets/fonts/Inter-SemiBold.otf", "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"],
}
FALLBACKS = ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "C:/Windows/Fonts/arialbd.ttf",
             "/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/Library/Fonts/Arial Bold.ttf"]


@lru_cache(maxsize=256)
def font(weight: str, size: int) -> ImageFont.FreeTypeFont:
    cands = FONT_FILES.get(weight, []) + ([weight] if weight.endswith((".ttf", ".otf")) else []) + FALLBACKS
    for c in cands:
        p = Path(c) if Path(c).is_absolute() else ROOT / c
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default(size)


def text_w(f: ImageFont.FreeTypeFont, s: str) -> int:
    return int(f.getlength(s))


def wrap(text: str, f: ImageFont.FreeTypeFont, max_w: int) -> List[str]:
    lines, cur = [], ""
    for word in text.split():
        trial = f"{cur} {word}".strip()
        if text_w(f, trial) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def fit(text: str, weight: str, max_w: int, max_size: int, min_size: int = 40, max_lines: int = 3) -> Tuple[ImageFont.FreeTypeFont, List[str]]:
    size = max_size
    while size >= min_size:
        f = font(weight, size)
        lines = wrap(text, f, max_w)
        if len(lines) <= max_lines and all(text_w(f, l) <= max_w for l in lines):
            return f, lines
        size -= 4
    f = font(weight, min_size)
    return f, wrap(text, f, max_w)[:max_lines]


def sprite(lines: Sequence[str], f: ImageFont.FreeTypeFont, fill, stroke: int = 0, stroke_fill=(0, 0, 0),
           shadow: int = 0, align: str = "center", line_gap: float = 1.08,
           colors: Optional[Sequence] = None) -> Image.Image:
    """Mehrzeiliger Text als RGBA-Sprite. colors: optionale Farbe pro Zeile."""
    asc, desc = f.getmetrics()
    lh = int((asc + desc) * line_gap)
    widths = [text_w(f, l) for l in lines]
    pad = stroke + shadow * 2 + 6
    W, H = max(widths + [1]) + pad * 2, lh * len(lines) + pad * 2
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    if shadow:
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ds = ImageDraw.Draw(sh)
        for i, l in enumerate(lines):
            x = pad + (max(widths) - widths[i]) / 2 if align == "center" else pad
            ds.text((x + shadow * 0.4, pad + i * lh + shadow), l, font=f, fill=(0, 0, 0, 170),
                    stroke_width=stroke, stroke_fill=(0, 0, 0, 170))
        im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(shadow)))
    d = ImageDraw.Draw(im)
    for i, l in enumerate(lines):
        x = pad + (max(widths) - widths[i]) / 2 if align == "center" else pad
        d.text((x, pad + i * lh), l, font=f, fill=(colors[i] if colors else fill), stroke_width=stroke,
               stroke_fill=stroke_fill)
    return im
