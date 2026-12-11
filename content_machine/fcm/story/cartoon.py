"""Comic-Zeichenbaukasten für POV-Storys: Figuren, Kulissen, POV-Hand, Requisiten, Display.

Alles wird 2× überabgetastet gezeichnet und dann verkleinert (weiche Kanten), mit dicken dunklen Konturen
und flachen Farben. Eigener Stil: große Köpfe, kräftige Augenbrauen, Wangenröte – frei kombinierbar
über ein `look`-Dict pro Figur (siehe docs/STORY_FORMAT.md).
"""
from __future__ import annotations

import math
import random
from functools import lru_cache
from typing import Dict, List, Optional, Sequence, Tuple

from PIL import Image, ImageDraw, ImageFilter

from ..render.text import font

SS = 2                       # Überabtastung
OUT = (24, 22, 30)           # Konturfarbe
OL = 7                       # Konturbreite (1×)
W, H = 1080, 1920
SW, SH = 1210, 2150          # Kulissen-Leinwand (Platz für Kamerafahrten)

Color = Tuple[int, int, int]


def hexc(c) -> Color:
    if isinstance(c, (list, tuple)):
        return tuple(int(v) for v in c[:3])
    c = c.lstrip("#")
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def shade(c: Color, f: float) -> Color:
    return tuple(max(0, min(255, int(v * f))) for v in c)


class Pen:
    """Zeichnet in 1×-Koordinaten auf eine 2×-Leinwand."""

    def __init__(self, w: int, h: int, bg=(0, 0, 0, 0)):
        self.w, self.h = w, h
        self.im = Image.new("RGBA", (w * SS, h * SS), bg)
        self.d = ImageDraw.Draw(self.im)

    def _p(self, pts):
        return [(x * SS, y * SS) for x, y in pts]

    def _b(self, box):
        return [v * SS for v in box]

    def poly(self, pts, fill, ol: Optional[float] = OL, oc=OUT):
        self.d.polygon(self._p(pts), fill=fill, outline=oc if ol else None, width=int((ol or 0) * SS) or 1)

    def ell(self, box, fill, ol: Optional[float] = OL, oc=OUT):
        self.d.ellipse(self._b(box), fill=fill, outline=oc if ol else None, width=int((ol or 0) * SS) or 1)

    def rrect(self, box, r, fill, ol: Optional[float] = OL, oc=OUT):
        self.d.rounded_rectangle(self._b(box), int(r * SS), fill=fill, outline=oc if ol else None,
                                 width=int((ol or 0) * SS) or 1)

    def line(self, pts, fill=OUT, width=OL):
        self.d.line(self._p(pts), fill=fill, width=int(width * SS), joint="curve")
        r = width * SS / 2
        for x, y in self._p([pts[0], pts[-1]]):
            self.d.ellipse([x - r, y - r, x + r, y + r], fill=fill)

    def arc(self, box, a0, a1, fill=OUT, width=OL):
        self.d.arc(self._b(box), a0, a1, fill=fill, width=int(width * SS))

    def chord(self, box, a0, a1, fill, ol: Optional[float] = OL):
        self.d.chord(self._b(box), a0, a1, fill=fill, outline=OUT if ol else None, width=int((ol or 0) * SS) or 1)

    def text(self, xy, s, size, fill=OUT, weight="black", anchor="mm"):
        self.d.text((xy[0] * SS, xy[1] * SS), s, font=font(weight, int(size * SS)), fill=fill, anchor=anchor)

    def done(self) -> Image.Image:
        return self.im.resize((self.w, self.h), Image.LANCZOS)


# ====================================================================== Figuren
CW, CH = 760, 2000     # Figur-Sprite (1×): Kopf oben, Füße unten bei y≈1960
EXPRS = ("neutral", "happy", "shocked", "angry", "sad", "sly", "worried")

DEFAULT_LOOK = {
    "skin": "#F2C29B", "hair": "short", "hair_color": "#3B2A20", "top": "tshirt", "top_color": "#4A7BD0",
    "accent": "#D8413A", "pants": "#2E3446", "shoes": "#1E1E24", "glasses": None, "glasses_color": "#1E1E24",
    "mustache": False, "name_tag": "", "build": 1.0,
}


def _brow_y(expr):
    return {"shocked": -26, "worried": -10, "sad": -6, "angry": 10}.get(expr, 0)


