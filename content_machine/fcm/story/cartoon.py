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
EXPRS = ("neutral", "happy", "shocked", "angry", "sad", "sly", "worried", "drink")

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
        if L["top"] == "tracksuit":                      # Jogger: enges Bündchen über dem Schuh
            p.rrect((x0 + 4, y1 - 110, x0 + 121, y1 - 62), 14, shade(pants, 0.72), ol=5)
        p.ell((x0 - 25, y1 - 45, x0 + 150, y1 + 70), shoes)
    # --- hinteres Haar (Zopf/lang)
    if L["hair"] == "ponytail":
        p.ell((cx + 150, 300, cx + 300, 700), hc)
    if L["hair"] == "long":
        p.rrect((cx - 245, 260, cx + 245, 860), 120, hc)
    # --- Arme
    for sx in (-1, 1):
        ax = cx + sx * (sw - 10)
        if sx == 1 and expr == "drink" and L.get("flask"):
            continue                                     # rechter Arm ist zum Trinken gehoben (unten gezeichnet)
        p.rrect((ax - 70, 760, ax + 70, 1420), 65, top)
        if L["top"] == "tracksuit":                      # dunkle Ärmelbündchen
            p.rrect((ax - 66, 1318, ax + 66, 1372), 16, shade(top, 0.6), ol=5)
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
    elif t == "tracksuit":                               # Fleece-Trainingsjacke mit Kapuze + Reißverschluss
        p.rrect((cx - 175, 630, cx + 175, 770), 60, shade(top, 0.85))
        dark = shade(top, 0.55)
        p.line([(cx, 760), (cx, 1470)], dark, 9)
        p.ell((cx - 12, 980, cx + 12, 1020), (200, 200, 206), ol=4)
        p.line([(cx + 70, 860), (cx + 190, 930)], dark, 6)          # Brusttaschen-Reißverschluss
        for sx in (-1, 1):                                          # Teilungsnähte
            p.line([(cx + sx * (sw - 30), 800), (cx + sx * 40, 1180)], shade(top, 0.8), 5)
        p.rrect((cx - sw + 20, 1400, cx + sw - 20, 1460), 18, dark, ol=5)
    elif t == "coat":                                   # langer, geflickter Wintermantel
        p.rrect((cx - sw - 12, 700, cx + sw + 12, 1760), 120, top)
        p.line([(cx, 760), (cx, 1740)], shade(top, 0.6), 7)
        for sx in (-1, 1):                                          # Revers
            p.poly([(cx + sx * 40, 700), (cx + sx * 175, 705), (cx + sx * 95, 960), (cx + sx * 8, 760)], shade(top, 0.82))
            p.rrect((cx + sx * 150 - 60, 1240, cx + sx * 150 + 60, 1330), 12, shade(top, 0.78), ol=5)   # Taschen
        for k in range(4):
            p.ell((cx + 18, 900 + k * 150, cx + 50, 932 + k * 150), shade(top, 0.5), ol=4)
        pc = L.get("patch_color", "#C9A86A")                        # Flicken mit Stichen
        for (x0, y0, w, h, c) in ((cx - 205, 1000, 110, 95, pc), (cx + 90, 1480, 120, 100, L.get("patch2", "#6E8FB5"))):
            p.rrect((x0, y0, x0 + w, y0 + h), 10, hexc(c), ol=5)
            for k in range(5):
                p.line([(x0 + 10 + k * w / 5, y0 - 8), (x0 + 16 + k * w / 5, y0 + 6)], OUT, 3)
        p.line([(cx - sw + 10, 1140), (cx + sw - 10, 1150)], hexc(L.get("rope", "#B8925A")), 14)   # Strick als Gürtel
    else:  # tshirt
        p.arc((cx - 90, 640, cx + 90, 780), 20, 160, OUT, 6)
    # --- Hals, Ohren, Kopf
    p.rrect((cx - 55, 560, cx + 55, 730), 20, skin)
    if L.get("scarf"):                                   # Schal mit hängendem Ende
        sc = hexc(L["scarf"])
        p.rrect((cx + 40, 700, cx + 130, 1060), 26, sc)
        for k in range(3):
            p.line([(cx + 48, 790 + k * 90), (cx + 122, 790 + k * 90)], shade(sc, 0.65), 10)
        p.rrect((cx - 175, 640, cx + 175, 760), 50, sc)
        for k in range(4):
            p.line([(cx - 120 + k * 80, 650), (cx - 120 + k * 80, 750)], shade(sc, 0.65), 8)
    for sx in (-1, 1):
        ex = cx + sx * 232
        p.ell((ex - 42, 360, ex + 42, 460), skin)
    p.ell((cx - 235, 130, cx + 235, 640), skin)
    if L.get("earrings"):                                # Creolen
        for sx in (-1, 1):
            ex = cx + sx * 236
            p.ell((ex - 26, 448, ex + 26, 512), None, 8, hexc(L.get("earrings_color", "#E8B830")))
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
    elif h == "fade":                                    # kurze Seiten, voller Pony (Fringe)
        side = tuple(int(a * 0.45 + b * 0.55) for a, b in zip(hc, skin))
        p.chord((cx - 240, 120, cx + 240, 520), 180, 360, side, ol=None)
        for sx in (-1, 1):
            p.rrect((cx + sx * 225 - 18, 250, cx + sx * 225 + 18, 380), 14, side, ol=None)
        p.ell((cx - 210, 50, cx + 210, 300), hc)
        zig = [(cx - 205 + k * 41, 305 if k % 2 else 262) for k in range(11)]
        p.poly([(cx - 212, 180)] + zig + [(cx + 212, 180)], hc)
        for k in range(5):                                          # Strähnen
            x = cx - 150 + k * 75
            p.line([(x, 110), (x + 25, 230)], shade(hc, 0.7), 5)
    elif h == "wild":                                    # wild abstehende Haare (zerzaustes Genie)
        spikes = []
        for k in range(15):
            a = math.radians(160 + k * (220 / 14))
            r = 330 if k % 2 else 250
            spikes.append((cx + r * math.cos(a), 330 + r * 0.95 * math.sin(a)))
        p.poly([(cx - 240, 400)] + spikes + [(cx + 240, 400), (cx + 200, 260), (cx - 200, 260)], hc)
        for sx in (-1, 1):                                          # Büschel über den Ohren
            p.poly([(cx + sx * 220, 300), (cx + sx * 330, 330), (cx + sx * 260, 380), (cx + sx * 320, 430),
                    (cx + sx * 230, 440)], hc)
    elif h == "beanie":                                  # Strickmütze mit Bommel, Haarbüschel an der Seite
        for sx in (-1, 1):
            p.poly([(cx + sx * 215, 300), (cx + sx * 270, 360), (cx + sx * 225, 380), (cx + sx * 250, 430),
                    (cx + sx * 205, 420)], hc)
        bc = hexc(L.get("beanie_color", "#C0392B"))
        p.chord((cx - 250, 60, cx + 250, 480), 180, 360, bc)
        for k in range(7):
            x = cx - 180 + k * 60
            p.line([(x, 120 + abs(k - 3) * 12), (x, 250)], shade(bc, 0.75), 6)
        p.rrect((cx - 262, 220, cx + 262, 310), 34, shade(bc, 0.85))
        p.ell((cx - 60, 10, cx + 60, 120), hexc(L.get("pompom", "#F2EBDD")))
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
        if blink or expr in ("happy", "drink"):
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
            p.ell((x - 45, 470, x + 45, 515), tuple(int(a * 0.55 + b * 0.45) for a, b in zip(skin, (240, 130, 130))), ol=None)
    if L.get("beard"):                                   # Vollbart (Mund wird darauf gezeichnet)
        bcol = hexc(L["beard"]) if isinstance(L["beard"], str) else hc
        pts = []
        for k in range(17):
            a = math.radians(0 + k * (180 / 16))
            r = 250 if k % 2 else 228
            pts.append((cx + 232 * math.cos(a) * (r / 240), 470 + (r + 30) * math.sin(a)))
        p.poly([(cx + 232, 380)] + pts + [(cx - 232, 380), (cx - 200, 470), (cx - 120, 520), (cx + 120, 520),
                                          (cx + 200, 470)], bcol)
        p.poly([(cx - 100, 525), (cx, 500), (cx + 100, 525), (cx + 80, 552), (cx, 535), (cx - 80, 552)], shade(bcol, 0.85), ol=4)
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
    if L.get("flask"):                                   # Flachmann: in der Hand oder beim Schluck am Mund
        fc = hexc(L.get("flask_color", "#B8BEC8"))
        if expr == "drink":
            sx0, sy0 = cx + 6, 556                          # Ausguss am Mund, Flasche schräg nach oben rechts
            ang = math.radians(-38)
            ux, uy = math.cos(ang), math.sin(ang)           # Längsachse
            vx, vy = -uy, ux
            def R(a, b):
                return (sx0 + ux * a + vx * b, sy0 + uy * a + vy * b)
            shoulder, elbow, hand = (cx + sw - 20, 800), (cx + sw + 70, 640), R(150, 40)
            for w, c in ((150, OUT), (134, top)):
                p.line([shoulder, elbow, hand], c, w)
            p.poly([R(30, -55), R(250, -55), R(250, 55), R(30, 55)], fc)
            p.poly([R(0, -22), R(32, -22), R(32, 22), R(0, 22)], (60, 60, 66))
            p.line([R(60, -30), R(230, -30)], (240, 244, 250), 9)
            hx, hy = R(150, 40)
            p.ell((hx - 70, hy - 60, hx + 70, hy + 70), skin)
        else:
            hx, hy = cx + sw - 10, 1400
            p.rrect((hx - 60, hy - 170, hx + 60, hy + 40), 22, fc)
            p.rrect((hx - 22, hy - 205, hx + 22, hy - 168), 6, (60, 60, 66))
            p.line([(hx - 30, hy - 140), (hx - 30, hy + 10)], (240, 244, 250), 9)
            p.ell((hx - 62, hy - 40, hx + 62, hy + 80), skin)            # Finger davor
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
    elif prop == "scanner":                   # Ticket-Prüfgerät (Zug)
        p.rrect((cx - 120, cy - 250, cx + 120, cy + 230), 34, (246, 196, 64))
        p.rrect((cx - 96, cy - 226, cx + 96, cy - 10), 16, (30, 30, 36), ol=5)
        p.rrect((cx - 84, cy - 214, cx + 84, cy - 22), 10, hexc(data.get("screen", "#2FB36B")), ol=None)
        for i, s in enumerate(str(data.get("label", "GÜLTIG")).split("\n")[:2]):
            p.text((cx, cy - 150 + i * 70), s, 38 if i == 0 else 30, (255, 255, 255))
        for k in range(3):
            p.ell((cx - 80 + k * 60, cy + 40, cx - 40 + k * 60, cy + 80), (60, 60, 70), ol=4)
        p.rrect((cx - 70, cy + 120, cx + 70, cy + 190), 12, (60, 60, 70), ol=4)
    elif prop == "bottle":                    # Plastik-Pfandflasche
        p.rrect((cx - 34, cy - 330, cx + 34, cy - 270), 10, hexc(data.get("cap", "#2F6FD0")))
        p.poly([(cx - 34, cy - 272), (cx + 34, cy - 272), (cx + 95, cy - 150), (cx - 95, cy - 150)], (196, 226, 240))
        p.rrect((cx - 100, cy - 160, cx + 100, cy + 260), 40, (196, 226, 240))
        p.line([(cx - 60, cy - 120), (cx - 60, cy + 220)], (240, 250, 255), 12)
        p.rrect((cx - 100, cy - 40, cx + 100, cy + 110), 6, (250, 250, 246), ol=5)
        for i, s in enumerate(str(data.get("label", "PFAND\n0,25 €")).split("\n")[:2]):
            p.text((cx, cy - 4 + i * 62), s, 36 if i == 0 else 30, OUT)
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


