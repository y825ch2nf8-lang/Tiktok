#!/usr/bin/env python3
"""Figuren-Vorlagen: vier Stilrichtungen × vier Serienfiguren als Vorschau-Sheets (skia, alles im Code).

    python3 tools/figure_styles.py [--out output/figuren_vorlagen]

Stile: A Cartoon Pro (Cel-Shading) · B Knete/3D-Toy · C Anime/Webtoon · D Sticker-Meme · E Story-Illustration
(+ 9:16-Format-Vorschau mit Kassenbon-Tracker).
Figuren: Opa Kalle, Benni, Jana, Oma Gerda – gleiche Farben/Merkmale wie in den Serien, nur neu gezeichnet.
Keine Bilder von außen, keine KI: frei nutzbar, eigenes Design.
"""
from __future__ import annotations

import argparse
import math
from pathlib import Path

import skia

FONT = "Inter"
CW, CH = 600, 1000          # Zelle pro Figur
LIGHT = (-0.55, -0.83)      # Licht von oben links


# ------------------------------------------------------------------ Farben
def rgb(h: str):
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def col(h: str, a: int = 255) -> int:
    r, g, b = rgb(h)
    return skia.Color(r, g, b, a)


def hexc(r, g, b) -> str:
    return "#%02X%02X%02X" % tuple(max(0, min(255, int(round(v)))) for v in (r, g, b))


def dark(h: str, f: float) -> str:
    r, g, b = rgb(h)
    # etwas Blau/Violett in den Schatten (wirkt lebendiger als reines Abdunkeln)
    return hexc(r * f, g * f, b * f + (1 - f) * 40)


def lift(h: str, t: float) -> str:
    r, g, b = rgb(h)
    return hexc(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t * 0.9)


# ------------------------------------------------------------------ Pfade
def oval(cx, cy, rx, ry) -> skia.Path:
    p = skia.Path()
    p.addOval(skia.Rect.MakeLTRB(cx - rx, cy - ry, cx + rx, cy + ry))
    return p


def rrect(l, t, r, b, rad) -> skia.Path:
    p = skia.Path()
    p.addRRect(skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(l, t, r, b), rad, rad))
    return p


def smooth(pts, closed=True) -> skia.Path:
    """Glatter Pfad durch Punkte (Quadratik über Mittelpunkte)."""
    p = skia.Path()
    n = len(pts)
    mid = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    if closed:
        p.moveTo(*mid(pts[-1], pts[0]))
        for i in range(n):
            m = mid(pts[i], pts[(i + 1) % n])
            p.quadTo(pts[i][0], pts[i][1], m[0], m[1])
        p.close()
    else:
        p.moveTo(*pts[0])
        for i in range(1, n - 1):
            m = mid(pts[i], pts[i + 1])
            p.quadTo(pts[i][0], pts[i][1], m[0], m[1])
        p.lineTo(*pts[-1])
    return p


def poly(pts) -> skia.Path:
    p = skia.Path()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    p.close()
    return p


def capsule(x1, y1, x2, y2, w) -> skia.Path:
    L = math.hypot(x2 - x1, y2 - y1)
    p = rrect(-w / 2, 0, w / 2, L, w / 2)
    m = skia.Matrix()
    m.setRotate(math.degrees(math.atan2(-(x2 - x1), y2 - y1)))
    m.postTranslate(x1, y1)
    p.transform(m)
    return p


def moved(p: skia.Path, dx, dy) -> skia.Path:
    q = skia.Path(p)
    q.offset(dx, dy)
    return q


def op(a, b, kind) -> skia.Path:
    r = skia.Op(a, b, kind)
    return r if r is not None else skia.Path()


DIFF, INTER, UNION = skia.PathOp.kDifference_PathOp, skia.PathOp.kIntersect_PathOp, skia.PathOp.kUnion_PathOp


def blur(s):
    return skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, s)


# ------------------------------------------------------------------ Maler (Stil-abhängiges Schattieren)
class Painter:
    def __init__(self, cv, st):
        self.cv, self.st = cv, st

    def fill(self, path, h, a=255, mf=None):
        self.cv.drawPath(path, skia.Paint(AntiAlias=True, Color=col(h, a), MaskFilter=mf))

    def line(self, path, h, w, a=255):
        self.cv.drawPath(path, skia.Paint(AntiAlias=True, Color=col(h, a), Style=skia.Paint.kStroke_Style,
                                          StrokeWidth=w, StrokeCap=skia.Paint.kRound_Cap,
                                          StrokeJoin=skia.Paint.kRound_Join))

    def part(self, path, h, outline=True, shade=True):
        st, cv = self.st, self.cv
        mode = st["mode"]
        if mode == "clay":
            b = path.getBounds()
            r = max(b.width(), b.height())
            lx, ly = b.centerX() - b.width() * 0.22, b.centerY() - b.height() * 0.28
            sh = skia.GradientShader.MakeRadial(skia.Point(lx, ly), r * 0.9,
                                                [col(lift(h, 0.32)), col(h), col(dark(h, 0.6))], [0.0, 0.42, 1.0])
            cv.drawPath(path, skia.Paint(AntiAlias=True, Shader=sh))
            if shade:
                cv.save()
                cv.clipPath(path, doAntiAlias=True)
                cv.drawPath(path, skia.Paint(AntiAlias=True, Color=col(dark(h, 0.4), 90), Style=skia.Paint.kStroke_Style,
                                             StrokeWidth=max(6, r * 0.07), MaskFilter=blur(max(3, r * 0.035))))
                spec = skia.Paint(AntiAlias=True, Color=skia.Color(255, 255, 255, 120), MaskFilter=blur(max(2, r * 0.03)))
                cv.drawOval(skia.Rect.MakeXYWH(lx - r * 0.1, ly - r * 0.06, r * 0.2, r * 0.11), spec)
                cv.restore()
            return
        self.fill(path, h)
        if mode == "cel" and shade:
            k = st["shade_k"]
            shadow = op(path, moved(path, LIGHT[0] * k, LIGHT[1] * k), DIFF)
            self.fill(shadow, dark(h, st["shadow_f"]))
            hi = op(path, moved(path, -LIGHT[0] * k * 0.45, -LIGHT[1] * k * 0.45), DIFF)
            self.fill(hi, lift(h, 0.28), 200)
        if outline and st["lw"]:
            self.line(path, st["line"], st["lw"])

    def ao(self, path, strength=70, s=10):
        """weicher Kontaktschatten (z. B. Kopf auf Hals)"""
        if self.st["mode"] != "flat":
            self.fill(path, "#2A1E2E", strength, blur(s))


class Collector(Painter):
    """Sammelt nur die Umrisse (für den Sticker-Rand), zeichnet nichts."""

    def __init__(self, st):
        super().__init__(None, st)
        self.paths = []

    def fill(self, *a, **k):
        pass

    def line(self, *a, **k):
        pass

    def ao(self, *a, **k):
        pass

    def part(self, path, h, outline=True, shade=True):
        self.paths.append(path)