def draw_character(look: Dict, expr: str = "neutral", mouth: str = "closed", blink: bool = False,
                   step: int = 0) -> Image.Image:
    L = {**DEFAULT_LOOK, **(look or {})}
    skin, hc = hexc(L["skin"]), hexc(L["hair_color"])
    top, acc = hexc(L["top_color"]), hexc(L["accent"])
    pants, shoes = hexc(L["pants"]), hexc(L["shoes"])
    b = float(L["build"])
    p = Pen(CW, CH)
    cx = CW / 2
    sw = 250 * b                       # halbe Schulterbreite
    # --- Beine (Schritt-Phase: ein Bein leicht angehoben)
    lift = {0: (0, 0), 1: (-50, 0), 2: (0, -50)}[step % 3]
    for i, sx in enumerate((-1, 1)):
        x0 = cx - 140 if sx < 0 else cx + 15
        y1 = 1900 + lift[i]
        p.rrect((x0, 1380, x0 + 125, y1), 40, pants)
        p.ell((x0 - 25, y1 - 45, x0 + 150, y1 + 70), shoes)
    # --- hinteres Haar (Zopf/lang)
    if L["hair"] == "ponytail":
        p.ell((cx + 150, 300, cx + 300, 700), hc)
    if L["hair"] == "long":
        p.rrect((cx - 245, 260, cx + 245, 860), 120, hc)
    # --- Arme
    for sx in (-1, 1):
        ax = cx + sx * (sw - 10)
        p.rrect((ax - 70, 760, ax + 70, 1420), 65, top)
        p.ell((ax - 62, 1360, ax + 62, 1480), skin)
    # --- Rumpf
    p.rrect((cx - sw, 700, cx + sw, 1480), 150, top)
    p.rrect((cx - sw + 20, 1380, cx + sw - 20, 1500), 30, pants)
    t = L["top"]
    if t == "uniform":
        p.poly([(cx - 90, 705), (cx, 800), (cx + 90, 705)], (250, 250, 250))
        p.rrect((cx + 60, 880, cx + 220, 960), 14, (250, 250, 250), ol=5)
        if L["name_tag"]:
            p.text((cx + 140, 920), L["name_tag"], 34, OUT, "bold")
        p.rrect((cx - sw + 20, 1100, cx + sw - 20, 1150), 10, acc, ol=5)
    elif t == "cardigan":
        p.poly([(cx - 80, 705), (cx, 1000), (cx + 80, 705)], acc)
        for k in range(4):
            p.ell((cx - 14, 1040 + k * 90, cx + 14, 1068 + k * 90), (240, 230, 210), ol=4)
    elif t == "shirt_tie":
        p.poly([(cx - 70, 705), (cx, 780), (cx + 70, 705)], (250, 250, 250))
        p.poly([(cx - 26, 770), (cx + 26, 770), (cx + 40, 1080), (cx, 1140), (cx - 40, 1080)], acc)
    elif t == "hoodie":
        p.rrect((cx - 170, 640, cx + 170, 760), 60, shade(top, 0.85))
        for sx in (-1, 1):
            p.line([(cx + sx * 50, 760), (cx + sx * 56, 940)], (240, 240, 240), 9)
        p.rrect((cx - 160, 1180, cx + 160, 1330), 40, shade(top, 0.9), ol=5)
    else:  # tshirt
        p.arc((cx - 90, 640, cx + 90, 780), 20, 160, OUT, 6)
    # --- Hals, Ohren, Kopf
    p.rrect((cx - 55, 560, cx + 55, 730), 20, skin)
    for sx in (-1, 1):
        ex = cx + sx * 232
        p.ell((ex - 42, 360, ex + 42, 460), skin)
    p.ell((cx - 235, 130, cx + 235, 640), skin)
    # --- Haare oben
    h = L["hair"]
    if h in ("short", "ponytail", "long", "bun"):
        p.chord((cx - 245, 110, cx + 245, 520), 180, 360, hc)
        p.poly([(cx - 240, 320), (cx - 200, 220), (cx - 60, 250), (cx + 40, 205), (cx + 180, 240), (cx + 240, 320),
                (cx + 238, 270), (cx + 200, 170), (cx - 200, 170), (cx - 238, 270)], hc, ol=None)
        if h == "bun":
            p.ell((cx - 85, 40, cx + 85, 190), hc)
    elif h == "curly":
        rnd = random.Random(7)
        for a in range(0, 181, 18):
            ang = math.radians(180 + a)
            x, y = cx + 220 * math.cos(ang), 330 + 200 * math.sin(ang)
            p.ell((x - 70, y - 70, x + 70, y + 70), hc)
    elif h == "bald":
        for sx in (-1, 1):
            p.ell((cx + sx * 215 - 40, 300, cx + sx * 215 + 40, 420), hc)
    elif h == "cap":
        p.chord((cx - 245, 100, cx + 245, 520), 180, 360, hc)
        p.poly([(cx - 200, 300), (cx + 320, 285), (cx + 330, 330), (cx - 200, 335)], shade(hc, 0.8))
        p.ell((cx - 22, 110, cx + 22, 150), shade(hc, 0.7), ol=4)
    # --- Gesicht
    ey = 400
    eyes = [(cx - 95, ey), (cx + 95, ey)]
    by = _brow_y(expr)
    for i, (x, y) in enumerate(eyes):
        s = -1 if i == 0 else 1
        if blink or expr == "happy":
            p.arc((x - 40, y - 26, x + 40, y + 30), 200 if expr == "happy" else 10, 340 if expr == "happy" else 170,
                  OUT, 9)
        else:
            rx, ry = (48, 58) if expr in ("shocked", "worried") else (40, 46)
            if expr == "angry":
                ry = 36
            p.ell((x - rx, y - ry, x + rx, y + ry), (255, 255, 255), ol=6)
            pr = 12 if expr == "shocked" else 19
            dx = 10 if expr == "sly" else 0
            p.ell((x - pr + dx, y - pr + 4, x + pr + dx, y + pr + 4), OUT, ol=None)
            p.ell((x - pr / 2 + dx + 4, y - pr / 2, x + dx + 4, y), (255, 255, 255), ol=None)
            if expr == "sly":
                p.chord((x - rx - 4, y - ry - 6, x + rx + 4, y + ry), 180, 360, skin, ol=6)
        # Brauen
        inner, outer = (x - s * 45, y - 78 + by), (x + s * 45, y - 78 + by)
        if expr == "angry":
            inner = (inner[0], inner[1] + 26)
        elif expr in ("sad", "worried"):
            inner = (inner[0], inner[1] - 22)
        elif expr == "sly" and i == 1:
            outer = (outer[0], outer[1] - 22)
        p.line([outer, inner], OUT if L["hair"] in ("bald",) else shade(hc, 0.75), 16)
    if L["glasses"]:
        gc = hexc(L["glasses_color"])
        for x, y in eyes:
            if L["glasses"] == "square":
                p.rrect((x - 68, y - 58, x + 68, y + 58), 18, None, 9, gc)
            else:
                p.ell((x - 66, y - 66, x + 66, y + 66), None, 9, gc)
        p.line([(cx - 30, ey - 8), (cx + 30, ey - 8)], gc, 9)
    # Nase
    p.arc((cx - 26, 440, cx + 26, 500), 20, 160, shade(skin, 0.6), 7)
    # Wangen
    if expr in ("happy", "sly", "worried") or L.get("blush"):
        for x, _ in eyes:
            p.ell((x - 45, 470, x + 45, 515), (240, 130, 130, 120), ol=None)
    if L["mustache"]:
        p.poly([(cx - 90, 525), (cx, 505), (cx + 90, 525), (cx + 70, 548), (cx, 532), (cx - 70, 548)], hc, ol=4)
    # Mund
    my = 560
    if mouth == "open":
        if expr == "shocked":
            p.ell((cx - 38, my - 40, cx + 38, my + 55), (110, 28, 40))
        else:
            p.ell((cx - 55, my - 25, cx + 55, my + 35), (110, 28, 40))
            p.chord((cx - 32, my + 2, cx + 32, my + 40), 180, 360, (230, 110, 120), ol=None)
    else:
        if expr == "shocked":
            p.ell((cx - 18, my - 14, cx + 18, my + 24), (110, 28, 40), ol=6)
        elif expr == "happy":
            p.chord((cx - 70, my - 50, cx + 70, my + 40), 0, 180, (110, 28, 40))
        elif expr in ("angry", "sad", "worried"):
            p.arc((cx - 50, my, cx + 50, my + 60), 200, 340, OUT, 9)
        elif expr == "sly":
            p.arc((cx - 60, my - 50, cx + 50, my + 20), 20, 120, OUT, 9)
        else:
            p.arc((cx - 50, my - 40, cx + 50, my + 15), 30, 150, OUT, 9)
    return p.done()