def checkout(store: str = "KAUFHALLE", seed: int = 5, sign: str = "center",
             display_x: int = 0) -> Tuple[Image.Image, Image.Image, Dict]:
    """Blick über das Kassenband auf die Kassiererin. Display rechts (Inhalt kommt als Overlay)."""
    rnd = random.Random(seed)
    p = Pen(SW, SH, (232, 228, 216, 255))
    # Decke & Lichter
    p.d.rectangle([0, 0, SW * SS, 420 * SS], fill=(242, 240, 234))
    for x in (120, 520, 920):
        p.rrect((x, 120, x + 200, 170), 8, (255, 255, 252), ol=4)
    # Firmenschild
    if sign == "right":                                 # Platz oben links für den Bon-Tracker
        p.rrect((540, 260, 1060, 390), 18, (40, 150, 90))
        p.text((800, 325), store, 66, (255, 255, 255))
    else:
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
    dx = int(display_x)                                 # negativ = Display weiter ins Bild (Text nicht angeschnitten)
    fg.rrect((1040 + dx, 1000, 1080 + dx, 1420), 8, (80, 84, 94))
    fg.rrect((860 + dx, 700, 1190 + dx, 1000), 24, (60, 64, 74))
    meta = {"screen": (885 + dx, 725, 1165 + dx, 975), "cast_default": {"x": 0.47, "y": 1900, "scale": 0.72}}
    return p.done(), fg.done(), meta