# ------------------------------------------------------------------ Stile
STYLES = {
    "A": dict(name="Cartoon Pro", sub="Moderner 2D-Look mit Licht und Schatten – wie große Storytime-Kanäle",
              mode="cel", line="#2B1D1A", lw=6, shade_k=22, shadow_f=0.78, eye="cartoon",
              head=(330, 150, 160), torso=(480, 765, 250, 232), arm=(56, 34), leg=(70, 905), shoe=(118, 58),
              bg=("#FFE6BF", "#FF9F7A"), deco="dots"),
    "B": dict(name="Knete / 3D-Toy", sub="Weiche 3D-Optik wie Vinyl-Figuren – fällt im Feed sofort auf",
              mode="clay", line="#000000", lw=0, eye="clay",
              head=(370, 178, 170), torso=(545, 805, 228, 262), arm=(64, 38), leg=(84, 900), shoe=(128, 64),
              bg=("#DDEBFF", "#A9C6F2"), deco="studio"),
    "C": dict(name="Anime / Webtoon", sub="Schlanker, ausdrucksstark – spricht junge Zielgruppe an",
              mode="cel", line="#3A2638", lw=3.6, shade_k=14, shadow_f=0.8, eye="anime",
              head=(246, 122, 138), torso=(384, 655, 212, 176), arm=(40, 23), leg=(56, 905), shoe=(90, 44),
              bg=("#F2D9FF", "#FF9CC9"), deco="speed"),
    "D": dict(name="Sticker-Meme", sub="Knallige Farben, dicker Rand, übertriebene Gesichter – Meme-Energie",
              mode="flat", line="#141018", lw=9, eye="sticker",
              head=(320, 168, 166), torso=(492, 770, 250, 236), arm=(60, 36), leg=(76, 905), shoe=(124, 60),
              bg=("#FFE45C", "#FFB627"), deco="burst"),
    "E": dict(name="Story-Illustration", sub="Erwachsene Proportionen, klare Outlines, echte Kulisse – Look der großen „Stell dir vor“-Storys",
              mode="cel", line="#1E1A1C", lw=4.5, shade_k=10, shadow_f=0.86, eye="story",
              head=(184, 66, 80), torso=(262, 552, 186, 164), arm=(37, 20), leg=(46, 905), shoe=(80, 35),
              bg=("#4FA8F0", "#CFEAFF"), deco="street"),
}

CHARS = [
    dict(id="kalle", name="Opa Kalle", role="rülpst Portale auf", skin="#F0C3A0", hair="wild", hair_c="#F1F0EA",
         beard=True, iris="#5B7DB1", top="coat", top_c="#7A5A3A", top2="#A8825A", pants_c="#4A4A55",
         shoe_c="#3A2A22", expr="sly", prop="flask", old=True, pose={"r": "hold"}),
    dict(id="benni", name="Benni", role="stottert „K-Kalle!“", skin="#F6D0AE", hair="beanie", hair_c="#7A4A2A",
         hat_c="#EE7A2A", iris="#4F8A3A", top="hoodie", top_c="#5E8A44", scarf="#D23B3B", pants_c="#3E5A8A",
         shoe_c="#F2F2F2", expr="shocked", pose={"l": "cheek", "r": "cheek"}),
    dict(id="jana", name="Jana", role="Kassiererin, frech", skin="#F4C7A1", hair="ponytail", hair_c="#8A4B2A",
         iris="#7A5230", top="uniform", top_c="#D8413A", top2="#F6C440", pants_c="#2B3550", shoe_c="#2A2A2A",
         expr="happy", tag="JANA", pose={"r": "wave"}),
    dict(id="gerda", name="Oma Gerda", role="trainiert seit der D-Mark", skin="#F2C7A8", hair="bun",
         hair_c="#D2D2DA", glasses=True, iris="#6A8FA8", top="cardigan", top_c="#7C9A6A", top2="#F1E6CF",
         pants_c="#7A5A48", shoe_c="#5A3A2A", expr="smug", skirt=True, old=True, pose={"r": "flex"}),
]


# ------------------------------------------------------------------ Figur
def anime_head(cx, cy, rx, ry) -> skia.Path:
    p = skia.Path()
    p.moveTo(cx - rx, cy)
    p.cubicTo(cx - rx, cy - ry * 1.36, cx + rx, cy - ry * 1.36, cx + rx, cy)
    p.cubicTo(cx + rx, cy + ry * 0.55, cx + rx * 0.45, cy + ry * 1.0, cx, cy + ry * 1.12)
    p.cubicTo(cx - rx * 0.45, cy + ry * 1.0, cx - rx, cy + ry * 0.55, cx - rx, cy)
    p.close()
    return p


def torso_path(cx, t, b, wt, wb, r) -> skia.Path:
    p = skia.Path()
    p.moveTo(cx - wt / 2 + r, t)
    p.lineTo(cx + wt / 2 - r, t)
    p.quadTo(cx + wt / 2 + 4, t, cx + wt / 2 + 2, t + r)
    p.lineTo(cx + wb / 2, b - r * 0.5)
    p.quadTo(cx + wb / 2, b, cx + wb / 2 - r * 0.5, b)
    p.lineTo(cx - wb / 2 + r * 0.5, b)
    p.quadTo(cx - wb / 2, b, cx - wb / 2, b - r * 0.5)
    p.lineTo(cx - wt / 2 - 2, t + r)
    p.quadTo(cx - wt / 2 - 4, t, cx - wt / 2 + r, t)
    p.close()
    return p