# ====================================================================== POV-Hand & Requisiten
HW, HH = 640, 900


def draw_prop(p: Pen, prop: str, cx: float, cy: float, data: Dict):
    if prop == "gum":
        p.rrect((cx - 90, cy - 120, cx + 90, cy + 110), 18, hexc(data.get("color", "#2FB5A3")))
        p.rrect((cx - 70, cy - 70, cx + 70, cy + 10), 10, (250, 250, 250), ol=5)
        p.text((cx, cy - 30), data.get("label", "MINZ"), 40, OUT)
    elif prop == "bon":
        top = cy - 340
        pts = [(cx - 150, top + 12 * (k % 2)) for k in range(0)]
        zig = [(cx - 150 + k * 25, top + (12 if k % 2 else 0)) for k in range(13)]
        p.poly(zig + [(cx + 150, cy + 260), (cx - 150, cy + 260)], (252, 252, 248), ol=5)
        lines = data.get("lines", ["KAUFHALLE", "Kasse 3", "1x Kaugummi  0,99", "", "GEWINN", "10.000,00 €"])
        y = top + 60
        for i, s in enumerate(lines):
            big = i == len(lines) - 1
            col = (205, 35, 45) if big else OUT
            p.text((cx, y), s, 44 if big else (30 if i else 36), col, "black" if (big or i == 0) else "semi")
            y += 56 if big else 44
        for k in range(18):
            x = cx - 110 + k * 13
            p.d.rectangle([x * SS, (cy + 180) * SS, (x + 6 + (k % 3) * 2) * SS, (cy + 240) * SS], fill=OUT)
    elif prop == "phone":
        p.rrect((cx - 110, cy - 220, cx + 110, cy + 200), 30, (30, 30, 36))
        p.rrect((cx - 92, cy - 200, cx + 92, cy + 180), 20, hexc(data.get("screen", "#9FD3FF")), ol=None)
        p.text((cx, cy - 20), data.get("label", ""), 34, OUT)
    elif prop == "cash":
        for k in range(3):
            p.rrect((cx - 150 + k * 10, cy - 80 - k * 14, cx + 150 + k * 10, cy + 70 - k * 14), 10, (128, 196, 140), ol=5)
        p.text((cx + 20, cy - 35), data.get("label", "100"), 60, (40, 90, 50))