def _landscape(p: "Pen", box, seed: int = 1, night: bool = False):
    """Blick aus dem Zugfenster: Himmel, Hügel, Bäume (verwischt durch Tempo)."""
    x0, y0, x1, y1 = box
    rnd = random.Random(seed)
    sky = (120, 186, 236) if not night else (36, 44, 84)
    p.rrect((x0, y0, x1, y1), 10, sky, ol=None)
    hy = y0 + (y1 - y0) * 0.62
    p.poly([(x0, hy), (x0 + (x1 - x0) * 0.3, hy - (y1 - y0) * 0.12), (x0 + (x1 - x0) * 0.7, hy - (y1 - y0) * 0.04),
            (x1, hy - (y1 - y0) * 0.1), (x1, y1), (x0, y1)], (96, 168, 92) if not night else (30, 56, 44), ol=None)
    for _ in range(3):
        tx = rnd.uniform(x0 + 10, x1 - 10)
        r = (x1 - x0) * rnd.uniform(0.05, 0.09)
        p.ell((tx - r, hy - r * 1.6, tx + r, hy + r * 0.2), (58, 128, 70) if not night else (20, 40, 30), ol=None)
    for k in range(4):                                   # Tempo-Streifen
        yy = y0 + (y1 - y0) * (0.72 + k * 0.06)
        p.line([(x0 + 6, yy), (x1 - 6, yy)], (140, 200, 130) if not night else (50, 80, 60), 3)