def figure(pt: Painter, c: dict, st: dict, cx: float = CW / 2):
    hy, rx, ry = st["head"]
    t, b, wt, wb = st["torso"]
    aw, hr = st["arm"]
    lw_, foot = st["leg"]
    sw, sh = st["shoe"]
    anime = st["eye"] == "anime"
    skin = c["skin"]

    # Bodenschatten
    if not isinstance(pt, Collector):
        pt.fill(oval(cx, foot + sh * 0.55, wb * 0.75, 26), "#1E1426", 70 if st["mode"] != "flat" else 0, blur(14))

    # Beine + Schuhe
    legx = wb * 0.24
    leg_top = b - 30
    legc = skin if c.get("skirt") else c["pants_c"]
    for s in (-1, 1):
        pt.part(capsule(cx + s * legx, leg_top, cx + s * legx * 1.04, foot - sh * 0.3, lw_), dark(legc, 0.92) if c.get("skirt") else legc)
    for s in (-1, 1):
        x = cx + s * legx * 1.05
        pt.part(rrect(x - sw / 2 + s * 10, foot - sh * 0.75, x + sw / 2 + s * 10, foot + sh * 0.25, sh * 0.48), c["shoe_c"])

    # Kapuze (hinter dem Kopf)
    if c["top"] == "hoodie":
        pt.part(oval(cx, t + 10, wt * 0.46, 70), dark(c["top_c"], 0.86))

    # Arme: Pose je Figur; hängende Arme hinter dem Rumpf, erhobene vor dem Kopf
    sx = wt / 2 - aw * 0.42
    arm_end = t + (b - t) * 0.82
    H = b - t
    POSES = {
        "down": lambda s: ((cx + s * (sx + aw * 0.4), t + H * 0.42), (cx + s * (sx + aw * 0.75), arm_end)),
        "cheek": lambda s: ((cx + s * wt * 0.66, t + H * 0.32), (cx + s * rx * 1.0, hy + ry * 0.5)),
        "wave": lambda s: ((cx + s * wt * 0.8, t + H * 0.1), (cx + s * (wt * 0.74 + 12), hy - ry * 0.28)),
        "hold": lambda s: ((cx + s * wt * 0.58, t + H * 0.66), (cx + s * wt * 0.16, t + H * 0.5)),
        "flex": lambda s: ((cx + s * wt * 0.9, t + H * 0.16), (cx + s * wt * 0.74, hy + ry * 0.28)),
    }
    hands, front = [], []
    for s in (-1, 1):
        name = c.get("pose", {}).get("r" if s > 0 else "l", "down")
        (exx, eyy), (hx, hy_) = POSES[name](s)
        sh0 = (cx + s * sx, t + aw * 0.45)
        arm = op(capsule(sh0[0], sh0[1], exx, eyy, aw), capsule(exx, eyy, hx, hy_, aw * 0.92), UNION)
        item = (arm, (hx, hy_ + (hr * 0.55 if name == "down" else 0)), name, s)
        if name == "down":
            pt.part(arm, dark(c["top_c"], 0.93))
            hands.append(item)
        else:
            front.append(item)

    # Rumpf
    tb = b + (130 if c["top"] == "coat" else 0)
    body = torso_path(cx, t, tb if c["top"] == "coat" else b, wt, wb + (40 if c["top"] == "coat" else 0), aw * 0.9)
    if c.get("skirt"):
        pt.part(torso_path(cx, b - 60, b + 120, wb * 0.92, wb * 1.18, 30), c["pants_c"])
    pt.part(body, c["top_c"])
    top2 = c.get("top2")
    if c["top"] == "coat":
        for s in (-1, 1):
            pt.part(poly([(cx + s * 18, t + 4), (cx + s * wt * 0.33, t + 4), (cx + s * 30, t + (b - t) * 0.62)]), top2)
        pt.line(smooth([(cx, t + (b - t) * 0.55), (cx + 4, tb - 20)], closed=False), st["line"] if st["lw"] else dark(c["top_c"], 0.5), max(3, st["lw"] * 0.6))
        patch = rrect(cx - wb * 0.36, b - 10, cx - wb * 0.16, b + 60, 6)
        m = skia.Matrix()
        m.setRotate(-8, cx - wb * 0.26, b + 25)
        patch.transform(m)
        pt.part(patch, "#5E7FA0")
        pt.line(patch, "#F2E7D0", 2.5, 200)
    elif c["top"] == "hoodie":
        pt.part(rrect(cx - wt * 0.3, b - (b - t) * 0.42, cx + wt * 0.3, b - (b - t) * 0.12, 26), dark(c["top_c"], 0.88))
        for s in (-1, 1):
            pt.line(smooth([(cx + s * 22, t + 30), (cx + s * 26, t + 110)], closed=False), "#EDEDED", 5)
            pt.fill(oval(cx + s * 26, t + 114, 7, 9), "#EDEDED")
    elif c["top"] == "uniform":
        pt.part(rrect(cx - wt * 0.5 + 4, b - (b - t) * 0.26, cx + wt * 0.5 - 4, b - (b - t) * 0.17, 6), top2, shade=False)
        tag = rrect(cx + wt * 0.08, t + (b - t) * 0.22, cx + wt * 0.36, t + (b - t) * 0.36, 8)
        pt.part(tag, "#FFFFFF", shade=False)
        if not isinstance(pt, Collector):
            f = skia.Font(skia.Typeface(FONT, skia.FontStyle.Bold()), min((b - t) * 0.075, wt * 0.28 * 0.27))
            w = f.measureText(c.get("tag", ""))
            tb_ = tag.getBounds()
            pt.cv.drawString(c.get("tag", ""), tb_.centerX() - w / 2, tb_.centerY() + f.getSize() * 0.36, f,
                             skia.Paint(AntiAlias=True, Color=col("#2B2B33")))
        pt.line(smooth([(cx, t + 20), (cx, t + (b - t) * 0.35)], closed=False), dark(c["top_c"], 0.55), 3)
    elif c["top"] == "cardigan":
        pt.part(poly([(cx - wt * 0.17, t + 2), (cx + wt * 0.17, t + 2), (cx, t + (b - t) * 0.6)]), top2)
        for k in range(4):
            y = t + (b - t) * (0.62 + k * 0.1)
            pt.part(oval(cx + 6, y, 8, 8), "#E9DCC4", shade=False)
        for k in range(9):                                  # Perlenkette
            a = math.pi * (0.15 + 0.7 * k / 8)
            pt.part(oval(cx - math.cos(a) * wt * 0.16, t + 10 + math.sin(a) * 48, 6.5, 6.5), "#FBF7EE", outline=False)

    # Hände der hängenden Arme
    for _, (hx, hy_), _, _ in hands:
        pt.part(oval(hx, hy_, hr, hr * 0.95), skin)

    # Schal (Benni)
    if c.get("scarf"):
        pt.part(rrect(cx - wt * 0.33, t - 30, cx + wt * 0.33, t + 34, 30), c["scarf"])
        sc = rrect(cx + wt * 0.08, t + 10, cx + wt * 0.24, t + (b - t) * 0.5, 14)
        m = skia.Matrix()
        m.setRotate(-6, cx + wt * 0.16, t + 10)
        sc.transform(m)
        pt.part(sc, dark(c["scarf"], 0.92))

    # Hals + Kontaktschatten
    pt.part(rrect(cx - rx * 0.22, hy + ry * 0.6, cx + rx * 0.22, t + 16, 14), dark(skin, 0.9), outline=bool(st["lw"]))

    # Haare hinten
    back_hair(pt, c, st, cx, hy, rx, ry)

    # Ohren
    for s in (-1, 1):
        pt.part(oval(cx + s * rx * 0.97, hy + ry * 0.14, rx * 0.15, ry * 0.19), skin)

    # Kopf
    head = anime_head(cx, hy, rx, ry) if anime else oval(cx, hy, rx, ry)
    pt.ao(moved(head, 0, 14), 60, 12)
    pt.part(head, skin)
    if not isinstance(pt, Collector):
        face(pt, c, st, cx, hy, rx, ry)
    front_hair(pt, c, st, cx, hy, rx, ry)
    if c.get("glasses") and not isinstance(pt, Collector):
        glasses(pt, c, st, cx, hy, rx, ry)

    # Erhobene Arme + Hände (+ Requisite) zuletzt, damit sie vorne liegen
    for arm, (hx, hy_), name, s in front:
        pt.part(arm, dark(c["top_c"], 0.93))
        if c.get("prop") == "flask" and name == "hold":
            pt.part(rrect(hx - hr * 0.85, hy_ - hr * 2.3, hx + hr * 0.85, hy_ + hr * 0.5, hr * 0.38), "#7B4FD0")
            pt.part(rrect(hx - hr * 0.34, hy_ - hr * 2.8, hx + hr * 0.34, hy_ - hr * 2.2, 4), "#C9C9D4")
        if name == "wave":
            pt.part(oval(hx, hy_, hr * 1.05, hr * 1.15), skin)
            for k in (-1, 0, 1):                       # Finger angedeutet
                pt.part(oval(hx + k * hr * 0.5, hy_ - hr * 0.95, hr * 0.26, hr * 0.42), skin)
        else:
            pt.part(oval(hx, hy_, hr, hr * 0.95), skin)


def leaf(bx, by, tx, ty, w, bend=0.0) -> skia.Path:
    """Haarsträhne: breit an der Basis, spitz zulaufend, leicht gebogen."""
    dx, dy = tx - bx, ty - by
    L = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / L, dx / L
    mx, my = bx + dx * 0.5 + nx * bend * L * 0.25, by + dy * 0.5 + ny * bend * L * 0.25
    return smooth([(bx - nx * w, by - ny * w), (mx - nx * w * 0.6, my - ny * w * 0.6), (tx, ty),
                   (mx + nx * w * 0.6, my + ny * w * 0.6), (bx + nx * w, by + ny * w)])


