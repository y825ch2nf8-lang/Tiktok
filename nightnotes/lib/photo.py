"""Fotolook-Baukasten für Nightnotes-Wallpaper (2160×3840).

Alles wird in linearem Licht (float32, 0..∞) gerechnet und erst in finish() zu sRGB:
Bloom/Lichthof, Filmkurve, Farbsäume am Rand, Vignette, Sensor-Körnung, minimale Unschärfe.
"""
from __future__ import annotations

import math
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 2160, 3840
FONTS = Path(__file__).resolve().parent.parent / "fonts"


# ------------------------------------------------------------------ Farbe
def lin(rgb) -> np.ndarray:
    """sRGB (0-255) -> linear."""
    c = np.asarray(rgb, np.float32) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def to_srgb(x: np.ndarray) -> np.ndarray:
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


# ------------------------------------------------------------------ Grundlagen
def blank(h: int = H, w: int = W) -> np.ndarray:
    return np.zeros((h, w, 3), np.float32)


def grid(h: int = H, w: int = W):
    """Normierte Koordinaten: x in [0,1], y in [0,1]."""
    y = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    return x, y


def gradient(stops, h: int = H, w: int = W) -> np.ndarray:
    """Vertikaler Verlauf. stops: [(pos 0..1, (r,g,b) sRGB), ...] – Interpolation in linearem Licht."""
    ys = np.linspace(0, 1, h, dtype=np.float32)
    pos = np.array([s[0] for s in stops], np.float32)
    cols = np.stack([lin(s[1]) for s in stops])
    out = np.stack([np.interp(ys, pos, cols[:, c]) for c in range(3)], axis=1)
    return np.broadcast_to(out[:, None, :], (h, w, 3)).copy()


def noise(h: int, w: int, scale: float, seed: int, sx: float = 1.0, sy: float = 1.0) -> np.ndarray:
    """Glattes Value-Noise 0..1. scale = Zellgröße in px; sx/sy strecken anisotrop."""
    rng = np.random.default_rng(seed)
    gh = max(2, int(h / (scale * sy)) + 2)
    gw = max(2, int(w / (scale * sx)) + 2)
    small = rng.random((gh, gw)).astype(np.float32)
    return cv2.resize(small, (w, h), interpolation=cv2.INTER_CUBIC).clip(0, 1)


def fbm(h: int, w: int, scale: float, seed: int, octaves: int = 5, sx: float = 1.0, sy: float = 1.0,
        gain: float = 0.5) -> np.ndarray:
    total, amp, norm = np.zeros((h, w), np.float32), 1.0, 0.0
    for o in range(octaves):
        total += amp * noise(h, w, scale / (2 ** o), seed + o * 101, sx, sy)
        norm += amp
        amp *= gain
    return total / norm