def wagon(seed: int = 4, line: str = "EXPRESS 404", night: bool = False) -> Tuple[Image.Image, Image.Image, Dict]:
    """Großraumwagen eines Zuges in Zentralperspektive: Sitzreihen, Fenster, Gepäckablage."""
    rnd = random.Random(seed)
    p = Pen(SW, SH, (220, 224, 230, 255))
    fg = Pen(SW, SH)
    P = Persp(SW / 2, 1000, SW / 2)
    zf = 5.0
    yc, yf = -1.6, 1.0
    wall, seat_c, head_c = (226, 230, 236), (46, 88, 160), (238, 240, 244)
    # Decke mit Lichtband
    p.poly(_quad(P, [(-1, yc, 0.55), (1, yc, 0.55), (1, yc, zf), (-1, yc, zf)]), (238, 240, 244), ol=None)
    p.poly(_quad(P, [(-0.12, yc, 0.55), (0.12, yc, 0.55), (0.12, yc, zf), (-0.12, yc, zf)]), (255, 255, 250), ol=3)
    # Rückwand mit Schiebetür + LED-Anzeige
    p.poly(_quad(P, [(-1, yc, zf), (1, yc, zf), (1, yf, zf), (-1, yf, zf)]), (206, 210, 218))
    p.poly(_quad(P, [(-0.34, -0.95, zf), (0.34, -0.95, zf), (0.34, yf, zf), (-0.34, yf, zf)]), (150, 158, 172))
    p.poly(_quad(P, [(-0.22, -0.8, zf), (0.22, -0.8, zf), (0.22, 0.05, zf), (-0.22, 0.05, zf)]), (170, 205, 230), ol=4)
    sx0, sy0 = P(-0.5, -1.42, zf)
    sx1, sy1 = P(0.5, -1.08, zf)
    p.rrect((sx0 - 6, sy0 - 6, sx1 + 6, sy1 + 6), 6, (40, 40, 46))
    # Boden mit Gangteppich
    p.poly(_quad(P, [(-1, yf, 0.55), (1, yf, 0.55), (1, yf, zf), (-1, yf, zf)]), (150, 154, 162), ol=None)
    p.poly(_quad(P, [(-0.36, yf, 0.55), (0.36, yf, 0.55), (0.36, yf, zf), (-0.36, yf, zf)]), (178, 66, 70), ol=3)
    # Seitenwände mit Fenstern
    for X in (-1, 1):
        p.poly(_quad(P, [(X, yc, 0.55), (X, yc, zf), (X, yf, zf), (X, yf, 0.55)]), wall, ol=3)
        z = 0.75
        while z < zf - 0.4:
            q = _quad(P, [(X, -0.95, z), (X, -0.95, z + 0.62), (X, -0.12, z + 0.62), (X, -0.12, z)])
            xs, ys = [a for a, _ in q], [b for _, b in q]
            win = Pen(SW, SH)
            _landscape(win, (min(xs), min(ys), max(xs), max(ys)), seed=int(z * 10) + (X > 0))
            mask = Image.new("L", (SW * SS, SH * SS), 0)
            ImageDraw.Draw(mask).polygon([(a * SS, b * SS) for a, b in q], fill=255)
            p.im.paste(win.im, (0, 0), mask)
            p.poly(q, None, ol=6)
            z += 0.8
        # Gepäckablage
        Xi = X * 0.7
        p.poly(_quad(P, [(X, -1.05, 0.55), (X, -1.05, zf), (Xi, -1.0, zf), (Xi, -1.0, 0.55)]), (196, 200, 210), ol=3)
        p.poly(_quad(P, [(Xi, -1.0, 0.55), (Xi, -1.0, zf), (Xi, -0.94, zf), (Xi, -0.94, 0.55)]), (120, 126, 140), ol=2)
    # Sitzreihen von hinten nach vorne (Rückenlehnen zur Kamera)
    rows = []
    z = zf - 0.45
    while z > 0.5:
        rows.append(z)
        z -= 0.62
    for z in rows:
        tgt = fg if z < 1.2 else p
        for X, Xi in ((-1, -0.38), (1, 0.38)):
            # Seitenfläche zum Gang
            tgt.poly(_quad(P, [(Xi, -0.25, z), (Xi, -0.25, z + 0.12), (Xi, yf - 0.25, z + 0.12), (Xi, yf - 0.25, z)]),
                     shade(seat_c, 0.7), ol=3)
            tgt.poly(_quad(P, [(Xi, -0.25, z), (X, -0.25, z), (X, yf - 0.25, z), (Xi, yf - 0.25, z)]), seat_c, ol=4)
            # Kopfteil-Schoner + Griff
            tgt.poly(_quad(P, [(Xi + (X - Xi) * 0.1, -0.25, z), (X - (X - Xi) * 0.1, -0.25, z),
                               (X - (X - Xi) * 0.1, -0.02, z), (Xi + (X - Xi) * 0.1, -0.02, z)]), head_c, ol=3)
            gx, gy = P(Xi + (X - Xi) * 0.08, -0.3, z)
            r = 22 / z
            tgt.ell((gx - r, gy - r, gx + r, gy + r), (120, 126, 140), ol=3)
            # Sitz-Fuß
            tgt.poly(_quad(P, [(Xi + 0.05 * X, yf - 0.25, z + 0.02), (Xi + 0.12 * X, yf - 0.25, z + 0.02),
                               (Xi + 0.12 * X, yf, z + 0.02), (Xi + 0.05 * X, yf, z + 0.02)]), (90, 94, 104), ol=2)
    meta = {"persp": (P.vx, P.vy, P.f), "floor": yf, "screen": (sx0, sy0, sx1, sy1), "screen_behind": True,
            "screen_style": {"bg": (14, 10, 6), "color": "#FFB347"}}
    return p.done(), fg.done(), meta