def back_hair(pt, c, st, cx, hy, rx, ry):
    h = c["hair_c"]
    if c["hair"] == "wild":
        pts = []
        n = 25
        jit = [1.0, 0.94, 1.06, 0.97, 1.09, 0.93, 1.03, 0.99, 1.07]
        for i in range(n + 1):
            a = math.radians(150 + 240 * i / n)
            r = (1.2 * jit[i % len(jit)] if i % 2 == 0 else 1.02) * rx
            pts.append((cx + math.cos(a) * r, hy - ry * 0.22 + math.sin(a) * r * 0.98))
        pts.append((cx + rx * 0.9, hy + ry * 0.35))
        pts.append((cx - rx * 0.9, hy + ry * 0.35))
        pt.part(smooth(pts), h)
    elif c["hair"] == "ponytail":
        p = smooth([(cx + rx * 0.55, hy - ry * 0.75), (cx + rx * 1.25, hy - ry * 0.55), (cx + rx * 1.42, hy + ry * 0.2),
                    (cx + rx * 1.28, hy + ry * 1.05), (cx + rx * 1.02, hy + ry * 1.25), (cx + rx * 1.06, hy + ry * 0.5),
                    (cx + rx * 0.7, hy - ry * 0.2)])
        pt.part(p, h)
    elif c["hair"] == "bun":
        pt.part(oval(cx, hy - ry * 1.02, rx * 0.4, ry * 0.32), h)
    elif c["hair"] == "beanie":
        for s in (-1, 1):
            tuft = smooth([(cx + s * rx * 0.82, hy - ry * 0.25), (cx + s * rx * 1.12, hy + ry * 0.05),
                           (cx + s * rx * 0.98, hy + ry * 0.32), (cx + s * rx * 0.8, hy + ry * 0.12)])
            pt.part(tuft, h)


def front_hair(pt, c, st, cx, hy, rx, ry):
    h = c["hair_c"]
    if c["hair"] == "wild":
        # Halbglatze: nur ein paar wilde Strähnen oben + Locken an den Schläfen
        # eine geschwungene Locke oben (wie verwirrter Professor) + flauschige Wolken an den Schläfen
        wisps = [leaf(cx - rx * 0.05, hy - ry * 0.9, cx + rx * 0.3, hy - ry * 1.34, rx * 0.15, 1.3),
                 leaf(cx - rx * 0.28, hy - ry * 0.84, cx - rx * 0.5, hy - ry * 1.18, rx * 0.1, -1.1)]
        for s in (-1, 1):
            for (ox, oy, rr) in ((0.86, -0.5, 0.2), (1.0, -0.28, 0.19), (0.98, -0.05, 0.15), (0.72, -0.66, 0.15)):
                wisps.append(oval(cx + s * rx * ox, hy + ry * oy, rx * rr, rx * rr))
        u = wisps[0]
        for q in wisps[1:]:
            u = op(u, q, UNION)
        pt.part(u, h)
        if c.get("beard") and not isinstance(pt, Collector):
            beard(pt, c, st, cx, hy, rx, ry)
    elif c["hair"] == "beanie":
        hat = op(oval(cx, hy - ry * 0.2, rx * 1.06, ry * 0.92), rrect(cx - rx * 2, hy - ry * 2, cx + rx * 2, hy - ry * 0.24, 0), INTER)
        pt.part(oval(cx, hy - ry * 1.08, rx * 0.22, rx * 0.22), lift(c["hat_c"], 0.15))
        pt.part(hat, c["hat_c"])
        brim = rrect(cx - rx * 1.09, hy - ry * 0.46, cx + rx * 1.09, hy - ry * 0.12, ry * 0.15)
        pt.part(brim, dark(c["hat_c"], 0.9))
        if not isinstance(pt, Collector):
            for k in range(-7, 8):
                x = cx + k * rx * 0.135
                pt.line(smooth([(x, hy - ry * 0.42), (x, hy - ry * 0.16)], closed=False), dark(c["hat_c"], 0.72), 3, 180)
    elif c["hair"] in ("ponytail", "bun"):
        cap = oval(cx, hy - ry * 0.06, rx * 1.07, ry * 1.04)
        P = skia.Path()
        if c["hair"] == "ponytail":
            P.moveTo(cx - rx * 1.4, hy - ry * 1.6)
            P.lineTo(cx + rx * 1.4, hy - ry * 1.6)
            P.lineTo(cx + rx * 1.4, hy + ry * 0.35)
            P.lineTo(cx + rx * 0.86, hy + ry * 0.35)
            P.quadTo(cx + rx * 0.8, hy - ry * 0.25, cx + rx * 0.38, hy - ry * 0.36)
            P.quadTo(cx + rx * 0.02, hy - ry * 0.08, cx - rx * 0.36, hy - ry * 0.2)
            P.quadTo(cx - rx * 0.78, hy - ry * 0.32, cx - rx * 0.86, hy + ry * 0.35)
            P.lineTo(cx - rx * 1.4, hy + ry * 0.35)
        else:
            N = 9
            curve = []
            for k in range(N + 1):
                u = k / N
                curve.append((cx - rx * 0.96 + u * 1.92 * rx, hy - ry * 0.62 + ((abs(u - 0.5) * 2) ** 2) * ry * 0.7))
            P.moveTo(cx - rx * 1.4, hy - ry * 1.6)
            P.lineTo(cx + rx * 1.4, hy - ry * 1.6)
            P.lineTo(cx + rx * 1.4, curve[-1][1])
            P.lineTo(*curve[-1])
            for k in range(N, 0, -1):                     # Löckchen: Bögen nach unten
                (x1, y1), (x0, y0) = curve[k], curve[k - 1]
                P.quadTo((x0 + x1) / 2, (y0 + y1) / 2 + ry * 0.13, x0, y0)
            P.lineTo(cx - rx * 1.4, curve[0][1])
        P.close()
        hair = op(cap, P, INTER)
        pt.part(hair, h)
        if c["hair"] == "ponytail":
            pt.part(oval(cx + rx * 0.86, hy - ry * 0.56, rx * 0.11, rx * 0.11), "#F6C440")
        if not isinstance(pt, Collector):
            for k in range(3):                      # Strähnen
                y0 = hy - ry * (0.95 - k * 0.12)
                pt.line(smooth([(cx - rx * (0.5 - k * 0.05), y0), (cx - rx * 0.1, y0 - ry * 0.1), (cx + rx * 0.35, y0 + ry * 0.02)], closed=False),
                        lift(h, 0.3) if st["mode"] != "flat" else dark(h, 0.6), 3, 150)


def beard(pt, c, st, cx, hy, rx, ry):
    h = c["hair_c"]
    pts = [(cx - rx * 0.86, hy + ry * 0.12), (cx - rx * 0.9, hy + ry * 0.62), (cx - rx * 0.55, hy + ry * 1.12),
           (cx - rx * 0.2, hy + ry * 1.34), (cx + rx * 0.2, hy + ry * 1.34), (cx + rx * 0.55, hy + ry * 1.12),
           (cx + rx * 0.9, hy + ry * 0.62), (cx + rx * 0.86, hy + ry * 0.12), (cx + rx * 0.5, hy + ry * 0.48),
           (cx, hy + ry * 0.58), (cx - rx * 0.5, hy + ry * 0.48)]
    pt.part(smooth(pts), h)
    # Mund im Bart, Schnurrbart darüber
    mouth(pt, "smirk", cx, hy + ry * 0.68, rx * 0.42, st, c)
    must = smooth([(cx - rx * 0.5, hy + ry * 0.62), (cx - rx * 0.22, hy + ry * 0.42), (cx, hy + ry * 0.5),
                   (cx + rx * 0.22, hy + ry * 0.42), (cx + rx * 0.5, hy + ry * 0.62), (cx + rx * 0.2, hy + ry * 0.6),
                   (cx, hy + ry * 0.62), (cx - rx * 0.2, hy + ry * 0.6)])
    pt.part(must, dark(h, 0.95))


def glasses(pt, c, st, cx, hy, rx, ry):
    ex, ey, er = rx * 0.38, hy + ry * 0.06, rx * 0.25
    fc = "#8A5A2A"
    for s in (-1, 1):
        pt.fill(oval(cx + s * ex, ey, er, er * 0.92), "#FFFFFF", 45)
        pt.line(oval(cx + s * ex, ey, er, er * 0.92), fc, max(5, rx * 0.04))
    pt.line(smooth([(cx - ex + er, ey - 4), (cx, ey - 12), (cx + ex - er, ey - 4)], closed=False), fc, max(4, rx * 0.035))