@lru_cache(maxsize=16)
def draw_hand(prop: str, skin: str, sleeve: str, data_key: str = "{}") -> Image.Image:
    import json
    data = json.loads(data_key)
    p = Pen(HW, HH)
    sk, sl = hexc(skin), hexc(sleeve)
    p.poly([(330, 900), (640, 900), (640, 560), (520, 520), (300, 700)], sl)
    p.ell((230, 470, 520, 760), sk)
    if prop and prop != "none":
        draw_prop(p, prop, 360, 380, data)
    for k in range(3):                        # Finger über dem Gegenstand
        y = 500 + k * 62
        p.rrect((190 - k * 6, y, 330, y + 64), 32, sk)
    p.ell((360, 420, 470, 560), sk)           # Daumen
    return p.done()


# ====================================================================== Kulissen
PALETTE = [(226, 70, 60), (66, 120, 214), (246, 196, 64), (70, 170, 96), (160, 84, 190), (240, 130, 50),
           (90, 190, 200), (232, 232, 236), (200, 60, 110)]


class Persp:
    """Einpunkt-Perspektive: Welt (X, Y, z) -> Bild. Y nach unten, z = Tiefe (1 = vorne)."""

    def __init__(self, vx, vy, f):
        self.vx, self.vy, self.f = vx, vy, f

    def __call__(self, X, Y, z):
        return self.vx + X * self.f / z, self.vy + Y * self.f / z


def _quad(P, pts3):
    return [P(*q) for q in pts3]