def doors(line: str = "EXPRESS 404", seed: int = 2, night: bool = False) -> Tuple[Image.Image, Image.Image, Dict]:
    """Einstiegsbereich frontal: Schiebetüren mit Fenstern, LED-Anzeige darüber, Haltestangen."""
    p = Pen(SW, SH, (214, 218, 226, 255))
    # Decke
    p.d.rectangle([0, 0, SW * SS, 380 * SS], fill=(236, 238, 242))
    for x in (140, 520, 900):
        p.rrect((x, 120, x + 170, 160), 8, (255, 255, 250), ol=4)
    # LED-Anzeige
    p.rrect((200, 300, 1010, 520), 22, (50, 52, 58))
    # Wandpaneele
    p.rrect((-20, 560, 230, 1700), 20, (228, 232, 238))
    p.rrect((980, 560, SW + 20, 1700), 20, (228, 232, 238))
    # Türrahmen + zwei Türflügel
    p.rrect((230, 560, 980, 1720), 24, (196, 46, 52))
    for x0 in (260, 610):
        p.rrect((x0, 590, x0 + 340, 1700), 18, (200, 204, 212))
        p.rrect((x0 + 40, 650, x0 + 300, 1160), 16, (120, 186, 236), ol=None)
        _landscape(p, (x0 + 40, 650, x0 + 300, 1160), seed=seed + x0, night=night)
        p.rrect((x0 + 40, 650, x0 + 300, 1160), 16, None, ol=7)
    p.line([(605, 590), (605, 1700)], OUT, 8)
    # Türöffner-Knopf
    p.ell((1030, 1060, 1110, 1140), (70, 170, 96))
    p.ell((1052, 1082, 1088, 1118), (240, 240, 240), ol=3)
    # Boden
    p.poly([(-40, 1700), (SW + 40, 1700), (SW + 40, SH + 40), (-40, SH + 40)], (150, 154, 162))
    p.poly([(230, 1700), (980, 1700), (1040, 1760), (170, 1760)], (246, 196, 64), ol=4)
    fg = Pen(SW, SH)
    for x in (95, 1115):                                 # Haltestangen
        fg.rrect((x - 18, 380, x + 18, 2200), 18, (200, 204, 212), ol=5)
    meta = {"screen": (230, 325, 980, 495), "cast_default": {"x": 0.5, "y": 1960, "scale": 0.74},
            "screen_style": {"bg": (14, 10, 6), "color": "#FFB347"}}
    return p.done(), fg.done(), meta