# ------------------------------------------------------------------ Gesicht
def face(pt, c, st, cx, hy, rx, ry):
    kind = st["eye"]
    expr = c["expr"]
    ex = rx * (0.36 if kind != "anime" else 0.4)
    ey = hy + ry * (0.04 if kind != "anime" else 0.2)
    if kind == "sticker":
        ex = rx * 0.37
    for s in (-1, 1):
        eye(pt, kind, expr, cx + s * ex, ey, rx, s, c, st)
    brows(pt, kind, expr, cx, ey, ex, rx, ry, c, st)
    # Nase
    if kind == "cartoon":
        pt.part(oval(cx + 4, hy + ry * 0.33, rx * (0.13 if c.get("old") else 0.1), ry * 0.09), dark(c["skin"], 0.88), outline=False)
    elif kind == "clay":
        pt.part(oval(cx, hy + ry * 0.3, rx * 0.11, ry * 0.085), lift(c["skin"], 0.05))
    elif kind == "anime":
        pt.line(smooth([(cx + 3, hy + ry * 0.42), (cx + 7, hy + ry * 0.52), (cx, hy + ry * 0.54)], closed=False), dark(c["skin"], 0.7), 2.5)
    elif kind == "sticker":
        pt.line(smooth([(cx - 8, hy + ry * 0.34), (cx + 6, hy + ry * 0.38), (cx - 4, hy + ry * 0.42)], closed=False), st["line"], 5)
    elif kind == "story":
        pt.line(smooth([(cx + rx * 0.02, ey + ry * 0.06), (cx + rx * 0.12, hy + ry * 0.34), (cx + rx * 0.06, hy + ry * 0.4),
                        (cx - rx * 0.06, hy + ry * 0.39)], closed=False), dark(c["skin"], 0.55), 3.2)
    # Wangen
    if (kind != "sticker" or expr == "happy") and kind != "story":
        for s in (-1, 1):
            pt.fill(oval(cx + s * rx * 0.58, hy + ry * (0.36 if kind != "anime" else 0.5), rx * 0.17, ry * 0.08), "#FF6F8A", 70, blur(8))
    if c.get("old") and kind != "sticker":
        for s in (-1, 1):
            for k in range(2):
                pt.line(smooth([(cx + s * (ex + rx * 0.26), ey + k * 10 - 4), (cx + s * (ex + rx * 0.34), ey + k * 14 - 6)], closed=False),
                        dark(c["skin"], 0.7), 2.5, 160)
    # Mund
    if not c.get("beard"):
        kinds = {"shocked": "o", "happy": "smile", "smug": "smug", "sly": "smirk"}
        my = hy + ry * (0.58 if kind != "anime" else 0.74)
        mouth(pt, kinds[expr], cx, my, rx * {"sticker": 0.42, "anime": 0.26, "story": 0.36}.get(kind, 0.34), st, c)


def eye(pt, kind, expr, x, y, rx, s, c, st):
    line = st["line"] if st["lw"] else "#2A1E24"
    iris = c["iris"]
    if kind == "clay":
        w, h = rx * 0.11, rx * 0.15
        if expr == "happy":
            pt.line(smooth([(x - w, y + 4), (x, y - h * 0.8), (x + w, y + 4)], closed=False), "#1C1418", rx * 0.05)
            return
        if expr == "shocked":
            w, h = w * 1.25, h * 1.25
        pt.part(oval(x, y, w, h), "#17121A")
        pt.fill(oval(x - w * 0.3, y - h * 0.38, w * 0.32, h * 0.22), "#FFFFFF", 230)
        if expr in ("sly", "smug"):
            lid = rrect(x - w * 1.6, y - h * 1.8, x + w * 1.6, y - h * 0.05, 4)
            pt.part(op(lid, oval(x, y, w * 1.25, h * 1.2), INTER), c["skin"])
        return
    if kind == "sticker":
        r = rx * 0.25
        if expr == "happy":
            pt.line(smooth([(x - r, y + r * 0.3), (x, y - r * 0.6), (x + r, y + r * 0.3)], closed=False), st["line"], 10)
            return
        sc = 1.15 if expr == "shocked" else 1.0
        pt.part(oval(x, y, r * sc, r * sc * 1.08), "#FFFFFF")
        pr = r * (0.28 if expr == "shocked" else 0.5)
        pt.fill(oval(x + s * -r * 0.08, y + r * 0.08, pr, pr), "#141018")
        pt.fill(oval(x - pr * 0.35, y - pr * 0.2, pr * 0.3, pr * 0.3), "#FFFFFF")
        if expr in ("sly", "smug"):
            lid = op(oval(x, y, r * 1.02, r * 1.1), rrect(x - r * 2, y - r * 2, x + r * 2, y - r * 0.1, 0), INTER)
            pt.part(lid, c["skin"])
        return
    if kind == "story":
        w, h = rx * 0.17, rx * 0.11
        if expr == "happy":
            pt.line(smooth([(x - w, y + h * 0.4), (x, y - h * 0.7), (x + w, y + h * 0.4)], closed=False), line, 4)
            return
        if expr == "shocked":
            w, h = w * 1.05, h * 1.6
        white = smooth([(x - w, y + h * 0.1), (x - w * 0.45, y - h * 0.95), (x + w * 0.5, y - h), (x + w, y - h * 0.05),
                        (x + w * 0.45, y + h * 0.85), (x - w * 0.5, y + h * 0.8)])
        pt.fill(white, "#FFFFFF")
        pt.cv.save()
        pt.cv.clipPath(white, doAntiAlias=True)
        ir = h * (0.62 if expr == "shocked" else 0.95)
        lx = x + s * -w * 0.12
        pt.fill(oval(lx, y + h * 0.05, ir, ir), dark(iris, 0.55))
        pt.fill(oval(lx, y + h * 0.05, ir * 0.55, ir * 0.55), "#0E0A0C")
        pt.fill(oval(lx - ir * 0.35, y - ir * 0.35, ir * 0.28, ir * 0.28), "#FFFFFF")
        if expr in ("sly", "smug"):
            pt.fill(rrect(x - w * 2, y - h * 2, x + w * 2, y - h * 0.1, 0), c["skin"])
        pt.cv.restore()
        lid_y = y - h * (0.1 if expr in ("sly", "smug") else 0.95)
        pt.line(smooth([(x - w * 1.15, y + h * 0.15), (x - w * 0.3, lid_y), (x + w * 0.6, lid_y), (x + w * 1.1, y - h * 0.1)], closed=False), line, 4)
        return
    if kind == "anime":
        w, h = rx * 0.2, rx * 0.26
        if expr == "happy":
            pt.line(smooth([(x - w, y + 2), (x, y - h * 0.7), (x + w, y + 2)], closed=False), line, 6)
            return
        if expr == "shocked":
            h *= 1.1
        white = smooth([(x - w * 1.1, y - h * 0.05), (x - w * 0.6, y - h * 0.85), (x + w * 0.5, y - h * 0.95),
                        (x + w * 1.15, y - h * 0.3), (x + w * 0.8, y + h * 0.75), (x - w * 0.6, y + h * 0.85)])
        pt.fill(white, "#FFFFFF")
        ir = w * (0.55 if expr == "shocked" else 0.72)
        sh = skia.GradientShader.MakeLinear([skia.Point(x, y - h), skia.Point(x, y + h)], [col(dark(iris, 0.45)), col(lift(iris, 0.35))])
        pt.cv.save()
        pt.cv.clipPath(white, doAntiAlias=True)
        pt.cv.drawOval(skia.Rect.MakeLTRB(x - ir, y - h * 0.8, x + ir, y + h * 0.82), skia.Paint(AntiAlias=True, Shader=sh))
        pt.fill(oval(x, y + h * 0.05, ir * 0.42, h * 0.38), "#140E18")
        pt.fill(oval(x - ir * 0.35, y - h * 0.32, ir * 0.3, h * 0.22), "#FFFFFF")
        pt.fill(oval(x + ir * 0.3, y + h * 0.4, ir * 0.15, h * 0.1), "#FFFFFF", 220)
        if expr in ("sly", "smug"):
            pt.fill(rrect(x - w * 2, y - h * 2, x + w * 2, y - h * 0.15, 0), c["skin"])
        pt.cv.restore()
        top_y = y - h * (0.15 if expr in ("sly", "smug") else 0.9)
        pt.line(smooth([(x - w * 1.25, y + h * 0.05), (x - w * 0.4, top_y), (x + w * 0.7, top_y - 2), (x + w * 1.3, y - h * 0.2)], closed=False), line, 6.5)
        pt.line(smooth([(x - w * 0.5, y + h * 0.86), (x + w * 0.7, y + h * 0.78)], closed=False), line, 2.2)
        return
    # cartoon
    w, h = rx * 0.17, rx * 0.21
    if expr == "shocked":
        w, h = w * 1.12, h * 1.15
    pt.part(oval(x, y, w, h), "#FFFFFF", shade=False)
    if expr == "happy":
        pass
    ir = w * (0.52 if expr == "shocked" else 0.68)
    lx = x + s * -w * 0.06
    pt.cv.save()
    pt.cv.clipPath(oval(x, y, w, h), doAntiAlias=True)
    sh = skia.GradientShader.MakeRadial(skia.Point(lx, y + ir * 0.3), ir * 1.2, [col(lift(iris, 0.3)), col(iris), col(dark(iris, 0.5))], [0, 0.6, 1])
    pt.cv.drawCircle(lx, y + h * 0.12, ir, skia.Paint(AntiAlias=True, Shader=sh))
    pt.fill(oval(lx, y + h * 0.12, ir * 0.52, ir * 0.52), "#130E14")
    pt.fill(oval(lx - ir * 0.38, y - ir * 0.22, ir * 0.3, ir * 0.3), "#FFFFFF")
    pt.fill(oval(lx + ir * 0.3, y + ir * 0.48, ir * 0.13, ir * 0.13), "#FFFFFF", 220)
    if expr in ("sly", "smug"):
        pt.fill(rrect(x - w * 2, y - h * 2, x + w * 2, y - h * 0.12, 0), c["skin"])
        pt.fill(rrect(x - w * 2, y - h * 0.3, x + w * 2, y - h * 0.12, 0), dark(c["skin"], 0.8))
    if expr == "happy":
        pt.fill(oval(x, y + h * 1.25, w * 1.4, h * 0.75), c["skin"])
    pt.cv.restore()
    pt.line(oval(x, y, w, h) if expr not in ("sly", "smug") else smooth([(x - w, y - h * 0.12), (x + w, y - h * 0.12)], closed=False), line, st["lw"] * 0.8)


