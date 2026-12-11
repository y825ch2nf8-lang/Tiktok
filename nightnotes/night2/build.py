"""Nightnotes – Night 2. Baut 10 Wallpaper (2160×3840), Vorschauen, Hook, Schluss-Slide und QA-Bilder.

    python -m nightnotes.night2.build            (aus dem Repo-Root)
    python -m nightnotes.night2.build 3 7        (nur Szene 3 und 7)
"""
from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from nightnotes.lib import mockup
from nightnotes.lib.photo import (H, W, blank, blur, draw_text, fbm, finish, font, glow, gradient, grid, lin,
                                  moon, noise, over, polygon_mask, save, stars, text_size)

OUT = Path(__file__).resolve().parent / "out"
QA = Path(__file__).resolve().parent / "qa"
N = 2

CREAM = (246, 239, 226)


# ------------------------------------------------------------------ Helfer
def profile(w, seed, base, amp, scale=900.0, octaves=6, rough=0.55):
    rng = np.random.default_rng(seed)
    x = np.arange(w, dtype=np.float32)
    tot, a, norm = np.zeros(w, np.float32), 1.0, 0.0
    for o in range(octaves):
        n = int(w / (scale / 2 ** o)) + 3
        pts = rng.random(n).astype(np.float32)
        tot += a * np.interp(x, np.linspace(-50, w + 50, n), pts)
        norm += a
        a *= rough
    return base - amp * tot / norm


def below(prof, h=H):
    y = np.arange(h, dtype=np.float32)[:, None]
    return np.clip(y - prof[None, :] + 0.5, 0, 1)


def stroke(points, thickness, h=H, w=W, closed=False):
    m = np.zeros((h * 2, w * 2), np.uint8)
    pts = (np.asarray(points, np.float32) * 2).astype(np.int32)
    cv2.polylines(m, [pts], closed, 255, max(1, int(thickness * 2)), lineType=cv2.LINE_AA)
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def aglow(img, cx, cy, rx, ry, color, intensity=1.0):
    """Anisotrope Gauß-Lichtquelle (z. B. Spiegelung auf Wasser)."""
    h, w = img.shape[:2]
    x0, x1 = max(0, int(cx - 4 * rx)), min(w, int(cx + 4 * rx))
    y0, y1 = max(0, int(cy - 4 * ry)), min(h, int(cy + 4 * ry))
    if x0 >= x1 or y0 >= y1:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    g = np.exp(-((xx - cx) ** 2 / (2 * rx * rx) + (yy - cy) ** 2 / (2 * ry * ry))) * intensity
    img[y0:y1, x0:x1] += g[..., None] * lin(color)


def chaikin(pts, it=4):
    pts = np.asarray(pts, np.float32)
    for _ in range(it):
        q = 0.75 * pts[:-1] + 0.25 * pts[1:]
        r = 0.25 * pts[:-1] + 0.75 * pts[1:]
        mid = np.empty((len(q) * 2, 2), np.float32)
        mid[0::2], mid[1::2] = q, r
        pts = np.vstack([pts[:1], mid, pts[-1:]])
    return pts


def resample(pts, n):
    pts = np.asarray(pts, np.float32)
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    t = np.linspace(0, seg[-1], n)
    return np.stack([np.interp(t, seg, pts[:, 0]), np.interp(t, seg, pts[:, 1])], 1), seg[-1]


def skyline(base, seed, minh, maxh, lit=0.16, win_col=(255, 196, 120), bottom=H, fade=0.0):
    rng = np.random.default_rng(seed)
    mask = np.zeros((H, W), np.float32)
    lights = np.zeros((H, W, 3), np.float32)
    x = -40
    while x < W:
        bw = int(rng.integers(110, 300))
        bh = int(rng.integers(minh, maxh))
        top = base - bh
        mask[top:bottom, max(0, x):x + bw] = 1
        if rng.random() < 0.25:
            ax = x + bw // 2
            mask[top - int(rng.integers(60, 180)):top, max(0, ax - 4):ax + 4] = 1
        for yy in range(top + 34, bottom - 20, 50):
            for xx in range(x + 18, x + bw - 24, 36):
                if 0 <= xx < W - 16 and rng.random() < lit * (1 - fade * (yy - top) / max(1, H - top)):
                    tone = lin(win_col) * float(rng.uniform(0.25, 1.0))
                    lights[yy:yy + 22, xx:xx + 15] = tone * 0.9
        x += bw + int(rng.integers(0, 14))
    return mask, lights