def display(store: str = "KAUFHALLE", base: str = "checkout") -> Tuple[Image.Image, Image.Image, Dict]:
    """Nahaufnahme des Kassendisplays vor unscharfem Laden."""
    src = {"checkout": lambda: checkout(store), "doors": lambda: doors(), "wagon": lambda: wagon()}[base]()
    bg = src[0].filter(ImageFilter.GaussianBlur(22))
    p = Pen(SW, SH)
    p.rrect((90, 560, 1120, 1360), 60, (56, 60, 70))
    p.rrect((120, 590, 1090, 1330), 40, (40, 44, 52), ol=4)
    p.rrect((560, 1360, 650, 2200), 10, (80, 84, 94))
    bg.alpha_composite(p.done())
    meta = {"screen": (150, 620, 1060, 1300)}
    if base != "checkout":
        meta["screen_style"] = {"bg": (14, 10, 6), "color": "#FFB347"}
    return bg, Image.new("RGBA", (SW, SH), (0, 0, 0, 0)), meta


def _portal(px: float, py: float, rx: float, ry: float, on: bool, seed: int = 9, split: bool = False):
    """Ring aus Pfandflaschen; eingeschaltet mit violett-blauem Wirbel und Leuchten."""
    rnd = random.Random(seed)
    lay = Pen(SW, SH)
    if on:
        lay.ell((px - rx, py - ry, px + rx, py + ry), (70, 30, 150), ol=None)
        for k in range(9):                                          # Spiralarme
            f = 1 - k / 9
            col = (120 + 15 * k, 70 + 18 * k, 230) if k % 2 else (80 + 10 * k, 210, 255)
            lay.ell((px - rx * f, py - ry * f, px + rx * f, py + ry * f), col, ol=None)
            for j in range(3):
                a0 = (k * 47 + j * 120) % 360
                lay.arc((px - rx * f, py - ry * f, px + rx * f, py + ry * f), a0, a0 + 80, (255, 255, 255), 6)
        lay.ell((px - rx * 0.12, py - ry * 0.12, px + rx * 0.12, py + ry * 0.12), (255, 255, 255), ol=None)
    im = lay.done()
    if on:
        glow = Pen(SW, SH)
        glow.ell((px - rx * 1.35, py - ry * 1.25, px + rx * 1.35, py + ry * 1.25), (150, 110, 255, 150), ol=None)
        g = glow.done().filter(ImageFilter.GaussianBlur(60))
        g.alpha_composite(im)
        im = g
    ring = Pen(SW, SH)
    n = 34
    for k in range(n):                                              # Flaschen entlang der Ellipse
        a = 2 * math.pi * k / n
        x, y = px + (rx + 30) * math.cos(a), py + (ry + 30) * math.sin(a)
        col = rnd.choice([(196, 226, 240), (150, 205, 160), (200, 160, 110), (210, 230, 246)])
        w, h = 34, 74
        ca, sa = math.cos(a + math.pi / 2), math.sin(a + math.pi / 2)
        pts = [(-w, -h), (w, -h), (w, h), (-w, h)]
        ring.poly([(x + u * ca - v * sa, y + u * sa + v * ca) for u, v in pts], col, ol=4)
        cap = [(-14, -h - 18), (14, -h - 18), (14, -h), (-14, -h)]
        ring.poly([(x + u * ca - v * sa, y + u * sa + v * ca) for u, v in cap], rnd.choice([(47, 111, 208), (216, 65, 58), (246, 196, 64)]), ol=3)
    ring_im = ring.done()
    # Kabel zur Autobatterie
    cab = Pen(SW, SH)
    cab.line([(px + rx * 0.7, py + ry + 40), (px + rx + 60, py + ry + 140), (px + rx + 150, py + ry + 170)], (30, 30, 34), 10)
    cab.rrect((px + rx + 120, py + ry + 120, px + rx + 260, py + ry + 230), 12, (40, 42, 48))
    cab.rrect((px + rx + 140, py + ry + 104, px + rx + 170, py + ry + 122), 4, (216, 65, 58), ol=3)
    ring_im.alpha_composite(cab.done())
    if split:                      # Ring separat: das animierte Portal kommt dazwischen
        return im, ring_im
    im.alpha_composite(ring_im)
    return im