def brows(pt, kind, expr, cx, ey, ex, rx, ry, c, st):
    bc = dark(c["hair_c"], 0.55) if c["hair_c"] not in ("#F1F0EA", "#D2D2DA") else "#9A9AA6"
    if c["id"] == "kalle":
        bc = "#E4E4E0" if st["mode"] != "flat" else "#FFFFFF"
    w = {"cartoon": 9, "clay": 9, "anime": 5, "sticker": 12, "story": 6.5}[kind] * (1.6 if c["id"] == "kalle" else 1)
    bw = rx * 0.2
    top = ey - rx * {"anime": 0.36, "story": 0.26}.get(kind, 0.3)
    if kind == "story":
        bc = dark(bc, 0.8) if c["id"] != "kalle" else bc
    k = 0.5 if kind == "story" else 1.0          # Versatz in px an kleinere Köpfe anpassen
    for s in (-1, 1):
        x = cx + s * ex
        if expr == "shocked":
            p = [(x - bw, top - 6 * k), (x, top - 26 * k), (x + bw, top - 6 * k)]
        elif expr == "happy":
            p = [(x - bw, top - 2 * k), (x, top - 14 * k), (x + bw, top - 4 * k)]
        elif expr == "sly":
            p = [(x - bw, top + (14 if s < 0 else -16) * k), (x, top - (2 if s < 0 else 22) * k), (x + bw, top + (0 if s < 0 else -6) * k)]
        else:  # smug
            p = [(x - bw, top + (8 if s > 0 else -2) * k), (x, top - 4 * k), (x + bw, top + (8 if s < 0 else -2) * k)]
        pt.line(smooth(p, closed=False), bc if kind != "sticker" else st["line"], w)
        if st["lw"] and kind in ("cartoon",) and c["id"] == "kalle":
            pt.line(smooth(p, closed=False), st["line"], 2.5, 120)


def mouth(pt, kind, cx, my, w, st, c):
    line = st["line"] if st["lw"] else "#3A1E22"
    inside, tongue = "#5A1E2A", "#E8707A"
    if kind == "o":
        o = oval(cx, my + w * 0.18, w * 0.34, w * 0.44)
        pt.fill(o, inside)
        pt.cv.save()
        pt.cv.clipPath(o, doAntiAlias=True)
        pt.fill(oval(cx, my + w * 0.6, w * 0.3, w * 0.22), tongue)
        pt.cv.restore()
        if st["lw"]:
            pt.line(o, line, st["lw"] * 0.8)
    elif kind == "smile":
        p = skia.Path()
        p.moveTo(cx - w * 0.6, my - w * 0.05)
        p.quadTo(cx, my + w * 0.06, cx + w * 0.6, my - w * 0.05)
        p.quadTo(cx + w * 0.5, my + w * 0.72, cx, my + w * 0.74)
        p.quadTo(cx - w * 0.5, my + w * 0.72, cx - w * 0.6, my - w * 0.05)
        p.close()
        pt.fill(p, inside)
        pt.cv.save()
        pt.cv.clipPath(p, doAntiAlias=True)
        pt.fill(rrect(cx - w * 0.6, my - w * 0.2, cx + w * 0.6, my + w * 0.16, 6), "#FFFFFF")
        pt.fill(oval(cx, my + w * 0.78, w * 0.38, w * 0.3), tongue)
        pt.cv.restore()
        if st["lw"]:
            pt.line(p, line, st["lw"] * 0.8)
    elif kind == "smirk":
        p = skia.Path()
        p.moveTo(cx - w * 0.5, my + w * 0.08)
        p.quadTo(cx + w * 0.05, my + w * 0.32, cx + w * 0.58, my - w * 0.22)
        p.quadTo(cx + w * 0.2, my + w * 0.52, cx - w * 0.5, my + w * 0.08)
        p.close()
        pt.fill(p, inside)
        pt.cv.save()
        pt.cv.clipPath(p, doAntiAlias=True)
        pt.fill(rrect(cx - w * 0.6, my - w * 0.4, cx + w * 0.7, my + w * 0.16, 4), "#FFFFFF")
        pt.cv.restore()
        pt.line(p, line, max(3, st["lw"] * 0.7))
    else:  # smug: geschlossen, ein Mundwinkel hoch
        pt.line(smooth([(cx - w * 0.45, my + w * 0.1), (cx + w * 0.1, my + w * 0.2), (cx + w * 0.48, my - w * 0.08)], closed=False),
                line, max(4, st["lw"] * 0.8 if st["lw"] else 6))