def mirror_into(img, line_y, strength=0.45, vblur=60, wobble=0.0, seed=0):
    """Wasser-Spiegelung: Bereich über line_y nach unten spiegeln, vertikal verwischen."""
    h = H - line_y
    src = img[max(0, line_y - h):line_y][::-1]
    if src.shape[0] < h:
        src = np.vstack([src, np.repeat(src[-1:], h - src.shape[0], 0)])
    if wobble:
        n = noise(h, W, 40, seed, sx=6, sy=0.6) - 0.5
        mx = (np.arange(W)[None, :] + n * wobble).astype(np.float32)
        my = np.repeat(np.arange(h, dtype=np.float32)[:, None], W, 1)
        src = cv2.remap(src, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    src = cv2.blur(src, (3, vblur))
    return src * strength


def place(im, lines, fnt, top, tracking=0.0, line_gap=1.25, fill=CREAM, shadow=0.6, x_left=None):
    """Text so setzen, dass die Oberkante der ersten Zeile bei `top` liegt."""
    lines = [lines] if isinstance(lines, str) else lines
    _, lh = text_size("Hg", fnt)
    total = lh * line_gap * (len(lines) - 1) + lh
    return draw_text(im, lines, fnt, top + total / 2, tracking=tracking, line_gap=line_gap, fill=fill,
                     shadow=shadow, x_left=x_left)


# ------------------------------------------------------------------ 01 Satellitenkette
def s01_satellites():
    img = gradient([(0, (3, 5, 16)), (0.45, (8, 13, 36)), (0.7, (22, 28, 62)), (0.8, (44, 42, 78))])
    x, y = grid()
    band = np.exp(-(((x * W) - (y * H) * 0.55 - 250) / 520) ** 2)
    mw = fbm(H, W, 500, 11, 6) * band
    img += mw[..., None] * lin((60, 56, 80)) * 0.5
    far = profile(W, 3, 3050, 380, 700)
    near = profile(W, 4, 3420, 260, 500, rough=0.6)
    sky = 1 - below(far)
    stars(img, 9000, 5, mask=sky, bright=0.9)
    stars(img, 6000, 6, mask=sky * (band * 1.4).clip(0, 1), bright=0.5)
    img = over(img, below(far), (12, 15, 30))
    img = over(img, below(near), (2, 3, 7))

    f = font("Cardo-Italic.ttf", 200)
    txt = "to be continued"
    tw, lh = text_size(txt, f)
    left, top = 250, 2240
    asc = f.getmetrics()[0]
    base_y = top + asc - 14
    pts = [(left + tw + 40 + i * 48, base_y) for i in range(3)]
    p0 = np.array(pts[-1], np.float32)
    c, p2 = np.array([1790, base_y - 60], np.float32), np.array([1810, 1330], np.float32)
    t = np.linspace(0, 1, 400)[:, None]
    curve = (1 - t) ** 2 * p0 + 2 * (1 - t) * t * c + t ** 2 * p2
    chain, _ = resample(curve, 21)
    pts += [tuple(p) for p in chain[1:]]
    rng = np.random.default_rng(9)
    for i, (px, py) in enumerate(pts):
        b = 1.0 if i < 3 else float(rng.uniform(0.55, 0.95)) * (1 - i / 60)
        glow(img, px, py, 7.5, (232, 238, 255), 1.6 * b, core=5 * b)
    spec = dict(exposure=1.0, bloom=0.5, grain=0.04, seed=1)

    def text(im):
        place(im, txt, f, top, x_left=left)
        place(im, "YOUR STORY ISN'T OVER", font("Inter-Light.otf", 64), top + lh + 70, tracking=0.32, x_left=left + 8,
              fill=(222, 222, 232))
    return img, spec, text


# ------------------------------------------------------------------ 02 Mond + Glitzerpfad = "i"
def s02_moon_i():
    hz, mx = 1840, 700
    img = gradient([(0, (2, 3, 8)), (0.35, (6, 9, 18)), (hz / H, (22, 28, 40)), (hz / H + 0.001, (6, 9, 14)),
                    (1, (2, 3, 5))])
    sky = np.zeros((H, W), np.float32)
    sky[:hz] = 1
    stars(img, 2500, 21, mask=sky * np.linspace(1, 0.2, H)[:, None], bright=0.6)
    glow(img, mx, 1470, 330, (150, 160, 190), 0.12)
    moon(img, mx, 1470, 118, seed=3, brightness=3.0)
    # Wellen
    wv = fbm(H, W, 90, 22, 4, sx=5, sy=0.6)
    sea = np.zeros((H, W), np.float32)
    sea[hz:] = 1
    img += (wv[..., None] - 0.5) * 0.008 * sea[..., None]
    # Glitzerpfad = Stamm des "i"
    yy = np.arange(H, dtype=np.float32)[:, None]
    xx = np.arange(W, dtype=np.float32)[None, :]
    depth = np.clip((yy - hz) / (3060 - hz), 0, 1)
    halfw = 22 + 92 * depth ** 0.9
    jitter = (noise(H, 1, 30, 4)[:, :1] - 0.5) * 18
    col = np.exp(-((xx - mx - jitter) / halfw) ** 2 * 1.6)
    end = np.clip((3080 - yy) / 90, 0, 1)
    pathmask = col * sea * end * (0.35 + 0.65 * (1 - depth * 0.4))
    hf = noise(H, W, 7, 31, sx=3.2, sy=0.55)
    sparkle = np.clip((hf - 0.52) * 7, 0, 1) ** 2
    hf2 = noise(H, W, 3, 32, sx=2.5, sy=0.6)
    sparkle += np.clip((hf2 - 0.6) * 9, 0, 1) ** 2 * 1.5
    img += ((sparkle * 2.8 + 0.18) * pathmask)[..., None] * lin((255, 246, 226))
    # dünner Ausläufer ganz unten (Realismus), sehr schwach
    tail = col * sea * np.clip((yy - 3080) / 400, 0, 1) * np.clip((3700 - yy) / 600, 0, 1) * 0.08
    img += (sparkle * tail)[..., None] * lin((200, 200, 210))
    spec = dict(exposure=1.0, bloom=0.7, bloom_threshold=0.5, grain=0.035, seed=2)

    def text(im):
        f = font("Lora-Italic.ttf", 210)
        tw, lh = text_size("still can.", f)
        place(im, "still can.", f, 3080 - f.getmetrics()[0] + 6, x_left=mx + 150)
    return img, spec, text


# ------------------------------------------------------------------ 03 Lächelnder Himmel
def s03_smile():
    img = gradient([(0, (4, 10, 34)), (0.32, (12, 32, 78)), (0.55, (34, 70, 118)), (0.68, (88, 104, 136)),
                    (0.74, (170, 120, 104)), (0.8, (60, 40, 50))])
    cl = fbm(H, W, 700, 41, 5, sx=4, sy=0.5)
    band = np.exp(-((np.arange(H) - 2550) / 260.0) ** 2)[:, None]
    img *= (1 - 0.25 * band * np.clip((cl - 0.45) * 3, 0, 1))[..., None]
    sky = (np.arange(H) < 2700).astype(np.float32)[:, None] * np.ones((1, W), np.float32)
    stars(img, 700, 42, mask=sky * np.linspace(1, 0, H)[:, None] ** 2, bright=0.5)
    for ex in (870, 1290):
        glow(img, ex, 1290, 34, (255, 244, 220), 0.16)
        glow(img, ex, 1290, 6, (255, 250, 236), 4.0, core=10)
    moon(img, 1080, 1520, 200, seed=7, brightness=3.2, phase_dx=0.0, phase_dy=-0.32, earthshine=0.035)
    glow(img, 1080, 1640, 260, (200, 170, 140), 0.05)
    mask, lights = skyline(3000, 43, 140, 560, lit=0.2, fade=1.3)
    img = over(img, mask, (4, 5, 10))
    img += lights * mask[..., None]
    spec = dict(exposure=1.05, bloom=0.6, grain=0.035, seed=3)

    def text(im):
        place(im, ["Even the sky", "is on your side."], font("Cardo-Italic.ttf", 140), 2040, line_gap=1.15)
    return img, spec, text


# ------------------------------------------------------------------ 04 Steg im Nebel → zur Uhr
def s04_pier():
    vx, vy = 1080, 900
    img = gradient([(0, (14, 15, 17)), (0.16, (40, 36, 32)), (vy / H, (78, 66, 52)), (0.3, (40, 36, 32)), (0.5, (10, 11, 12)),
                    (1, (3, 4, 5))])
    yy = np.arange(H, dtype=np.float32)[:, None]
    xx = np.arange(W, dtype=np.float32)[None, :]
    K, half0 = 2940.0, 1000.0
    z = np.where(yy > vy, K / np.maximum(yy - vy, 1), 1e4)
    halfw = half0 / z
    deck = np.clip((halfw - np.abs(xx - vx)) + 0.5, 0, 1) * (yy > vy)
    # Planken
    zz = z * 6.0
    plank = 0.55 + 0.45 * np.clip(np.abs(((zz % 1.0) - 0.5) * 2) * 6, 0, 1)
    grain = fbm(H, W, 220, 51, 4, sx=0.15, sy=1.0)
    wood = (plank * (0.6 + 0.6 * grain))[..., None] * lin((40, 30, 22))
    img = img * (1 - deck[..., None]) + wood * deck[..., None]
    # Wasser-Textur
    wv = fbm(H, W, 60, 52, 4, sx=6, sy=0.5)
    img += ((wv - 0.5) * 0.01 * (1 - deck) * (yy > vy))[..., None]
    lamps = [1.35, 2.7, 4.2, 6.2, 9.0, 13.5, 20, 30, 46]
    heads = []
    for zl in lamps:
        y_deck = vy + K / zl
        for side in (-1, 1):
            px = vx + side * (half0 + 40) / zl
            hh = 860 / zl
            post = stroke([(px, y_deck), (px, y_deck - hh)], max(1.5, 22 / zl))
            img = over(img, post, (8, 7, 6))
            heads.append((px, y_deck - hh, zl, y_deck))
    # Nebel (zum Fluchtpunkt dichter)
    d = np.sqrt((xx - vx) ** 2 + ((yy - vy) * 1.5) ** 2)
    fogf = np.clip(np.exp(-d / 1150) * 0.92 + 0.08 * (yy < vy + 400), 0, 0.94)
    fogtex = fbm(H, W, 600, 53, 4, sx=3, sy=0.7)
    fogf = np.clip(fogf * (0.8 + 0.5 * fogtex), 0, 0.95)
    img = img * (1 - fogf[..., None]) + fogf[..., None] * lin((96, 82, 62)) * 0.55
    for px, py, zl, yd in heads:
        s = 1 / zl
        glow(img, px, py, 340 * s + 6, (255, 170, 80), 0.22)
        glow(img, px, py, 70 * s + 2, (255, 190, 110), 1.2, core=6)
        aglow(img, px - np.sign(px - vx) * 120 * s, yd + 10 * s, 150 * s, 40 * s + 2, (255, 160, 80), 0.12)    # Lichtkegel auf Deck
        if abs(px - vx) > 0:
            ry = (yd - py) * 1.2
            aglow(img, px + np.sign(px - vx) * 60 * s, yd + ry, 26 * s + 1, ry * 0.6 + 2, (255, 160, 80), 0.25)
    glow(img, vx, vy, 520, (200, 150, 100), 0.14)
    spec = dict(exposure=1.0, bloom=0.8, bloom_threshold=0.5, grain=0.045, seed=4, warm=0.02)

    def text(im):
        place(im, ["Your time", "is coming."], font("Cardo-Italic.ttf", 130), 2190, line_gap=1.12)
    return img, spec, text


# ------------------------------------------------------------------ 05 Fensterkreuz-Schatten = Plus
def s05_window_plus():
    xx = np.arange(W, dtype=np.float32)[None, :]
    pw = 250.0
    idx = np.floor((xx + 40) / pw)
    rng = np.random.default_rng(61)
    tones = rng.uniform(0.75, 1.15, 20).astype(np.float32)
    tone = tones[(idx.astype(int) % 20)]
    seam = np.clip(np.abs(((xx + 40) / pw % 1) - 0.5) * 2 * 40 - 38, 0, 1)   # Fuge
    grain = fbm(H, W, 260, 62, 5, sx=0.12, sy=1.0)
    knots = fbm(H, W, 90, 63, 3, sx=0.3, sy=1.0)
    alb = (tone * (0.55 + 0.7 * grain) * (0.85 + 0.3 * knots)) * (1 - 0.7 * seam)
    wood = alb[..., None] * lin((86, 66, 50))
    tl, tr, br, bl = np.array([560, 1330.]), np.array([1660, 1240.]), np.array([1800, 2620.]), np.array([640, 2740.])

    def P(u, v):
        return (1 - v) * ((1 - u) * tl + u * tr) + v * ((1 - u) * bl + u * br)
    light = np.zeros((H, W), np.float32)
    m = 0.045
    for (u0, u1) in ((0, 0.5 - m), (0.5 + m, 1)):
        for (v0, v1) in ((0, 0.5 - m), (0.5 + m, 1)):
            light += polygon_mask([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], soft=0)
    light = blur(light, 9)
    ramp = np.linspace(1.15, 0.85, H)[:, None]
    img = wood * (0.07 + light[..., None] * lin((196, 214, 255)) * 7.0 * ramp[..., None])
    img += blur(light, 140)[..., None] * wood * 0.9 * lin((160, 186, 255))
    spec = dict(exposure=1.0, bloom=0.35, grain=0.045, seed=5, vignette=0.5)

    def text(im):
        place(im, "ADD ONE MORE GOOD NIGHT.", font("Inter-Light.otf", 66), 3000, tracking=0.28)
    return img, spec, text


# ------------------------------------------------------------------ 06 Nachtzug-Lichtspuren mit EKG
def s06_train_ekg():
    img = gradient([(0, (2, 6, 10)), (0.4, (8, 18, 26)), (0.56, (20, 34, 44)), (0.6, (8, 12, 14)), (1, (2, 3, 4))])
    cl = fbm(H, W, 600, 71, 5, sx=3, sy=0.6)
    img *= (0.8 + 0.5 * cl)[..., None]
    stars(img, 1500, 72, mask=np.clip(1 - np.arange(H) / 1900, 0, 1)[:, None] * np.ones((1, W)), bright=0.5)
    hills = profile(W, 73, 2150, 230, 900)
    img = over(img, below(hills), (5, 8, 9))
    town = np.random.default_rng(74)
    for _ in range(90):
        x = town.uniform(0, W)
        glow(img, x, hills[int(x)] + town.uniform(10, 50), 3, (255, 200, 140), town.uniform(0.5, 2.5), core=1)
    ty = 2280.0
    ground = (np.arange(H) > ty + 40)[:, None] * np.ones((1, W), np.float32)
    img = over(img, ground, (3, 4, 5))
    xs = np.linspace(-20, W + 20, 900)

    def ekg(x0):
        y = np.zeros_like(xs)
        t = xs - x0
        y += -40 * np.exp(-((t + 220) / 40) ** 2)
        y += 70 * np.exp(-((t + 60) / 14) ** 2)
        y += -480 * np.exp(-(t / 18) ** 2)
        y += 140 * np.exp(-((t - 50) / 16) ** 2)
        y += -70 * np.exp(-((t - 240) / 55) ** 2)
        return y
    layer = np.zeros((H, W, 3), np.float32)
    lines = [(ty - 70, (255, 60, 50), 7, 1.6, True), (ty - 40, (255, 236, 210), 15, 2.2, False),
             (ty - 18, (255, 210, 150), 9, 1.4, False), (ty + 4, (255, 120, 60), 5, 0.8, False)]
    for yb, col, th, inten, beat in lines:
        yv = yb + (ekg(1080) if beat else 0) + (xs - W / 2) * 0.012
        m = stroke(np.stack([xs, yv], 1), th)
        layer += m[..., None] * lin(col) * inten
    layer += blur(layer, 18) * 0.8
    img += layer
    refl = mirror_into(img, int(ty + 40), 0.32, 110, wobble=25, seed=75)
    img[int(ty + 40):] += refl * (np.linspace(1, 0.15, H - int(ty + 40))[:, None, None])
    spec = dict(exposure=1.0, bloom=0.7, bloom_threshold=0.5, grain=0.04, seed=6)

    def text(im):
        place(im, ["Still moving.", "Still alive."], font("Cardo-Italic.ttf", 140), 1300, line_gap=1.12)
    return img, spec, text


# ------------------------------------------------------------------ 07 Kielwasser als Haken (Drohne)
def s07_wake_check():
    img = blank() + lin((3, 6, 10))
    w1 = fbm(H, W, 380, 81, 4, sx=1.8, sy=0.6, gain=0.45)
    sea = blur(w1, 3)
    img *= (0.5 + 1.0 * sea)[..., None]
    x, y = grid()
    moonlit = np.exp(-(((x - 0.75) / 0.35) ** 2 + ((y - 0.2) / 0.5) ** 2))
    gl = blur(np.clip((noise(H, W, 26, 83, sx=3, sy=0.5) - 0.86) * 10, 0, 1) ** 2, 2) * moonlit * 0.07
    img += gl[..., None] * lin((200, 214, 240)) * 0.9
    raw = [(620, 2150), (780, 2360), (900, 2520), (1080, 2240), (1300, 1880), (1560, 1440)]
    path = chaikin(raw, 4)
    pts, L = resample(path, 600)
    age = 1 - np.linspace(0, 1, len(pts))     # 1 = alt (Start), 0 = Boot
    foam = np.zeros((H, W), np.float32)
    for (px, py), a in zip(pts[::3], age[::3]):
        r = 16 + 60 * a
        x0, x1, y0, y1 = int(px - 3 * r), int(px + 3 * r), int(py - 3 * r), int(py + 3 * r)
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        foam[y0:y1, x0:x1] = np.maximum(foam[y0:y1, x0:x1],
                                        np.exp(-((xx - px) ** 2 + (yy - py) ** 2) / (2 * r * r)) * (1 - 0.65 * a))
    tex = fbm(H, W, 18, 84, 4)
    turb = np.clip(foam * (0.5 + 1.2 * tex) - 0.15, 0, None)
    img = img * (1 - np.clip(turb, 0, 0.9)[..., None] * 0.3) + turb[..., None] * lin((230, 238, 245)) * 1.25
    # Kelvin-Wellen (feine V-Linien) – angedeutet
    dirv = pts[-1] - pts[-12]
    dirv /= np.linalg.norm(dirv)
    nrm = np.array([-dirv[1], dirv[0]])
    bx, by = pts[-1]
    for s in (-1, 1):
        arm = [(bx - dirv[0] * k + s * nrm[0] * k * 0.36, by - dirv[1] * k + s * nrm[1] * k * 0.36) for k in (0, 500)]
        img += (stroke(arm, 3) * 0.06)[..., None] * lin((220, 230, 240))
    # Boot
    ang = np.degrees(np.arctan2(dirv[1], dirv[0]))
    hull = cv2.boxPoints(((float(bx + dirv[0] * 30), float(by + dirv[1] * 30)), (100, 34), float(ang)))
    img = over(img, polygon_mask(hull, soft=1.2), (210, 212, 214))
    cab = cv2.boxPoints(((float(bx + dirv[0] * 22), float(by + dirv[1] * 22)), (38, 22), float(ang)))
    img = over(img, polygon_mask(cab, soft=1), (70, 74, 80))
    glow(img, bx + dirv[0] * 80, by + dirv[1] * 80, 5, (255, 250, 235), 2.5, core=4)
    glow(img, bx + dirv[0] * 30 + nrm[0] * 20, by + dirv[1] * 30 + nrm[1] * 20, 3, (80, 255, 120), 1.6)
    glow(img, bx + dirv[0] * 30 - nrm[0] * 20, by + dirv[1] * 30 - nrm[1] * 20, 3, (255, 60, 50), 1.6)
    spec = dict(exposure=1.05, bloom=0.4, grain=0.045, seed=7, vignette=0.45)

    def text(im):
        place(im, ["CHECK IT OFF.", "THEN GO AGAIN."], font("Inter-Light.otf", 76), 2930, tracking=0.3, line_gap=1.5)
    return img, spec, text


# ------------------------------------------------------------------ 08 Pfütze spiegelt klaren Himmel
def s08_puddle():
    hz = 1960
    img = gradient([(0, (22, 14, 10)), (0.3, (50, 30, 18)), (hz / H, (128, 74, 36)), (hz / H + 0.001, (14, 11, 9)),
                    (1, (6, 5, 5))])
    cl = fbm(H, W, 500, 91, 6, sx=2.5, sy=0.7)
    sky = (np.arange(H) < hz)[:, None] * np.ones((1, W), np.float32)
    img *= (1 + (cl[..., None] - 0.5) * 0.9 * sky[..., None])
    mask, lights = skyline(hz + 20, 92, 60, 320, lit=0.12, bottom=hz + 20)
    img = over(img, mask, (8, 6, 5))
    img += lights * mask[..., None] * 0.7
    for x in np.linspace(140, 2020, 7):
        glow(img, x, hz - 120 + np.random.default_rng(int(x)).uniform(-30, 30), 22, (255, 168, 80), 1.2, core=3)
    # nasser Asphalt: Spiegelung der Straße
    refl = mirror_into(img, hz + 20, 0.4, 140, wobble=50, seed=93)
    asph = fbm(H, W, 14, 94, 3)
    yy = np.arange(H, dtype=np.float32)[:, None]
    fall = np.clip(1 - (yy[hz + 20:] - hz) / 1500, 0.05, 1)[..., None]
    img[hz + 20:] = img[hz + 20:] * (0.7 + 0.6 * asph[hz + 20:, :, None]) + refl * fall * (0.5 + 0.7 * asph[hz + 20:, :, None])
    # Pfütze
    xx = np.arange(W, dtype=np.float32)[None, :]
    cx, cy, rx, ry = 1080, 2900, 830, 360
    ang = np.arctan2((yy - cy) / ry, (xx - cx) / rx)
    wob = 1 + 0.12 * (noise(1, 720, 40, 95)[0][((ang + np.pi) / (2 * np.pi) * 719).astype(int)] - 0.5) * 2
    r = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    pud = np.clip((wob - r) * 120, 0, 1)
    inside = gradient([(0, (1, 2, 8)), (0.6, (4, 8, 26)), (0.8, (14, 24, 60)), (1, (24, 36, 80))])
    stars(inside, 5000, 96, mask=pud, bright=1.1)
    moon(inside, 1300, 2830, 70, seed=9, brightness=3.0)
    glow(inside, 1300, 2830, 220, (140, 160, 220), 0.12)
    ripple = 1 + (noise(H, W, 30, 97, sx=4, sy=0.5) - 0.5) * 0.08
    img = img * (1 - pud[..., None]) + inside * pud[..., None] * ripple[..., None]
    rim = np.clip(1 - np.abs(wob - r) * 60, 0, 1) * (yy < cy)
    img += (rim * 0.04)[..., None] * lin((255, 180, 110))
    spec = dict(exposure=1.0, bloom=0.55, grain=0.045, seed=8)

    def text(im):
        place(im, ["Clear skies are", "closer than they look."], font("Cardo-Italic.ttf", 120), 1300, line_gap=1.15)
    return img, spec, text


# ------------------------------------------------------------------ 09 Flugzeugfenster über Stadtlichtern
def s09_plane_window():
    img = gradient([(0, (20, 22, 27)), (0.5, (28, 30, 36)), (1, (12, 13, 16))])
    img *= (0.9 + 0.2 * fbm(H, W, 300, 101, 3))[..., None]
    cx, cy, ww, wh = 1080, 2060, 1360, 2060
    x0, y0, x1, y1 = cx - ww / 2, cy - wh / 2, cx + ww / 2, cy + wh / 2

    def rrect(b, r):
        m = np.zeros((H, W), np.uint8)
        cv2.rectangle(m, (int(b[0] + r), int(b[1])), (int(b[2] - r), int(b[3])), 255, -1)
        cv2.rectangle(m, (int(b[0]), int(b[1] + r)), (int(b[2]), int(b[3] - r)), 255, -1)
        for ccx, ccy in ((b[0] + r, b[1] + r), (b[2] - r, b[1] + r), (b[0] + r, b[3] - r), (b[2] - r, b[3] - r)):
            cv2.circle(m, (int(ccx), int(ccy)), int(r), 255, -1, lineType=cv2.LINE_AA)
        return blur(m.astype(np.float32) / 255, 1.5)
    outer = rrect((x0, y0, x1, y1), 620)
    inner = rrect((x0 + 70, y0 + 70, x1 - 70, y1 - 70), 555)
    # Ausblick
    hz = 1760
    view = gradient([(0, (2, 3, 10)), (0.3, (6, 9, 24)), (hz / H, (40, 44, 70)), (hz / H + 0.002, (8, 8, 12)),
                     (1, (3, 3, 5))])
    skym = (np.arange(H) < hz)[:, None] * np.ones((1, W), np.float32)
    stars(view, 2200, 102, mask=skym * inner, bright=0.8)
    rng = np.random.default_rng(103)
    f = 900.0
    layer = np.zeros((H, W, 3), np.float32)
    pts = []
    zs_fine = 1500 / np.arange(30, 1300, 3.0)
    for X in np.arange(-7000, 8000, 170):                       # Straßen in Blickrichtung
        for Z in zs_fine:
            if rng.random() < 0.16:
                pts.append((X + rng.normal(0, 6), Z))
    for Zs in 1500 / np.arange(30, 1300, 26.0):                  # Querstraßen
        for X in np.arange(-9000, 9000, 22 * Zs):
            if rng.random() < 0.3:
                pts.append((X, Zs))
    blob = lambda X, Z: np.exp(-((X - 600) / 4200) ** 2) * (0.55 + 0.45 * np.sin(X / 900 + Z * 0.7) ** 2)
    for X, Z in pts:
        if rng.random() > blob(X, Z):
            continue
        sx, sy = cx + 0.9 * X / Z, hz + 1500 / Z
        if not (0 <= sx < W and hz < sy < H):
            continue
        col = (255, 176, 90) if rng.random() < 0.78 else (230, 236, 255)
        layer[int(sy), int(sx)] += lin(col) * rng.uniform(25, 80) * min(1.0, 2.5 / Z + 0.5)
    patch = fbm(H, W, 260, 104, 4, sx=2.5, sy=0.5)
    layer *= np.clip((patch - 0.42) * 3.2, 0, 1)[..., None]
    layer = cv2.GaussianBlur(layer, (0, 0), 1.6) * 0.8
    layer += blur(layer, 40) * 0.6
    view += layer
    view += np.exp(-((np.arange(H) - hz) / 90.0) ** 2)[:, None, None] * lin((120, 80, 50)) * 0.08
    bezel = np.clip(outer - inner, 0, 1)
    yy = np.arange(H, dtype=np.float32)[:, None]
    shade = 0.7 + 0.6 * np.clip((yy - y0) / wh, 0, 1)
    img = img * (1 - outer[..., None]) + bezel[..., None] * lin((52, 54, 60)) * shade[..., None] + inner[..., None] * view
    img += (blur(bezel, 26) * inner * 0.06)[..., None] * lin((60, 60, 70)) * -1
    img += (blur(inner, 120) * (1 - inner) * outer * 0.06)[..., None] * lin((255, 170, 100))
    spec = dict(exposure=1.0, bloom=0.6, grain=0.045, seed=9)

    def text(im):
        place(im, ["You're higher", "than you think."], font("Cardo-Italic.ttf", 112), 1290, line_gap=1.12)
    return img, spec, text


# ------------------------------------------------------------------ 10 Schlüsselloch in den Wolken
def s10_keyhole():
    img = gradient([(0, (2, 4, 10)), (1, (6, 9, 20))])
    stars(img, 7000, 111, bright=0.8)
    cx, cy, r = 1080, 1520, 250
    yy = np.arange(H, dtype=np.float32)[:, None]
    xx = np.arange(W, dtype=np.float32)[None, :]
    circ = r - np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    t = np.clip((yy - (cy + 120)) / (2420 - cy - 120), 0, 1)
    halfw = 110 + 130 * t
    trap = np.minimum(halfw - np.abs(xx - cx), np.minimum(yy - (cy + 100), 2420 - yy))
    sd = np.maximum(circ, trap)                     # >0 innerhalb des Lochs
    edge_n = (fbm(H, W, 60, 112, 4) - 0.5) * 70
    hole = np.clip((sd + edge_n) / 18 + 0.5, 0, 1)
    moon(img, cx, cy, 150, seed=12, brightness=3.2)
    glow(img, cx, cy, 300, (170, 180, 210), 0.12)
    dens = fbm(H, W, 420, 113, 6)
    detail = fbm(H, W, 80, 114, 4)
    dist = np.sqrt((xx - cx) ** 2 + ((yy - cy) * 0.8) ** 2)
    lit = 0.08 + 1.4 * np.exp(-dist / 520) + 0.6 * np.exp(-np.clip(-(sd + edge_n), 0, None) / 40)
    lit *= np.clip(1 - (yy - 1500) / 2600, 0.12, 1)
    ctex = (0.45 + 0.8 * dens * (0.6 + 0.6 * detail))
    cloud = (ctex * lit)[..., None] * lin((150, 156, 176)) * 0.65
    cover = 1 - hole
    img = img * (1 - cover[..., None]) + cloud * cover[..., None]
    rim = np.exp(-np.abs(sd + edge_n) / 14) * (sd + edge_n < 0)
    img += (rim * 0.5)[..., None] * lin((220, 226, 240))
    spec = dict(exposure=1.0, bloom=0.6, grain=0.04, seed=10)

    def text(im):
        place(im, "You hold the key.", font("Cardo-Italic.ttf", 150), 2860)
    return img, spec, text


SCENES = [
    ("satellitenkette", s01_satellites),
    ("mond_i", s02_moon_i),
    ("laechelnder_himmel", s03_smile),
    ("steg_im_nebel", s04_pier),
    ("fensterkreuz_plus", s05_window_plus),
    ("nachtzug_ekg", s06_train_ekg),
    ("kielwasser_haken", s07_wake_check),
    ("pfuetze_sternenhimmel", s08_puddle),
    ("flugzeugfenster", s09_plane_window),
    ("schluesselloch_wolken", s10_keyhole),
]


def main(only=None):
    OUT.mkdir(parents=True, exist_ok=True)
    QA.mkdir(parents=True, exist_ok=True)
    finals = []
    for i, (name, fn) in enumerate(SCENES, 1):
        if only and i not in only:
            continue
        lin_img, spec, text = fn()
        clean = finish(lin_img, **spec)
        im = clean.copy()
        text(im)
        p = save(im, OUT / f"{i:02d}_{name}.jpg")
        save(mockup.preview(im), OUT / f"{i:02d}_{name}_vorschau.jpg")
        finals.append(p)
        if i == 1:
            hk = mockup.hook(clean, N)
            save(hk, OUT / "00_hook.jpg")
            mockup.tiktok_sim(hk).save(QA / "hook_tiktok_sim.png")
        if i == len(SCENES):
            save(mockup.end_slide(clean, N), OUT / f"{len(SCENES) + 1:02d}_ende.jpg")
        print("ok", p.name, flush=True)
    if not only:
        mockup.contact_sheet(finals).save(QA / "kontaktbogen.png")


if __name__ == "__main__":
    main({int(a) for a in sys.argv[1:]} or None)