def bridge(portal: str = "off", px: float = 605, py: float = 1050, rx: float = 270, ry: float = 400,
           seed: int = 6) -> Tuple[Image.Image, Image.Image, Dict]:
    """Unter der Brücke bei Nacht: Betonbogen, Fluss mit Stadtlichtern, Lager mit Matratze, Einkaufswagen,
    Feuertonne, Lichterkette. Optional ein Portal aus Pfandflaschen (portal = off | on)."""
    rnd = random.Random(seed)
    p = Pen(SW, SH, (54, 58, 70, 255))
    # Bogenöffnung: Nachthimmel, Stadt, Fluss
    p.rrect((150, 260, 1060, 1500), 420, (26, 34, 70))
    for k in range(40):
        x, y = rnd.uniform(220, 990), rnd.uniform(320, 760)
        p.ell((x - 3, y - 3, x + 3, y + 3), (240, 240, 210), ol=None)
    for k in range(11):                                             # Skyline
        x0 = 170 + k * 82
        h = rnd.uniform(140, 380)
        p.rrect((x0, 1180 - h, x0 + 74, 1240), 4, (34, 40, 66), ol=3)
        for j in range(int(h // 60)):
            if rnd.random() < 0.6:
                wy = 1180 - h + 26 + j * 56
                p.rrect((x0 + 18, wy, x0 + 34, wy + 22), 2, (250, 214, 120), ol=None)
    p.rrect((150, 1240, 1060, 1500), 10, (22, 46, 78), ol=None)     # Fluss mit Spiegelungen
    for k in range(18):
        x, y = rnd.uniform(200, 1000), rnd.uniform(1260, 1480)
        p.line([(x, y), (x + rnd.uniform(30, 90), y)], (250, 214, 120), 4)
    # Beton: Bogenrand und Decke
    p.rrect((150, 260, 1060, 1500), 420, None, ol=26, oc=(88, 92, 104))
    p.d.rectangle([0, 0, SW * SS, 150 * SS], fill=(70, 74, 86))
    for x in range(0, SW, 160):
        p.line([(x, 150), (x + 40, 0)], (58, 62, 74), 8)
    # Wandflächen mit Kritzel-Graffiti (ohne Schrift)
    for (x0, y0, c) in ((30, 900, (216, 65, 58)), (1080, 760, (246, 196, 64)), (40, 560, (90, 190, 200))):
        for k in range(3):
            p.ell((x0 + k * 30, y0 + k * 26, x0 + 110 + k * 30, y0 + 70 + k * 26), None, 9, c)
    # Lichterkette über dem Bogen
    pts = [(160 + k * 45, 300 + 70 * math.sin(k / 20 * math.pi)) for k in range(21)]
    p.line(pts, (30, 30, 34), 4)
    for k, (x, y) in enumerate(pts[1:-1]):
        c = [(255, 214, 90), (255, 140, 90), (160, 230, 255)][k % 3]
        p.ell((x - 11, y + 4, x + 11, y + 30), c, ol=3)
    # Boden (Pflaster)
    p.poly([(-40, 1500), (SW + 40, 1500), (SW + 40, SH + 40), (-40, SH + 40)], (96, 98, 108))
    for j in range(7):
        y = 1530 + j * j * 14
        p.line([(-40, y), (SW + 40, y)], (80, 82, 92), 4)
    # Lager links: Matratze, Schlafsack, Kartons
    p.poly([(-30, 1600), (330, 1560), (380, 1660), (-30, 1720)], (150, 120, 150))
    p.rrect((20, 1530, 300, 1640), 50, (60, 120, 170))
    p.rrect((60, 1380, 260, 1560), 8, (186, 140, 90))
    p.line([(60, 1430), (260, 1430)], (150, 110, 70), 5)
    p.rrect((-20, 1300, 120, 1540), 8, (176, 132, 84))
    # Einkaufswagen rechts
    cx0, cy0 = 960, 1380
    p.poly([(cx0, cy0), (cx0 + 220, cy0), (cx0 + 190, cy0 + 170), (cx0 + 30, cy0 + 170)], (170, 176, 188, 120), ol=6)
    for k in range(1, 6):
        p.line([(cx0 + k * 37, cy0), (cx0 + 30 + k * 27, cy0 + 170)], (150, 156, 168), 3)
    for k in range(3):
        bx = cx0 + 40 + k * 55
        p.rrect((bx, cy0 - 70, bx + 34, cy0 + 10), 8, (196, 226, 240), ol=4)
    p.line([(cx0 - 40, cy0 - 30), (cx0, cy0)], (150, 156, 168), 7)
    for wx in (cx0 + 40, cx0 + 180):
        p.ell((wx - 18, cy0 + 190, wx + 18, cy0 + 226), (30, 30, 34), ol=3)
    # Feuertonne mit Glut (links hinten)
    fx, fy = 340, 1400
    glow = Pen(SW, SH)
    glow.ell((fx - 260, fy - 300, fx + 260, fy + 160), (255, 150, 60, 110), ol=None)
    im = p.done()
    im.alpha_composite(glow.done().filter(ImageFilter.GaussianBlur(50)))
    p2 = Pen(SW, SH)
    p2.rrect((fx - 70, fy - 60, fx + 70, fy + 120), 12, (120, 70, 60))
    for k in range(3):
        p2.line([(fx - 70, fy - 20 + k * 50), (fx + 70, fy - 20 + k * 50)], (90, 50, 44), 5)
    p2.poly([(fx - 60, fy - 60), (fx - 30, fy - 140), (fx - 5, fy - 90), (fx + 20, fy - 170), (fx + 45, fy - 95),
             (fx + 60, fy - 60)], (255, 150, 50))
    p2.poly([(fx - 30, fy - 60), (fx - 10, fy - 110), (fx + 15, fy - 80), (fx + 30, fy - 60)], (255, 226, 110), ol=None)
    im.alpha_composite(p2.done())
    anim = None
    if portal in ("off", "on"):
        im.alpha_composite(_portal(px, py, rx, ry, portal == "on"))
    elif portal == "anim":         # animiertes Pixel-Portal (pixelfx arcane/portal, MIT) zwischen Glühen und Flaschenring
        glow = Pen(SW, SH)
        glow.ell((px - rx * 1.35, py - ry * 1.25, px + rx * 1.35, py + ry * 1.25), (150, 110, 255, 120), ol=None)
        im.alpha_composite(glow.done().filter(ImageFilter.GaussianBlur(60)))
        under, ring_im = _portal(px, py, rx, ry, False, split=True)
        im.alpha_composite(under)
        anim = {"sheet": "assets/fx/pixelfx_arcane_portal.png", "frame": (152, 116), "cols": 8, "frames": 72, "fps": 30,
                "src": (47, 33, 105, 102), "center": (76, 70), "scale": 2 * ry / 60.0, "at": (px, py), "over": ring_im}
    fg = Pen(SW, SH)                                                # Flaschen vorne am Boden
    for k, x in enumerate((70, 130, 1100, 1150)):
        fg.rrect((x - 22, 2010 - (k % 2) * 30, x + 22, 2130), 10, (196, 226, 240), ol=5)
        fg.rrect((x - 10, 1985 - (k % 2) * 30, x + 10, 2012 - (k % 2) * 30), 4, (47, 111, 208), ol=3)
    meta = {"cast_default": {"x": 0.5, "y": 1960, "scale": 0.74}}
    if anim:
        meta["anim"] = anim
    return im, fg.done(), meta


SETS = {"aisle": aisle, "checkout": checkout, "display": display, "wagon": wagon, "doors": doors, "bridge": bridge}


def draw_screen(size: Tuple[int, int], text: str, flash: bool = False, on: bool = True, color="#7CFFB2",
                bg_color=(22, 64, 44)) -> Image.Image:
    """LCD-Inhalt: grünes Display, mehrzeiliger Text, optional blinkend (Gold)."""
    w, h = size
    bg = tuple(bg_color) if not flash else ((90, 70, 10) if on else (40, 32, 8))
    fg = hexc(color) if not flash else (255, 214, 90)
    p = Pen(w, h, (*bg, 255))
    lines = text.split("\n")
    n = len(lines)
    for i, s in enumerate(lines):
        size = min(h / (n + 0.6) * 0.8, w / max(4, len(s)) * 1.6)
        while size > 12 and font("black", int(size)).getlength(s) > w * 0.88:   # nie über den Rand
            size *= 0.94
        p.text((w / 2, h * (i + 0.5 + 0.3) / (n + 0.6)), s, size, fg)
    im = p.done()
    glow = im.filter(ImageFilter.GaussianBlur(6))
    return Image.blend(glow, im, 0.7)