# ------------------------------------------------------------------ Sheets
def background(cv, st, W, H):
    a, b = st["bg"]
    sh = skia.GradientShader.MakeLinear([skia.Point(0, 0), skia.Point(0, H)], [col(a), col(b)])
    cv.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Shader=sh))
    d = st["deco"]
    if d == "dots":
        for y in range(0, H, 34):
            for x in range((y // 34) % 2 * 17, W, 34):
                cv.drawCircle(x, y, 3.2, skia.Paint(AntiAlias=True, Color=skia.Color(255, 255, 255, 60)))
    elif d == "studio":
        cv.drawOval(skia.Rect.MakeLTRB(-200, H * 0.72, W + 200, H * 1.3), skia.Paint(AntiAlias=True, Color=skia.Color(255, 255, 255, 90), MaskFilter=blur(40)))
    elif d == "speed":
        for k in range(-20, 60):
            x = k * 70
            cv.drawLine(x, 0, x + 500, H, skia.Paint(AntiAlias=True, Color=skia.Color(255, 255, 255, 45), StrokeWidth=6))
    elif d == "street":
        street(cv, W, H, 170 + 905, 1.0)
    elif d == "burst":
        cx, cy = W / 2, H * 0.55
        for k in range(36):
            a1 = 2 * math.pi * k / 36
            a2 = a1 + math.pi / 36
            p = poly([(cx, cy), (cx + math.cos(a1) * 3000, cy + math.sin(a1) * 3000), (cx + math.cos(a2) * 3000, cy + math.sin(a2) * 3000)])
            if k % 2 == 0:
                cv.drawPath(p, skia.Paint(AntiAlias=True, Color=skia.Color(255, 255, 255, 70)))


def _ln(cv, path, w=3.0, h="#1E1A1C"):
    cv.drawPath(path, skia.Paint(AntiAlias=True, Color=col(h), Style=skia.Paint.kStroke_Style, StrokeWidth=w,
                                 StrokeJoin=skia.Paint.kRound_Join, StrokeCap=skia.Paint.kRound_Cap))


def _part(cv, path, h, w=3.0, shade=0.88):
    """Kulissen-Teil: Fläche + leichte Schattenkante unten rechts + Outline."""
    cv.drawPath(path, skia.Paint(AntiAlias=True, Color=col(h)))
    sh = op(path, moved(path, -7, -9), DIFF)
    cv.drawPath(sh, skia.Paint(AntiAlias=True, Color=col(dark(h, shade))))
    _ln(cv, path, w)


def _crown(cx, cy, r):
    u = oval(cx, cy, r, r * 0.92)
    for dx, dy, f in ((-0.7, 0.25, 0.62), (0.72, 0.2, 0.6), (-0.35, -0.55, 0.6), (0.4, -0.5, 0.58), (0.0, 0.45, 0.62)):
        u = op(u, oval(cx + dx * r, cy + dy * r, r * f, r * f), UNION)
    return u


def street(cv, W, H, floor, scale=1.0, seed=0):
    """Deutsche Wohnstraße am Tag: Himmel, Wolken, Reihenhäuser, Bäume, Hecke, Gehweg, Rasen."""
    k = scale
    sh = skia.GradientShader.MakeLinear([skia.Point(0, 0), skia.Point(0, floor)], [col("#3E9BEA"), col("#BFE3FF")])
    cv.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Shader=sh))
    for (x, y, r) in (((0.06, 0.2, 60), (0.95, 0.24, 75)) if seed == 0 else ((0.72, 0.1, 80), (0.98, 0.2, 60))):
        cl = _crown(W * x, H * y, r * k)
        cv.drawPath(cl, skia.Paint(AntiAlias=True, Color=col("#FFFFFF", 240)))
    base = floor - 120 * k                                      # Grundlinie Häuser
    houses = [("#F3E3C3", "#B4472F"), ("#CFE0EA", "#5A5F6E"), ("#F6D3B5", "#8A3B2A"), ("#E7E9D6", "#B4472F"), ("#DCCDEB", "#5A5F6E")]
    hw = 330 * k
    x = -60 * k + (seed * 97) % 120
    i = seed
    while x < W:
        wall, roof = houses[i % len(houses)]
        hh = (250 + (i * 37) % 70) * k
        body = rrect(x, base - hh, x + hw, base, 0)
        _part(cv, body, wall)
        rf = poly([(x - 18 * k, base - hh + 4), (x + hw / 2, base - hh - 120 * k), (x + hw + 18 * k, base - hh + 4)])
        _part(cv, rf, roof)
        for wx in (0.18, 0.62):                                   # Fenster
            for wy in (0.18, 0.55):
                if wx == 0.62 and wy == 0.55:
                    continue
                win = rrect(x + hw * wx, base - hh + hh * wy, x + hw * wx + 70 * k, base - hh + hh * wy + 62 * k, 4)
                cv.drawPath(win, skia.Paint(AntiAlias=True, Color=col("#9ED2F2")))
                cv.drawPath(op(win, moved(win, 14 * k, 14 * k), DIFF), skia.Paint(AntiAlias=True, Color=col("#DFF2FF")))
                _ln(cv, win, 3)
        door = rrect(x + hw * 0.64, base - 118 * k, x + hw * 0.64 + 62 * k, base, 6)
        _part(cv, door, ["#C0392B", "#2E6DA4", "#3B7D4A"][i % 3])
        x += hw + 26 * k
        i += 1
    for (tx, r, c_) in ((0.1, 120, "#6DBE45"), (0.86, 135, "#E2632B"), (0.52, 100, "#79C64F")):   # Bäume
        X = W * tx + ((seed * 53) % 60 - 30) * k
        trunk = rrect(X - 16 * k, base - 260 * k, X + 16 * k, base + 10 * k, 8)
        _part(cv, trunk, "#7A4B2C")
        _part(cv, _crown(X, base - 300 * k, r * k), c_, 3.5, 0.8)
    hedge = rrect(-20, base - 55 * k, W + 20, base + 20 * k, 30 * k)
    _part(cv, hedge, "#4E9A3A", 3.5, 0.78)
    _part(cv, rrect(-20, base + 10 * k, W + 20, floor - 40 * k, 0), "#7CC84A", 3, 0.9)      # Vorgarten
    walk = rrect(-20, floor - 40 * k, W + 20, floor + 95 * k, 0)                           # Gehweg
    _part(cv, walk, "#E4D7BE", 3, 0.92)
    for gx in range(-1, int(W / (190 * k)) + 2):
        X = gx * 190 * k + (seed * 41) % 90
        _ln(cv, smooth([(X, floor - 40 * k), (X - 60 * k, floor + 95 * k)], closed=False), 2.5, dark("#E4D7BE", 0.75))
    _part(cv, rrect(-20, floor + 95 * k, W + 20, floor + 118 * k, 0), "#B9B2A6", 3)        # Bordstein
    _part(cv, rrect(-20, floor + 118 * k, W + 20, H + 20, 0), "#6F6E73", 3, 0.95)        # Straße