def aisle(seed: int = 3, sign: str = "LAGER", store: str = "KAUFHALLE") -> Tuple[Image.Image, Image.Image, Dict]:
    """Supermarkt-Gang in Zentralperspektive."""
    rnd = random.Random(seed)
    p = Pen(SW, SH, (236, 232, 222, 255))
    P = Persp(SW / 2, 1020, SW / 2)
    zf = 4.4
    yc, yf, ys = -1.7, 1.0, -0.75      # Decke, Boden, Regal-Oberkante
    # Decke + Lichtpaneele
    p.poly(_quad(P, [(-1, yc, 1), (1, yc, 1), (1, yc, zf), (-1, yc, zf)]), (242, 240, 234), ol=None)
    z = 1.2
    while z < zf - 0.3:
        p.poly(_quad(P, [(-0.28, yc, z), (0.28, yc, z), (0.28, yc, z + 0.45), (-0.28, yc, z + 0.45)]),
               (255, 255, 252), ol=4)
        z += 0.9
    # Rückwand mit Tür
    p.poly(_quad(P, [(-1, yc, zf), (1, yc, zf), (1, yf, zf), (-1, yf, zf)]), (226, 222, 210))
    p.poly(_quad(P, [(-0.3, 0.05, zf), (0.3, 0.05, zf), (0.3, yf, zf), (-0.3, yf, zf)]), (150, 156, 166))
    x0, y0 = P(-0.22, -0.18, zf)
    x1, y1 = P(0.22, -0.02, zf)
    p.rrect((x0, y0, x1, y1), 6, (250, 250, 250), ol=4)
    p.text(((x0 + x1) / 2, (y0 + y1) / 2), sign, 22)
    # Boden (Schachbrett)
    zs = [0.55]
    while zs[-1] < zf:
        zs.append(min(zf, zs[-1] * 1.22))
    for j in range(len(zs) - 1):
        for i in range(8):
            Xa, Xb = -1 + i * 0.25, -1 + (i + 1) * 0.25
            col = (214, 206, 190) if (i + j) % 2 else (236, 230, 216)
            p.poly(_quad(P, [(Xa, yf, zs[j]), (Xb, yf, zs[j]), (Xb, yf, zs[j + 1]), (Xa, yf, zs[j + 1])]), col,
                   ol=1.5, oc=(190, 182, 166))
    # Regale links/rechts
    for X in (-1, 1):
        p.poly(_quad(P, [(X, yc, 0.6), (X, yc, zf), (X, ys, zf), (X, ys, 0.6)]), (232, 228, 218), ol=None)
        p.poly(_quad(P, [(X, ys, 0.6), (X, ys, zf), (X, yf, zf), (X, yf, 0.6)]), (70, 74, 84))
        levels = [ys + k * (yf - ys) / 5 for k in range(6)]
        for k in range(5):
            ya, yb = levels[k] + 0.03, levels[k + 1] - 0.03
            z = 0.6
            while z < zf - 0.05:
                dz = rnd.uniform(0.12, 0.32) * (z ** 0.6)
                zb = min(zf, z + dz)
                hgt = rnd.uniform(0.55, 0.95)
                col = rnd.choice(PALETTE)
                p.poly(_quad(P, [(X, yb - (yb - ya) * hgt, z), (X, yb - (yb - ya) * hgt, zb), (X, yb, zb),
                                 (X, yb, z)]), col, ol=3)
                z = zb + 0.015
            p.poly(_quad(P, [(X, yb, 0.6), (X, yb, zf), (X, yb + 0.05, zf), (X, yb + 0.05, 0.6)]), (246, 210, 70),
                   ol=2)
    # Kamera-Halbkugel an der Decke (Atmosphäre)
    cx, cy = P(-0.7, yc, 1.6)
    p.ell((cx - 60, cy - 10, cx + 60, cy + 90), (40, 40, 46))
    # Schild
    sx, sy = P(0.9, -1.2, 1.5)
    p.rrect((sx - 150, sy - 60, sx + 30, sy + 60), 10, (40, 150, 90))
    p.text((sx - 60, sy), store[:9], 30, (255, 255, 255))
    meta = {"persp": (P.vx, P.vy, P.f), "floor": yf}
    return p.done(), Image.new("RGBA", (SW, SH), (0, 0, 0, 0)), meta