def blur(x: np.ndarray, sigma: float) -> np.ndarray:
    """Schneller Gauß-Blur auch für große Radien (über Verkleinerung)."""
    if sigma <= 0:
        return x
    if sigma < 12:
        return cv2.GaussianBlur(x, (0, 0), sigma)
    f = max(1, int(sigma / 6))
    h, w = x.shape[:2]
    small = cv2.resize(x, (max(1, w // f), max(1, h // f)), interpolation=cv2.INTER_AREA)
    small = cv2.GaussianBlur(small, (0, 0), sigma / f)
    return cv2.resize(small, (w, h), interpolation=cv2.INTER_LINEAR)


def glow(img: np.ndarray, cx: float, cy: float, radius: float, color, intensity: float = 1.0,
         core: float = 0.0) -> None:
    """Weicher Lichtpunkt (Gauß) + optional harter Kern. Koordinaten in px."""
    h, w = img.shape[:2]
    r = int(radius * 4)
    x0, x1, y0, y1 = max(0, int(cx - r)), min(w, int(cx + r)), max(0, int(cy - r)), min(h, int(cy + r))
    if x0 >= x1 or y0 >= y1:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    d2 = (xx - cx) ** 2 + (yy - cy) ** 2
    g = np.exp(-d2 / (2 * radius * radius)) * intensity
    if core:
        g += np.exp(-d2 / (2 * (radius * 0.12) ** 2)) * core
    img[y0:y1, x0:x1] += g[..., None] * lin(color)


def stars(img: np.ndarray, n: int, seed: int, mask: np.ndarray | None = None, bright: float = 1.0,
          tint: bool = True) -> None:
    """Sterne: viele schwache, wenige helle; leicht farbig; Maske (H×W, 0..1) begrenzt den Bereich."""
    h, w = img.shape[:2]
    rng = np.random.default_rng(seed)
    layer = np.zeros((h, w, 3), np.float32)
    xs, ys = rng.integers(0, w, n), rng.integers(0, h, n)
    mag = rng.pareto(2.2, n).astype(np.float32) * 0.18 + 0.03
    temps = [(255, 196, 160), (255, 236, 220), (240, 244, 255), (200, 216, 255)]
    for x, y, m in zip(xs, ys, mag):
        col = lin(temps[rng.integers(0, 4)]) if tint else np.ones(3, np.float32)
        layer[y, x] += col * min(m, 6.0) * bright * 6
    layer = cv2.GaussianBlur(layer, (0, 0), 1.3)
    if mask is not None:
        layer *= mask[..., None]
    img += layer


def disk_mask(cx: float, cy: float, r: float, h: int = H, w: int = W, soft: float = 1.5) -> np.ndarray:
    x, y = np.arange(w, dtype=np.float32)[None, :], np.arange(h, dtype=np.float32)[:, None]
    d = np.sqrt((x - cx) ** 2 + (y - cy) ** 2)
    return np.clip((r - d) / soft + 0.5, 0, 1)


def moon(img: np.ndarray, cx: float, cy: float, r: float, seed: int = 1, brightness: float = 2.2,
         color=(255, 246, 228), phase_dx: float | None = None, phase_dy: float = 0.0, earthshine: float = 0.0) -> None:
    """Mond mit Maria-Textur und Randverdunklung. phase_dx/dy: Versatz der Schattenscheibe (Sichel)."""
    h, w = img.shape[:2]
    pad = int(r * 1.2)
    x0, y0 = int(cx - pad), int(cy - pad)
    size = 2 * pad
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    lx, ly = xx + x0 - cx, yy + y0 - cy
    d = np.sqrt(lx ** 2 + ly ** 2) / r
    inside = np.clip((1 - d) * r / 1.5 + 0.5, 0, 1)
    tex = fbm(size, size, r * 0.6, seed, 5)
    maria = 1 - 0.38 * np.clip((tex - 0.45) * 3, 0, 1)
    craters = 1 - 0.12 * fbm(size, size, r * 0.08, seed + 7, 3)
    limb = np.sqrt(np.clip(1 - d ** 2, 0, 1)) ** 0.35
    lum = maria * craters * limb * brightness
    lit = inside.copy()
    if phase_dx is not None:
        sd = np.sqrt((lx - phase_dx * r) ** 2 + (ly - phase_dy * r) ** 2) / r
        shadow = np.clip((1 - sd) * r / 3.0 + 0.5, 0, 1)
        lit = inside * (1 - shadow)
        lum = lum * lit + earthshine * maria * inside * shadow
    else:
        lum = lum * inside
    ys0, ys1 = max(0, y0), min(h, y0 + size)
    xs0, xs1 = max(0, x0), min(w, x0 + size)
    patch = lum[ys0 - y0:ys1 - y0, xs0 - x0:xs1 - x0]
    cov = inside[ys0 - y0:ys1 - y0, xs0 - x0:xs1 - x0]
    reg = img[ys0:ys1, xs0:xs1]
    img[ys0:ys1, xs0:xs1] = reg * (1 - cov[..., None] * 0.97) + patch[..., None] * lin(color)


def polygon_mask(points, h: int = H, w: int = W, soft: float = 1.0) -> np.ndarray:
    m = np.zeros((h * 2, w * 2), np.uint8)
    pts = np.array([[p[0] * 2, p[1] * 2] for p in points], np.int32)
    cv2.fillPoly(m, [pts], 255, lineType=cv2.LINE_AA)
    m = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    return blur(m, soft) if soft > 0 else m


def over(img: np.ndarray, mask: np.ndarray, color_or_img) -> np.ndarray:
    """Deckend überlagern (Silhouetten). color_or_img: sRGB-Tupel oder lineares Bild."""
    src = color_or_img if isinstance(color_or_img, np.ndarray) else lin(color_or_img)
    return img * (1 - mask[..., None]) + mask[..., None] * src


# ------------------------------------------------------------------ Finish (Fotolook)
def finish(img: np.ndarray, exposure: float = 1.0, bloom: float = 0.6, bloom_threshold: float = 0.6,
           grain: float = 0.035, ca: float = 1.6, vignette: float = 0.35, softness: float = 0.7, seed: int = 0,
           warm: float = 0.0) -> Image.Image:
    x = img * exposure
    # Bloom: helle Anteile mehrstufig weichzeichnen
    bright = np.clip(x - bloom_threshold, 0, None)
    b = blur(bright, 8) * 0.5 + blur(bright, 30) * 0.3 + blur(bright, 110) * 0.2
    x = x + b * bloom
    # Weißabgleich-Tendenz
    if warm:
        x = x * np.array([1 + warm, 1 + warm * 0.3, 1 - warm], np.float32)
    # Filmkurve (ACES-Näherung)
    a, bb, c, d, e = 2.51, 0.03, 2.43, 0.59, 0.14
    x = np.clip((x * (a * x + bb)) / (x * (c * x + d) + e), 0, 1)
    s = to_srgb(x).astype(np.float32)
    h, w = s.shape[:2]
    # Farbsäume (laterale chromatische Aberration) – zum Rand hin stärker
    if ca:
        k = ca / w
        for ch, f in ((0, 1 + k), (2, 1 - k)):
            M = cv2.getRotationMatrix2D((w / 2, h / 2), 0, f)
            s[..., ch] = cv2.warpAffine(s[..., ch], M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    # Vignette
    gx, gy = grid(h, w)
    v = 1 - vignette * np.clip(((gx - 0.5) ** 2 * 1.3 + (gy - 0.5) ** 2 * 0.9) * 2.4, 0, 1) ** 1.4
    s *= v[..., None]
    # minimale Unschärfe (Optik)
    if softness:
        s = cv2.GaussianBlur(s, (0, 0), softness)
    # Sensor-Körnung (in Schatten stärker), leicht verklumpt
    rng = np.random.default_rng(seed)
    n = rng.normal(0, 1, (h, w)).astype(np.float32)
    n = cv2.GaussianBlur(n, (0, 0), 0.8) * 1.6
    lum = s.mean(axis=2, keepdims=True)
    s = s + n[..., None] * grain * (1.15 - lum) * 0.9 + rng.normal(0, grain * 0.25, (h, w, 3)).astype(np.float32) * 0.5
    return Image.fromarray((np.clip(s, 0, 1) * 255 + 0.5).astype(np.uint8))


# ------------------------------------------------------------------ Typografie
def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / name), size)


def text_size(txt: str, f: ImageFont.FreeTypeFont, tracking: float = 0.0):
    if not txt:
        return 0, 0
    widths = [f.getlength(ch) for ch in txt]
    w = sum(widths) + tracking * f.size * (len(txt) - 1)
    asc, desc = f.getmetrics()
    return w, asc + desc


def draw_text(im: Image.Image, lines, f: ImageFont.FreeTypeFont, cy: float, cx: float | None = None,
              tracking: float = 0.0, fill=(246, 240, 228), shadow: float = 0.55, line_gap: float = 1.25,
              anchor: str = "center", x_left: float | None = None) -> tuple:
    """Zeichnet mehrzeiligen Text mit Laufweite und weichem Schatten. Gibt (top, bottom, left, right) zurück."""
    if isinstance(lines, str):
        lines = [lines]
    w_img, h_img = im.size
    cx = w_img / 2 if cx is None else cx
    _, lh = text_size("Hg", f)
    step = lh * line_gap
    total = step * (len(lines) - 1) + lh
    top = cy - total / 2
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    shadow_l = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d, ds = ImageDraw.Draw(layer), ImageDraw.Draw(shadow_l)
    box = [1e9, -1e9, 1e9, -1e9]
    for i, line in enumerate(lines):
        lw, _ = text_size(line, f, tracking)
        x = (x_left if x_left is not None else (cx - lw / 2 if anchor == "center" else cx))
        y = top + i * step
        box = [min(box[0], y), max(box[1], y + lh), min(box[2], x), max(box[3], x + lw)]
        for ch in line:
            d.text((x, y), ch, font=f, fill=(*fill, 255))
            ds.text((x, y + f.size * 0.04), ch, font=f, fill=(0, 0, 0, int(255 * shadow)))
            x += f.getlength(ch) + tracking * f.size
    shadow_l = shadow_l.filter(ImageFilter.GaussianBlur(f.size * 0.18))
    base = im.convert("RGBA")
    base.alpha_composite(shadow_l)
    base.alpha_composite(layer)
    im.paste(base.convert("RGB"))
    return tuple(box)


def save(im: Image.Image, path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "JPEG", quality=94, subsampling=0)
    return path