def bon_tracker(cv, x, y, w, amount, items, clock):
    """Eigener Gebots-Tracker im Kassenbon-Look (Kaufhallen-Universum)."""
    lines = 3 + len(items)
    h = 150 + 46 * len(items) + 120
    p = skia.Path()
    p.moveTo(x, y)
    p.lineTo(x + w, y)
    p.lineTo(x + w, y + h)
    n = 14
    for k in range(n, 0, -1):                                   # Zackenrand unten
        p.lineTo(x + w * (k - 0.5) / n, y + h + 14)
        p.lineTo(x + w * (k - 1) / n, y + h)
    p.close()
    cv.drawPath(moved(p, 8, 10), skia.Paint(AntiAlias=True, Color=skia.Color(0, 0, 0, 70), MaskFilter=blur(8)))
    cv.drawPath(p, skia.Paint(AntiAlias=True, Color=col("#FBF8F0")))
    _ln(cv, p, 4)
    text(cv, "HÖCHSTGEBOT", x + w / 2, y + 44, 30, "#C62828", "black")
    _ln(cv, smooth([(x + 20, y + 62), (x + w - 20, y + 62)], closed=False), 2.5, "#9A948A")
    text(cv, amount, x + w / 2, y + 128, 64, "#141014", "black")
    yy = y + 150
    for it in items:
        cv.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x + 22, yy + 4, x + w - 22, yy + 40), 8, 8),
                     skia.Paint(AntiAlias=True, Color=col("#FFD43B")))
        text(cv, "+ " + it, x + w / 2, yy + 32, 24, "#141014", "black")
        yy += 46
    _ln(cv, smooth([(x + 20, yy + 14), (x + w - 20, yy + 14)], closed=False), 2.5, "#9A948A")
    text(cv, "LADENSCHLUSS IN", x + w / 2, yy + 50, 22, "#5A544C", "bold")
    cv.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x + 40, yy + 62, x + w - 40, yy + 112), 10, 10),
                 skia.Paint(AntiAlias=True, Color=col("#1E2A44")))
    text(cv, clock, x + w / 2, yy + 102, 40, "#FFFFFF", "black")


def caption(cv, words, cx, y, size, hl=(), max_w=None):
    """Untertitel-Look: Versalien, weiß mit schwarzer Kontur, Schlüsselwort gelb (passt sich der Breite an)."""
    f = skia.Font(skia.Typeface(FONT, skia.FontStyle(900, 5, skia.FontStyle.kUpright_Slant)), size)
    sp = f.measureText(" ")
    ws = [f.measureText(w) for w in words]
    total = sum(ws) + sp * (len(words) - 1)
    if max_w and total > max_w:
        return caption(cv, words, cx, y, size * max_w / total, hl)
    x = cx - (sum(ws) + sp * (len(words) - 1)) / 2
    for w, wd in zip(words, ws):
        stroke = skia.Paint(AntiAlias=True, Color=col("#000000"), Style=skia.Paint.kStroke_Style, StrokeWidth=size * 0.2,
                            StrokeJoin=skia.Paint.kRound_Join)
        cv.drawString(w, x, y, f, stroke)
        cv.drawString(w, x, y, f, skia.Paint(AntiAlias=True, Color=col("#FFD400" if w in hl else "#FFFFFF")))
        x += wd + sp


def format_preview(out: Path) -> Path:
    """9:16-Standbild: so sähe ein Video im Stil E aus (eigene Figuren, eigener Tracker)."""
    st = STYLES["E"]
    W, H = 1080, 1920
    surf = skia.Surface(W, H)
    with surf as cv:
        floor = 1560
        street(cv, W, H, floor, 1.25, seed=1)
        cast = [(dict(CHARS[1], pose={"l": "cheek", "r": "cheek"}), 330, 1.18), (CHARS[0], 770, 1.26)]
        for c, x, sc in cast:
            cv.save()
            cv.translate(x - CW / 2 * sc, floor - 905 * sc + 40)
            cv.scale(sc, sc)
            figure(Painter(cv, st), c, st)
            cv.restore()
        bon_tracker(cv, 56, 200, 360, "40.000 €", ["DER EINKAUFSWAGEN"], "00:46:23")
        caption(cv, ["FÜR", "DEINEN", "PFANDBON?"], W / 2, 1180, 84, hl=("PFANDBON?",), max_w=W * 0.78)
        # Sicherheitszonen-Hinweis klein unten
        text(cv, "Vorschau Stil E · eigene Figuren, eigener Kassenbon-Tracker", W / 2, H - 60, 26, "#FFFFFF", "bold", a=200)
    p = out / "stil_E_format_vorschau.png"
    surf.makeImageSnapshot().save(str(p), skia.kPNG)
    return p


def text(cv, s, x, y, size, h="#1A1420", weight="black", center=True, a=255):
    fs = {"black": skia.FontStyle(900, 5, skia.FontStyle.kUpright_Slant), "bold": skia.FontStyle.Bold(), "semi": skia.FontStyle.Normal()}[weight]
    f = skia.Font(skia.Typeface(FONT, fs), size)
    w = f.measureText(s)
    cv.drawString(s, x - w / 2 if center else x, y, f, skia.Paint(AntiAlias=True, Color=col(h, a)))


def sheet(key: str, out: Path) -> Path:
    st = STYLES[key]
    W, H = CW * 4, 1360
    surf = skia.Surface(W, H)
    with surf as cv:
        background(cv, st, W, H)
        text(cv, f"STIL {key} · {st['name'].upper()}", W / 2, 96, 68)
        text(cv, st["sub"], W / 2, 150, 32, "#2A2030", "bold", a=210)
        for i, c in enumerate(CHARS):
            cv.save()
            cv.translate(i * CW, 170)
            if st["mode"] == "flat":                    # Sticker-Rand: Silhouette weiß + Schatten
                col_ = Collector(st)
                figure(col_, c, st)
                sil = col_.paths[0]
                for p in col_.paths[1:]:
                    sil = op(sil, p, UNION)
                cv.drawPath(moved(sil, 10, 14), skia.Paint(AntiAlias=True, Color=skia.Color(20, 10, 30, 90), Style=skia.Paint.kStroke_Style,
                                                       StrokeWidth=44, StrokeJoin=skia.Paint.kRound_Join, MaskFilter=blur(6)))
                cv.drawPath(sil, skia.Paint(AntiAlias=True, Color=skia.ColorWHITE, Style=skia.Paint.kStroke_Style, StrokeWidth=40,
                                            StrokeJoin=skia.Paint.kRound_Join))
                cv.drawPath(sil, skia.Paint(AntiAlias=True, Color=skia.ColorWHITE))
            figure(Painter(cv, st), c, st)
            cv.restore()
            # Namensschild
            x = i * CW + CW / 2
            cv.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x - 210, H - 150, x + 210, H - 40), 28, 28),
                         skia.Paint(AntiAlias=True, Color=skia.Color(255, 255, 255, 225)))
            text(cv, c["name"], x, H - 96, 44)
            text(cv, c["role"], x, H - 58, 28, "#4A3C50", "bold")
    path = out / f"stil_{key}_{st['name'].lower().replace(' / ', '_').replace(' ', '_').replace('-', '_')}.png"
    surf.makeImageSnapshot().save(str(path), skia.kPNG)
    return path


def overview(paths, out: Path) -> Path:
    imgs = [skia.Image.open(str(p)) for p in paths]
    w, h = imgs[0].width() // 2, imgs[0].height() // 2
    surf = skia.Surface(w * 2, h * 2)
    with surf as cv:
        for i, im in enumerate(imgs):
            cv.drawImageRect(im, skia.Rect.MakeXYWH((i % 2) * w, (i // 2) * h, w, h), skia.SamplingOptions(skia.FilterMode.kLinear))
    p = out / "00_uebersicht_alle_stile.png"
    surf.makeImageSnapshot().save(str(p), skia.kPNG)
    return p


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", default="output/figuren_vorlagen")
    ap.add_argument("--only", default="ABCDE")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    paths = [sheet(k, out) for k in a.only]
    if a.only.startswith("ABCD"):
        paths.insert(0, overview(paths[:4], out))
    if "E" in a.only:
        paths.append(format_preview(out))
    for p in paths:
        print(p)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