def checkout(store: str = "KAUFHALLE", seed: int = 5) -> Tuple[Image.Image, Image.Image, Dict]:
    """Blick über das Kassenband auf die Kassiererin. Display rechts (Inhalt kommt als Overlay)."""
    rnd = random.Random(seed)
    p = Pen(SW, SH, (232, 228, 216, 255))
    # Decke & Lichter
    p.d.rectangle([0, 0, SW * SS, 420 * SS], fill=(242, 240, 234))
    for x in (120, 520, 920):
        p.rrect((x, 120, x + 200, 170), 8, (255, 255, 252), ol=4)
    # Firmenschild
    p.rrect((260, 260, 950, 390), 18, (40, 150, 90))
    p.text((605, 325), store, 72, (255, 255, 255))
    # Hintergrundregal frontal
    p.rrect((-20, 560, SW + 20, 1330), 6, (70, 74, 84))
    for row in range(5):
        y0 = 580 + row * 150
        x = -10
        while x < SW:
            w = rnd.randint(36, 80)
            hgt = rnd.randint(70, 120)
            p.rrect((x, y0 + 130 - hgt, x + w, y0 + 130), 4, rnd.choice(PALETTE), ol=3)
            x += w + 6
        p.rrect((-20, y0 + 130, SW + 20, y0 + 146), 2, (246, 210, 70), ol=2)
    fg = Pen(SW, SH)
    # Kassentisch + Band
    fg.poly([(-40, 1420), (SW + 40, 1420), (SW + 40, SH + 40), (-40, SH + 40)], (96, 100, 112))
    fg.poly([(-40, 1400), (SW + 40, 1400), (SW + 40, 1440), (-40, 1440)], (150, 154, 164))
    fg.poly([(330, 1440), (770, 1440), (1010, SH + 40), (60, SH + 40)], (34, 34, 40))
    for k in range(9):
        t = (k / 9) ** 1.6
        y = 1440 + t * (SH - 1440)
        xl = 330 + (60 - 330) * t
        xr = 770 + (1010 - 770) * t
        fg.line([(xl + 10, y), (xr - 10, y)], (60, 60, 70), 4)
    fg.rrect((800, 1450, 1000, 1560), 10, (60, 70, 80))
    fg.rrect((815, 1462, 985, 1545), 6, (120, 200, 220), ol=3)
    # Display-Säule
    fg.rrect((1040, 1000, 1080, 1420), 8, (80, 84, 94))
    fg.rrect((860, 700, 1190, 1000), 24, (60, 64, 74))
    meta = {"screen": (885, 725, 1165, 975), "cast_default": {"x": 0.47, "y": 1900, "scale": 0.72}}
    return p.done(), fg.done(), meta


def display(store: str = "KAUFHALLE") -> Tuple[Image.Image, Image.Image, Dict]:
    """Nahaufnahme des Kassendisplays vor unscharfem Laden."""
    bg = checkout(store)[0].filter(ImageFilter.GaussianBlur(22))
    p = Pen(SW, SH)
    p.rrect((90, 560, 1120, 1360), 60, (56, 60, 70))
    p.rrect((120, 590, 1090, 1330), 40, (40, 44, 52), ol=4)
    p.rrect((560, 1360, 650, 2200), 10, (80, 84, 94))
    bg.alpha_composite(p.done())
    meta = {"screen": (150, 620, 1060, 1300)}
    return bg, Image.new("RGBA", (SW, SH), (0, 0, 0, 0)), meta


SETS = {"aisle": aisle, "checkout": checkout, "display": display}


def draw_screen(size: Tuple[int, int], text: str, flash: bool = False, on: bool = True, color="#7CFFB2") -> Image.Image:
    """LCD-Inhalt: grünes Display, mehrzeiliger Text, optional blinkend (Gold)."""
    w, h = size
    bg = (22, 64, 44) if not flash else ((90, 70, 10) if on else (40, 32, 8))
    fg = hexc(color) if not flash else (255, 214, 90)
    p = Pen(w, h, (*bg, 255))
    lines = text.split("\n")
    n = len(lines)
    for i, s in enumerate(lines):
        size = min(h / (n + 0.6) * 0.8, w / max(4, len(s)) * 1.6)
        p.text((w / 2, h * (i + 0.5 + 0.3) / (n + 0.6)), s, size, fg)
    im = p.done()
    glow = im.filter(ImageFilter.GaussianBlur(6))
    return Image.blend(glow, im, 0.7)
