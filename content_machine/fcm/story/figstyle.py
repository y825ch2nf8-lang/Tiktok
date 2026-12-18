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
    """Eine Figur in der Zelle (CW×CH, Füße bei y≈905).

    Zusätzlich zu den Look-Feldern versteht `c` (für den Video-Renderer):
    expr, talk (Mund offen), blink, step (0 stehen, 1/2 Laufphasen), back (Rückansicht), pose {"l","r"}, prop.
    """
    hy, rx, ry = st["head"]
    t, b, wt, wb = st["torso"]
    aw, hr = st["arm"]
    lw_, foot = st["leg"]
    sw, sh = st["shoe"]
    anime = st["eye"] == "anime"
    skin = c["skin"]
    back = bool(c.get("back"))
    step = int(c.get("step", 0)) % 3
    sleeve = c["top_c"] if c["top"] in ("vest", "suit") else dark(c["top_c"], 0.93)
    if c["top"] == "shirt_tie":
        sleeve = dark(c["top_c"], 0.96)

    # Bodenschatten
    if not isinstance(pt, Collector):
        pt.fill(oval(cx, foot + sh * 0.55, wb * 0.75, 26), "#1E1426", 70 if st["mode"] != "flat" else 0, blur(14))

    # Beine + Schuhe (Laufphasen: ein Fuß vor, einer zurück und angehoben)
    legx = wb * 0.24
    leg_top = b - 30
    legc = skin if c.get("skirt") else c["pants_c"]
    stride = {0: (0, 0, 0, 0), 1: (-70, 0, 60, -46), 2: (12, -64, 0, 0)}[step]      # stehen · Schritt · Durchschwung
    feet = []
    for i, s in enumerate((-1, 1)):
        dx, dy = stride[i * 2], stride[i * 2 + 1]
        fx_, fy_ = cx + s * legx * 1.04 + dx, foot - sh * 0.3 + dy
        pt.part(capsule(cx + s * legx, leg_top, fx_, fy_, lw_), dark(legc, 0.92) if c.get("skirt") else legc)
        feet.append((fx_, fy_ + sh * 0.3, s))
    for x, fy_, s in feet:
        x = x + s * legx * 0.01
        pt.part(rrect(x - sw / 2 + s * 10, fy_ - sh * 0.75, x + sw / 2 + s * 10, fy_ + sh * 0.25, sh * 0.48), c["shoe_c"])

    # Kapuze (hinter dem Kopf; von hinten größer sichtbar)
    if c["top"] in ("hoodie", "vest") and c.get("hood", True):
        pt.part(oval(cx, t + 10, wt * (0.5 if back else 0.46), 70 if not back else 95), dark(c["top_c"], 0.86))

    # Arme: Pose je Figur; hängende Arme hinter dem Rumpf, erhobene vor dem Kopf
    sx = wt / 2 - aw * 0.42
    arm_end = t + (b - t) * 0.82
    H = b - t
    swing = {0: 0.0, 1: 1.0, 2: -1.0}[step]
    POSES = {
        "down": lambda s: ((cx + s * (sx + aw * 0.4) + swing * s * 18, t + H * 0.42),
                           (cx + s * (sx + aw * 0.75) + swing * s * 44, arm_end - abs(swing) * 20)),
        "cheek": lambda s: ((cx + s * wt * 0.66, t + H * 0.32), (cx + s * rx * 1.0, hy + ry * 0.5)),
        "wave": lambda s: ((cx + s * wt * 0.8, t + H * 0.1), (cx + s * (wt * 0.74 + 12), hy - ry * 0.28)),
        "hold": lambda s: ((cx + s * wt * 0.58, t + H * 0.66), (cx + s * wt * 0.16, t + H * 0.5)),
        "flex": lambda s: ((cx + s * wt * 0.9, t + H * 0.16), (cx + s * wt * 0.74, hy + ry * 0.28)),
        "point": lambda s: ((cx + s * wt * 0.78, t + H * 0.3), (cx + s * wt * 1.25, t + H * 0.12)),
        "offer": lambda s: ((cx + s * wt * 0.62, t + H * 0.6), (cx + s * wt * 0.62, t + H * 0.34)),
        "up": lambda s: ((cx + s * wt * 0.78, t - H * 0.05), (cx + s * wt * 0.62, hy - ry * 1.2)),
        "hips": lambda s: ((cx + s * wt * 0.82, t + H * 0.5), (cx + s * wt * 0.46, t + H * 0.8)),
    }
    hands, front = [], []
    for s in (-1, 1):
        name = (c.get("pose") or {}).get("r" if s > 0 else "l", "down")
        if back and name in ("cheek",):
            name = "down"
        (exx, eyy), (hx, hy_) = POSES[name](s)
        sh0 = (cx + s * sx, t + aw * 0.45)
        arm = op(capsule(sh0[0], sh0[1], exx, eyy, aw), capsule(exx, eyy, hx, hy_, aw * 0.92), UNION)
        item = (arm, (hx, hy_ + (hr * 0.55 if name in ("down", "hips") else 0)), name, s)
        if name in ("down", "hips") or (back and name in ("hold", "offer")):
            pt.part(arm, sleeve)
            hands.append(item)
        else:
            front.append(item)

    # Rumpf
    coat = c["top"] == "coat"
    tb = b + (130 if coat else 0)
    body = torso_path(cx, t, tb if coat else b, wt, wb + (40 if coat else 0), aw * 0.9)
    if c.get("skirt"):
        pt.part(torso_path(cx, b - 60, b + 120, wb * 0.92, wb * 1.18, 30), c["pants_c"])
    if c["top"] == "suit":                                   # Hemd hinter dem offenen Sakko
        pt.part(body, c["top_c"])
    else:
        pt.part(body, c["top_c"])
    top2 = c.get("top2")
    if back:
        if c["top"] in ("vest", "uniform"):
            pt.part(op(body, rrect(cx - wt, t - 10, cx + wt, b - (b - t) * 0.08, 0), INTER), top2 or c["top_c"])
            if c.get("back_text") and not isinstance(pt, Collector):
                f = skia.Font(skia.Typeface(FONT, skia.FontStyle.Bold()), (b - t) * c.get("back_text_size", 0.085))
                w = f.measureText(c["back_text"])
                pt.cv.drawString(c["back_text"], cx - w / 2, t + (b - t) * 0.36, f, skia.Paint(AntiAlias=True, Color=col("#FFFFFF")))
        pt.line(smooth([(cx, t + 30), (cx, b - 20)], closed=False), dark(c["top_c"], 0.7), 2, 120)
    elif coat:
        for s in (-1, 1):
            pt.part(poly([(cx + s * 18, t + 4), (cx + s * wt * 0.33, t + 4), (cx + s * 30, t + (b - t) * 0.62)]), top2)
        pt.line(smooth([(cx, t + (b - t) * 0.55), (cx + 4, tb - 20)], closed=False), st["line"] if st["lw"] else dark(c["top_c"], 0.5), max(3, st["lw"] * 0.6))
        if c.get("patch", True):                                # Flicken auf dem Mantel (abschaltbar)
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
    elif c["top"] == "vest":                                  # Arbeitsweste über Hoodie (Kaufhalle)
        for s in (-1, 1):
            panel = op(body, rrect(cx + (s * wt * 0.1 if s > 0 else -wt), t - 10, cx + (wt if s > 0 else -wt * 0.1), b + 10, 0), INTER)
            pt.part(panel, top2)
        if c.get("tag") and not isinstance(pt, Collector):
            tag = rrect(cx + wt * 0.16, t + (b - t) * 0.2, cx + wt * 0.42, t + (b - t) * 0.31, 6)
            pt.part(tag, "#FFFFFF", shade=False)
            f = skia.Font(skia.Typeface(FONT, skia.FontStyle.Bold()), wt * 0.26 * 0.26)
            w = f.measureText(c["tag"])
            tb_ = tag.getBounds()
            pt.cv.drawString(c["tag"], tb_.centerX() - w / 2, tb_.centerY() + f.getSize() * 0.36, f, skia.Paint(AntiAlias=True, Color=col("#2B2B33")))
    elif c["top"] == "suit":
        pt.part(poly([(cx - wt * 0.2, t + 2), (cx + wt * 0.2, t + 2), (cx, t + (b - t) * 0.55)]), "#F6F6F8")
        pt.part(poly([(cx - 9, t + 16), (cx + 9, t + 16), (cx + 12, t + (b - t) * 0.46), (cx, t + (b - t) * 0.54), (cx - 12, t + (b - t) * 0.46)]), top2)
        for s in (-1, 1):
            pt.part(poly([(cx + s * wt * 0.2, t + 2), (cx + s * wt * 0.36, t + 6), (cx + s * 6, t + (b - t) * 0.6)]), dark(c["top_c"], 0.82))
        pt.fill(oval(cx, t + (b - t) * 0.72, 6, 6), dark(c["top_c"], 0.6))
    elif c["top"] == "shirt_tie":
        pt.part(poly([(cx - 9, t + 12), (cx + 9, t + 12), (cx + 13, t + (b - t) * 0.6), (cx, t + (b - t) * 0.7), (cx - 13, t + (b - t) * 0.6)]), top2)
        for s in (-1, 1):
            pt.part(poly([(cx, t + 4), (cx + s * wt * 0.22, t - 4), (cx + s * wt * 0.14, t + 24)]), "#FFFFFF", shade=False)
        if c.get("tag") and not isinstance(pt, Collector):
            tag = rrect(cx - wt * 0.42, t + (b - t) * 0.2, cx - wt * 0.16, t + (b - t) * 0.31, 6)
            pt.part(tag, "#FFFFFF", shade=False)
            f = skia.Font(skia.Typeface(FONT, skia.FontStyle.Bold()), wt * 0.26 * 0.24)
            w = f.measureText(c["tag"])
            tb_ = tag.getBounds()
            pt.cv.drawString(c["tag"], tb_.centerX() - w / 2, tb_.centerY() + f.getSize() * 0.36, f, skia.Paint(AntiAlias=True, Color=col("#2B2B33")))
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
            pt.part(oval(cx + 6, y, 8 * wt / 250, 8 * wt / 250), "#E9DCC4", shade=False)
        for k in range(9):                                  # Perlenkette
            a = math.pi * (0.15 + 0.7 * k / 8)
            pt.part(oval(cx - math.cos(a) * wt * 0.16, t + 10 + math.sin(a) * 48 * wt / 250, 6.5 * wt / 250, 6.5 * wt / 250), "#FBF7EE", outline=False)

    # Hände der hängenden Arme (+ Koffer)
    for _, (hx, hy_), name, s in hands:
        if c.get("prop") == "case" and s > 0 and name == "down":
            case = rrect(hx - hr * 2.6, hy_ + hr * 0.2, hx + hr * 2.6, hy_ + hr * 3.9, hr * 0.4)
            pt.part(rrect(hx - hr * 0.9, hy_ - hr * 0.3, hx + hr * 0.9, hy_ + hr * 0.5, hr * 0.3), "#2A2A30", shade=False)
            pt.part(case, c.get("prop_c", "#2C2C34"))
            pt.part(rrect(hx - hr * 0.5, hy_ + hr * 0.9, hx + hr * 0.5, hy_ + hr * 1.4, 3), "#E8B83A", shade=False)
        pt.part(oval(hx, hy_, hr, hr * 0.95), skin)

    # Schal (Benni)
    if c.get("scarf"):
        pt.part(rrect(cx - wt * 0.33, t - 30, cx + wt * 0.33, t + 34, 30), c["scarf"])
        if not back:
            sc = rrect(cx + wt * 0.08, t + 10, cx + wt * 0.24, t + (b - t) * 0.5, 14)
            m = skia.Matrix()
            m.setRotate(-6, cx + wt * 0.16, t + 10)
            sc.transform(m)
            pt.part(sc, dark(c["scarf"], 0.92))

    # Hals + Kontaktschatten
    pt.part(rrect(cx - rx * 0.22, hy + ry * 0.6, cx + rx * 0.22, t + 16, 14), dark(skin, 0.9), outline=bool(st["lw"]))

    # Haare hinten
    if not back:
        back_hair(pt, c, st, cx, hy, rx, ry)

    # Ohren
    for s in (-1, 1):
        pt.part(oval(cx + s * rx * 0.97, hy + ry * 0.14, rx * 0.15, ry * 0.19), skin)

    # Kopf
    head = anime_head(cx, hy, rx, ry) if anime else oval(cx, hy, rx, ry)
    pt.ao(moved(head, 0, 14), 60, 12)
    pt.part(head, skin)
    if back:
        back_head(pt, c, st, cx, hy, rx, ry)
    else:
        if not isinstance(pt, Collector):
            face(pt, c, st, cx, hy, rx, ry)
        front_hair(pt, c, st, cx, hy, rx, ry)
        if c.get("glasses") and not isinstance(pt, Collector):
            glasses(pt, c, st, cx, hy, rx, ry)

    # Erhobene Arme + Hände (+ Requisite) zuletzt, damit sie vorne liegen
    for arm, (hx, hy_), name, s in front:
        pt.part(arm, sleeve)
        prop = c.get("prop")
        if name in ("hold", "offer") and prop and (s > 0 or name == "offer"):
            hand_prop(pt, prop, hx, hy_, hr, c)
        if name == "wave":
            pt.part(oval(hx, hy_, hr * 1.05, hr * 1.15), skin)
            for k in (-1, 0, 1):                       # Finger angedeutet
                pt.part(oval(hx + k * hr * 0.5, hy_ - hr * 0.95, hr * 0.26, hr * 0.42), skin)
        elif name == "point":
            pt.part(oval(hx, hy_, hr, hr * 0.9), skin)
            pt.part(capsule(hx + s * hr * 0.6, hy_ - hr * 0.2, hx + s * hr * 1.9, hy_ - hr * 0.55, hr * 0.32), skin)
        else:
            pt.part(oval(hx, hy_, hr, hr * 0.95), skin)


def hand_prop(pt, prop, hx, hy_, hr, c):
    """Requisite in der erhobenen Hand (hinter den Fingern)."""
    if prop == "flask":
        pt.part(rrect(hx - hr * 0.85, hy_ - hr * 2.3, hx + hr * 0.85, hy_ + hr * 0.5, hr * 0.38), "#7B4FD0")
        pt.part(rrect(hx - hr * 0.34, hy_ - hr * 2.8, hx + hr * 0.34, hy_ - hr * 2.2, 4), "#C9C9D4")
    elif prop == "bon":
        r = rrect(hx - hr * 1.0, hy_ - hr * 3.4, hx + hr * 1.0, hy_ + hr * 0.2, 3)
        pt.part(r, "#FBF8F0", shade=False)
        if not isinstance(pt, Collector):
            for k in range(4):
                y = hy_ - hr * (2.9 - k * 0.55)
                pt.line(smooth([(hx - hr * 0.6, y), (hx + hr * (0.6 - 0.25 * (k % 2)), y)], closed=False), "#8A8478", 2.2)
            if c.get("bon_glow"):
                pt.fill(oval(hx, hy_ - hr * 0.6, hr * 1.4, hr * 0.7), "#FF3B30", 140, blur(6))
                pt.line(smooth([(hx - hr * 0.6, hy_ - hr * 0.6), (hx + hr * 0.6, hy_ - hr * 0.6)], closed=False), "#E02020", 3)
    elif prop == "cash":
        for k, ang in enumerate((-16, -4, 8)):
            r = rrect(hx - hr * 1.7, hy_ - hr * 1.0, hx + hr * 1.7, hy_ + hr * 0.1, 4)
            m = skia.Matrix()
            m.setRotate(ang, hx, hy_)
            r.transform(m)
            pt.part(r, ["#6FB26A", "#7DC077", "#8ACB84"][k], shade=False)
    elif prop == "keys":
        pt.part(oval(hx, hy_ - hr * 1.2, hr * 0.6, hr * 0.6), "#E8B83A", shade=False)
        pt.part(rrect(hx - hr * 0.15, hy_ - hr * 2.6, hx + hr * 0.15, hy_ - hr * 1.6, 2), "#E8B83A", shade=False)


def back_head(pt, c, st, cx, hy, rx, ry):
    """Hinterkopf: Haare decken den Kopf (oder Mütze/Glatze)."""
    h = c["hair_c"]
    kind = c["hair"]
    if kind == "beanie":
        hat = op(oval(cx, hy - ry * 0.2, rx * 1.06, ry * 0.92), rrect(cx - rx * 2, hy - ry * 2, cx + rx * 2, hy - ry * 0.0, 0), INTER)
        pt.part(oval(cx, hy - ry * 1.08, rx * 0.22, rx * 0.22), lift(c["hat_c"], 0.15))
        pt.part(hat, c["hat_c"])
        pt.part(rrect(cx - rx * 1.09, hy - ry * 0.2, cx + rx * 1.09, hy + ry * 0.12, ry * 0.15), dark(c["hat_c"], 0.9))
        pt.part(op(oval(cx, hy, rx * 1.0, ry * 1.0), rrect(cx - rx * 2, hy + ry * 0.1, cx + rx * 2, hy + ry * 0.6, 0), INTER), h)
        return
    if kind in ("bald", "wild"):
        ring = op(oval(cx, hy, rx * 1.03, ry * 1.03), rrect(cx - rx * 2, hy - ry * (0.3 if kind == "bald" else 0.9), cx + rx * 2, hy + ry * 0.62, 0), INTER)
        pt.part(ring, h)
        if kind == "wild":
            front_hair(pt, c, st, cx, hy, rx, ry)
        return
    cap = op(oval(cx, hy - ry * 0.04, rx * 1.05, ry * 1.04), rrect(cx - rx * 2, hy - ry * 2, cx + rx * 2, hy + ry * 0.62, 0), INTER)
    pt.part(cap, h)
    if kind == "ponytail":
        pt.part(smooth([(cx - rx * 0.2, hy - ry * 0.3), (cx + rx * 0.2, hy - ry * 0.3), (cx + rx * 0.18, hy + ry * 1.1), (cx, hy + ry * 1.4), (cx - rx * 0.18, hy + ry * 1.1)]), dark(h, 0.92))
        pt.part(oval(cx, hy - ry * 0.25, rx * 0.16, rx * 0.12), "#F6C440")
    elif kind == "bun":
        pt.part(oval(cx, hy - ry * 0.78, rx * 0.4, ry * 0.32), dark(h, 0.95))
    elif kind == "toque":
        toque(pt, c, cx, hy, rx, ry)
    elif kind == "hat":
        brim = oval(cx, hy - ry * 0.5, rx * 1.35, ry * 0.22)
        pt.part(brim, c.get("hat_c", "#4A4A52"))
        pt.part(rrect(cx - rx * 0.82, hy - ry * 1.25, cx + rx * 0.82, hy - ry * 0.48, rx * 0.3), c.get("hat_c", "#4A4A52"))
    if not isinstance(pt, Collector):
        for k in (-1, 0, 1):
            pt.line(smooth([(cx + k * rx * 0.35, hy - ry * 0.85), (cx + k * rx * 0.42, hy + ry * 0.4)], closed=False), dark(h, 0.75), 2.5, 140)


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


def _fringe_hair(pt, c, cx, hy, rx, ry, part=False, top=0.0):
    """Kurzhaar: Kappe über dem Kopf, Pony-Kante als Kurve (part=True: Seitenscheitel)."""
    h = c["hair_c"]
    cap = oval(cx, hy - ry * 0.1, rx * 1.07, ry * 1.0)
    P = skia.Path()
    P.moveTo(cx - rx * 1.4, hy - ry * 1.8)
    P.lineTo(cx + rx * 1.4, hy - ry * 1.8)
    P.lineTo(cx + rx * 1.4, hy + ry * 0.05)
    P.lineTo(cx + rx * 0.98, hy + ry * 0.05)
    if part:
        P.quadTo(cx + rx * 0.9, hy - ry * 0.5, cx + rx * 0.25, hy - ry * (0.62 + top))
        P.quadTo(cx - rx * 0.35, hy - ry * (0.7 + top), cx - rx * 0.62, hy - ry * 0.42)
    else:
        P.quadTo(cx + rx * 0.85, hy - ry * 0.42, cx + rx * 0.3, hy - ry * (0.5 + top))
        P.quadTo(cx + rx * 0.05, hy - ry * (0.36 + top), cx - rx * 0.25, hy - ry * (0.52 + top))
        P.quadTo(cx - rx * 0.7, hy - ry * 0.5, cx - rx * 0.86, hy - ry * 0.2)
    P.quadTo(cx - rx * 0.95, hy - ry * 0.02, cx - rx * 0.98, hy + ry * 0.05)
    P.lineTo(cx - rx * 1.4, hy + ry * 0.05)
    P.close()
    hair = op(cap, P, INTER)
    pt.part(hair, h)
    if not isinstance(pt, Collector):
        if part:
            pt.line(smooth([(cx - rx * 0.35, hy - ry * 0.95), (cx - rx * 0.42, hy - ry * 0.6)], closed=False), dark(h, 0.6), 2.5, 160)
        for k in range(2):
            pt.line(smooth([(cx - rx * (0.1 - k * 0.4), hy - ry * 0.92), (cx + rx * (0.25 + k * 0.3), hy - ry * 0.7)], closed=False),
                    lift(h, 0.25), 2.5, 140)


def mustache(pt, c, cx, hy, rx, ry):
    h = c.get("mustache_c", dark(c["hair_c"], 0.9))
    must = smooth([(cx - rx * 0.46, hy + ry * 0.58), (cx - rx * 0.2, hy + ry * 0.4), (cx, hy + ry * 0.46),
                   (cx + rx * 0.2, hy + ry * 0.4), (cx + rx * 0.46, hy + ry * 0.58), (cx + rx * 0.2, hy + ry * 0.56),
                   (cx, hy + ry * 0.58), (cx - rx * 0.2, hy + ry * 0.56)])
    pt.part(must, h)


def toque(pt, c, cx, hy, rx, ry):
    """Hohe weiße Bäckermütze: Band, plissierter Schaft, aufgebauschter Kopf."""
    hc = c.get("hat_c", "#FFFFFF")
    puff = oval(cx, hy - ry * 1.72, rx * 1.08, ry * 0.42)
    for dx in (-0.62, 0.0, 0.62):
        puff = op(puff, oval(cx + dx * rx, hy - ry * 1.86, rx * 0.5, ry * 0.36), UNION)
    pt.part(puff, hc)
    body = poly([(cx - rx * 0.86, hy - ry * 0.62), (cx + rx * 0.86, hy - ry * 0.62), (cx + rx * 0.98, hy - ry * 1.62), (cx - rx * 0.98, hy - ry * 1.62)])
    pt.part(body, hc)
    if not isinstance(pt, Collector):
        for k in range(-3, 4):
            x0, x1 = cx + k * rx * 0.24, cx + k * rx * 0.27
            pt.line(smooth([(x0, hy - ry * 0.7), (x1, hy - ry * 1.55)], closed=False), dark(hc, 0.82), 2.5, 200)
    pt.part(rrect(cx - rx * 0.92, hy - ry * 0.78, cx + rx * 0.92, hy - ry * 0.5, ry * 0.08), c.get("hat_band", dark(hc, 0.94)))


def front_hair(pt, c, st, cx, hy, rx, ry):
    h = c["hair_c"]
    if c["hair"] in ("short", "slick"):
        _fringe_hair(pt, c, cx, hy, rx, ry, part=c["hair"] == "slick")
    elif c["hair"] == "toque":
        _fringe_hair(pt, c, cx, hy, rx, ry, part=True)
        toque(pt, c, cx, hy, rx, ry)
    elif c["hair"] == "hat":
        _fringe_hair(pt, c, cx, hy, rx, ry, part=True)
        hc = c.get("hat_c", "#4A4A52")
        pt.part(rrect(cx - rx * 0.86, hy - ry * 1.32, cx + rx * 0.86, hy - ry * 0.5, rx * 0.32), hc)
        pt.part(rrect(cx - rx * 0.88, hy - ry * 0.72, cx + rx * 0.88, hy - ry * 0.55, 3), c.get("hat_band", "#1E1A1C"), shade=False)
        pt.part(oval(cx, hy - ry * 0.52, rx * 1.38, ry * 0.13), dark(hc, 0.9))
    elif c["hair"] == "bald":
        for s_ in (-1, 1):
            side = op(oval(cx + s_ * rx * 0.9, hy - ry * 0.08, rx * 0.17, ry * 0.3), oval(cx, hy, rx * 1.06, ry * 1.04), INTER)
            pt.part(side, lift(h, 0.1))
    if c.get("mustache") and not isinstance(pt, Collector):
        mustache(pt, c, cx, hy, rx, ry)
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
        if c.get("beard") and not c.get("back") and not isinstance(pt, Collector):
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
    mouth(pt, "talk" if c.get("talk") else "smirk", cx, hy + ry * 0.68, rx * 0.42, st, c)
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
        if c.get("blink") and expr != "happy":
            w = rx * 0.16
            line = st["line"] if st["lw"] else "#2A1E24"
            pt.line(smooth([(cx + s * ex - w, ey - 1), (cx + s * ex, ey + rx * 0.05), (cx + s * ex + w, ey - 1)], closed=False), line, 4)
        else:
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
        kinds = {"shocked": "o", "happy": "smile", "smug": "smug", "sly": "smirk", "neutral": "flat", "angry": "frown",
                 "sad": "frown", "worried": "frown", "drink": "flat"}
        mk = kinds.get(expr, "flat")
        if c.get("talk") and mk not in ("o",):
            mk = "talk"
        my = hy + ry * (0.58 if kind != "anime" else 0.74)
        if c.get("mustache"):
            my += ry * 0.06
        mouth(pt, mk, cx, my, rx * {"sticker": 0.42, "anime": 0.26, "story": 0.36}.get(kind, 0.34), st, c)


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
        if expr in ("sly", "smug", "angry"):
            pt.fill(rrect(x - w * 2, y - h * 2, x + w * 2, y - h * (0.1 if expr != "angry" else 0.35), 0), c["skin"])
        pt.cv.restore()
        lid_y = y - h * ({"sly": 0.1, "smug": 0.1, "angry": 0.35}.get(expr, 0.95))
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
        elif expr == "angry":                       # innen tief: V
            p = [(x - bw, top + (-8 if s < 0 else 12) * k), (x, top + 2 * k), (x + bw, top + (12 if s < 0 else -8) * k)]
        elif expr in ("sad", "worried"):            # innen hoch
            p = [(x - bw, top + (8 if s < 0 else -14) * k), (x, top - 6 * k), (x + bw, top + (-14 if s < 0 else 8) * k)]
        elif expr in ("neutral", "drink"):
            p = [(x - bw, top + 2 * k), (x, top - 6 * k), (x + bw, top + 2 * k)]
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
    elif kind == "talk":
        o = smooth([(cx - w * 0.42, my), (cx, my - w * 0.08), (cx + w * 0.42, my), (cx + w * 0.3, my + w * 0.42), (cx, my + w * 0.52),
                    (cx - w * 0.3, my + w * 0.42)])
        pt.fill(o, inside)
        pt.cv.save()
        pt.cv.clipPath(o, doAntiAlias=True)
        pt.fill(oval(cx, my + w * 0.56, w * 0.3, w * 0.2), tongue)
        pt.fill(rrect(cx - w * 0.4, my - w * 0.2, cx + w * 0.4, my + w * 0.06, 3), "#FFFFFF")
        pt.cv.restore()
        if st["lw"]:
            pt.line(o, line, max(2.5, st["lw"] * 0.7))
    elif kind == "flat":
        pt.line(smooth([(cx - w * 0.34, my + w * 0.08), (cx, my + w * 0.12), (cx + w * 0.34, my + w * 0.06)], closed=False),
                line, max(3.5, st["lw"] * 0.8 if st["lw"] else 6))
    elif kind == "frown":
        pt.line(smooth([(cx - w * 0.36, my + w * 0.2), (cx, my + w * 0.04), (cx + w * 0.36, my + w * 0.2)], closed=False),
                line, max(3.5, st["lw"] * 0.8 if st["lw"] else 6))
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


SKIES = {"day": ["#3E9BEA", "#8CCBFA", "#CFEAFF"], "dusk": ["#2B3170", "#8A5C9C", "#F6A26B"],
         "night": ["#0E1330", "#1E2A5A", "#3B4A7A"]}


def sky(cv, W, H, horizon, kind="dusk"):
    cs = SKIES[kind]
    sh = skia.GradientShader.MakeLinear([skia.Point(0, 0), skia.Point(0, horizon)], [col(c) for c in cs], [0.0, 0.55, 1.0])
    cv.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Shader=sh))


def _cart(cv, x, y, k=1.0, flip=False):
    """Einkaufswagen (seitlich), Grundpunkt = Räder unten links."""
    s = -1 if flip else 1
    basket = poly([(x, y - 150 * k), (x + s * 190 * k, y - 150 * k), (x + s * 170 * k, y - 70 * k), (x + s * 20 * k, y - 70 * k)])
    cv.drawPath(basket, skia.Paint(AntiAlias=True, Color=col("#B9C3CC", 150)))
    _ln(cv, basket, 4)
    for i in range(1, 6):
        xx = x + s * i * 32 * k
        _ln(cv, smooth([(xx, y - 148 * k), (xx - s * 3 * k, y - 72 * k)], closed=False), 2, "#5E6A75")
    _ln(cv, smooth([(x + s * 4 * k, y - 110 * k), (x + s * 182 * k, y - 110 * k)], closed=False), 2, "#5E6A75")
    _ln(cv, smooth([(x, y - 150 * k), (x - s * 30 * k, y - 175 * k), (x - s * 46 * k, y - 175 * k)], closed=False), 5)
    _ln(cv, smooth([(x + s * 20 * k, y - 70 * k), (x + s * 30 * k, y - 18 * k), (x + s * 160 * k, y - 18 * k)], closed=False), 4)
    for wx in (30, 150):
        cv.drawCircle(x + s * wx * k, y - 10 * k, 11 * k, skia.Paint(AntiAlias=True, Color=col("#2A2A30")))


def _car(cv, x, base, k, body="#3F74B8", flip=False):
    w, h = 420 * k, 150 * k
    b = rrect(x, base - h, x + w, base - 30 * k, 40 * k)
    roof = smooth([(x + w * 0.2, base - h + 6), (x + w * 0.32, base - h - 70 * k), (x + w * 0.72, base - h - 70 * k), (x + w * 0.85, base - h + 6)])
    _part(cv, roof, body, 3.5)
    _part(cv, b, body, 3.5)
    for (a, bb) in ((0.3, 0.5), (0.53, 0.75)):
        win = poly([(x + w * a + 8, base - h - 4), (x + w * (a + 0.04) + 8, base - h - 58 * k), (x + w * bb - 6, base - h - 58 * k), (x + w * bb - 2, base - h - 4)])
        _part(cv, win, "#9ED2F2", 3)
    for wx in (0.22, 0.78):
        cv.drawCircle(x + w * wx, base - 26 * k, 38 * k, skia.Paint(AntiAlias=True, Color=col("#1E1A1C")))
        cv.drawCircle(x + w * wx, base - 26 * k, 18 * k, skia.Paint(AntiAlias=True, Color=col("#B9B9C2")))
    cv.drawCircle(x + (w - 10 if not flip else 10), base - h * 0.62, 10 * k, skia.Paint(AntiAlias=True, Color=col("#FFE7A0")))


def _bike(cv, x, base, k=1.0):
    r = 62 * k
    for wx in (0, 190 * k):
        cv.drawCircle(x + wx, base - r, r, skia.Paint(AntiAlias=True, Color=col("#1E1A1C"), Style=skia.Paint.kStroke_Style, StrokeWidth=7 * k))
        cv.drawCircle(x + wx, base - r, 6 * k, skia.Paint(AntiAlias=True, Color=col("#1E1A1C")))
    fr = "#2F8F6B"
    for a, b2 in (((0, -r), (80 * k, -r - 10 * k)), ((80 * k, -r - 10 * k), (60 * k, -r - 110 * k)), ((60 * k, -r - 110 * k), (170 * k, -r - 100 * k)),
                  ((170 * k, -r - 100 * k), (190 * k, -r)), ((80 * k, -r - 10 * k), (170 * k, -r - 100 * k)), ((0, -r), (60 * k, -r - 110 * k))):
        _ln(cv, smooth([(x + a[0], base + a[1]), (x + b2[0], base + b2[1])], closed=False), 9 * k, "#1E1A1C")
        _ln(cv, smooth([(x + a[0], base + a[1]), (x + b2[0], base + b2[1])], closed=False), 5 * k, fr)
    _part(cv, rrect(x + 40 * k, base - r - 128 * k, x + 90 * k, base - r - 112 * k, 6), "#2A2A30", 2.5)
    _ln(cv, smooth([(x + 165 * k, base - r - 100 * k), (x + 160 * k, base - r - 140 * k), (x + 195 * k, base - r - 146 * k)], closed=False), 6 * k)


def _bus(cv, x, base, k=1.0):
    w, h = 820 * k, 330 * k
    body = rrect(x, base - h, x + w, base - 30 * k, 36 * k)
    _part(cv, body, "#F3F1EA", 4)
    _part(cv, rrect(x, base - h * 0.42, x + w, base - h * 0.3, 0), "#2E86C8", 3)
    for i in range(6):
        win = rrect(x + 40 * k + i * 128 * k, base - h + 36 * k, x + 150 * k + i * 128 * k, base - h + 150 * k, 10 * k)
        _part(cv, win, "#9ED2F2", 3)
    text(cv, "SONNENSCHEIN-REISEN", x + w * 0.5, base - h * 0.47, 34 * k, "#2E86C8", "black")
    for wx in (0.16, 0.82):
        cv.drawCircle(x + w * wx, base - 28 * k, 48 * k, skia.Paint(AntiAlias=True, Color=col("#1E1A1C")))
        cv.drawCircle(x + w * wx, base - 28 * k, 22 * k, skia.Paint(AntiAlias=True, Color=col("#B9B9C2")))


def _lamp(cv, x, base, top, glow=True):
    _part(cv, rrect(x - 9, top, x + 9, base, 4), "#3A3F4A", 3)
    _part(cv, rrect(x - 9, top - 6, x + 80, top + 14, 6), "#3A3F4A", 3)
    if glow:
        g = skia.GradientShader.MakeRadial(skia.Point(x + 70, top + 22), 220, [col("#FFE7A0", 150), col("#FFE7A0", 0)])
        cv.drawCircle(x + 70, top + 22, 220, skia.Paint(AntiAlias=True, Shader=g))
    cv.drawOval(skia.Rect.MakeLTRB(x + 48, top + 10, x + 92, top + 30), skia.Paint(AntiAlias=True, Color=col("#FFF3C4")))


def crowd_looks(n, seed=0):
    """Rentner-Reisegruppe: zufällige, aber feste Looks (für Menschenmengen im Hintergrund)."""
    import random
    r = random.Random(seed)
    tops = ["cardigan", "coat", "suit", "shirt_tie"]
    out = []
    for i in range(n):
        top = r.choice(tops)
        c = dict(id=f"r{i}", skin=r.choice(["#F2C7A8", "#E8B48C", "#D9A47E", "#F0C3A0", "#B9825C"]),
                 hair=r.choice(["bun", "bald", "short", "hat", "slick"]), hair_c=r.choice(["#D2D2DA", "#E9E9E4", "#B8B8C0", "#9A9AA6"]),
                 hat_c=r.choice(["#5B5F66", "#7A5A3A", "#3E5A8A"]), iris="#4A5A6A", top=top,
                 top_c=r.choice(["#7C9A6A", "#A65E5E", "#5E7FA0", "#C9A86A", "#8A6AA6", "#6E737B"]),
                 top2=r.choice(["#F1E6CF", "#E9DCC4", "#7A1F2B", "#2D5BA8"]), pants_c=r.choice(["#4A4A55", "#7A5A48", "#3E4A5A"]),
                 shoe_c="#3A2A22", expr=r.choice(["shocked", "neutral", "worried", "happy"]), glasses=r.random() < 0.4,
                 skirt=r.random() < 0.3, old=True, pose={"r": r.choice(["down", "point", "down", "cheek"])})
        out.append(c)
    return out


def parking(cv, W, H, floor, k=1.0, kind="dusk", bike=None, bus=False, crowd=0, carts=True, seed=0):
    """Kaufhallen-Parkplatz: Himmel, Markt mit Leuchtschrift, Laternen, Wagen, Autos (optional Bus, Menge, Fahrrad)."""
    base = floor - 560 * k                                       # Hauswand-Unterkante
    sky(cv, W, H, base, kind)
    for (x, y, r) in ((0.15, 0.1, 70), (0.8, 0.16, 85)):
        cl = _crown(W * x, H * y, r * k)
        cv.drawPath(cl, skia.Paint(AntiAlias=True, Color=col("#FFD9C8" if kind == "dusk" else "#FFFFFF", 150 if kind == "dusk" else 230)))
    # Markt-Gebäude
    bx0, bx1 = -40, W * 0.86
    hh = 560 * k
    _part(cv, rrect(bx0, base - hh, bx1, base, 0), "#E9E3D6", 4)
    _part(cv, rrect(bx0, base - hh, bx1, base - hh + 130 * k, 0), "#C8322B", 4)
    text(cv, "KAUFHALLE", (bx0 + bx1) / 2, base - hh + 96 * k, 92 * k, "#FFFFFF", "black")
    if kind != "day":
        g = skia.GradientShader.MakeRadial(skia.Point((bx0 + bx1) / 2, base - hh + 65 * k), 520 * k, [col("#FF6A5A", 70), col("#FF6A5A", 0)])
        cv.drawCircle((bx0 + bx1) / 2, base - hh + 65 * k, 520 * k, skia.Paint(AntiAlias=True, Shader=g))
    lit = "#FFE6A0" if kind != "day" else "#9ED2F2"
    for i in range(4):                                              # Schaufenster
        x0 = bx0 + 70 * k + i * 230 * k
        win = rrect(x0, base - hh + 190 * k, x0 + 190 * k, base - 90 * k, 6)
        _part(cv, win, lit, 3.5, 0.93)
        _ln(cv, smooth([(x0 + 95 * k, base - hh + 190 * k), (x0 + 95 * k, base - 90 * k)], closed=False), 3)
    door = rrect(bx1 - 300 * k, base - 330 * k, bx1 - 80 * k, base, 6)
    _part(cv, door, lit, 4, 0.9)
    _ln(cv, smooth([(bx1 - 190 * k, base - 330 * k), (bx1 - 190 * k, base)], closed=False), 4)
    _part(cv, rrect(bx1 - 330 * k, base - 380 * k, bx1 - 50 * k, base - 330 * k, 6), "#3A3F4A", 3)
    text(cv, "EINGANG", bx1 - 190 * k, base - 345 * k, 30 * k, "#FFFFFF", "black")
    _part(cv, rrect(bx1 - 40, base - hh * 0.75, W + 40, base, 0), "#D9D2C2", 4)           # Seitenwand/Lager
    # Asphalt
    ash = skia.GradientShader.MakeLinear([skia.Point(0, base), skia.Point(0, H)], [col("#6A6C74"), col("#4C4E56")])
    cv.drawRect(skia.Rect.MakeLTRB(-10, base, W + 10, H + 10), skia.Paint(Shader=ash))
    _ln(cv, smooth([(-10, base), (W + 10, base)], closed=False), 4)
    _part(cv, rrect(-20, base, W + 20, base + 26 * k, 0), "#B9B2A6", 3)                    # Bordstein
    for i in range(-2, 8):                                                                 # Parkbuchten
        x = i * 260 * k + (seed * 37) % 120
        cv.drawPath(poly([(x, base + 60 * k), (x + 10 * k, base + 60 * k), (x - 240 * k + 10 * k, H + 20), (x - 260 * k, H + 20)]),
                    skia.Paint(AntiAlias=True, Color=col("#F2F2F2", 200)))
    if carts:
        for j in range(4):
            _cart(cv, bx1 - 640 * k + j * 34 * k, base + 10 * k, 0.8 * k)
    _lamp(cv, W * 0.08, base + 40 * k, base - 760 * k, kind != "day")
    _lamp(cv, W * 0.93, base + 40 * k, base - 700 * k, kind != "day")
    if bus:
        _bus(cv, W * 0.18, base + 120 * k, 1.0 * k)
    else:
        _car(cv, W * 0.55, base + 120 * k, 0.9 * k, "#3F74B8")
    if crowd:
        st = STYLES["E"]
        looks = crowd_looks(crowd, seed)
        rows = [(base + 230 * k, 0.5 * k), (base + 300 * k, 0.56 * k)]
        for i, c in enumerate(looks):
            y, sc = rows[i % 2]
            x = W * (0.06 + 0.88 * ((i * 0.618 + 0.13 * (i % 2)) % 1.0))
            cv.save()
            cv.translate(x - CW / 2 * sc, y - 905 * sc)
            cv.scale(sc, sc)
            figure(Painter(cv, st), c, st)
            cv.restore()
    if bike:
        _bike(cv, bike[0], bike[1], k * bike[2] if len(bike) > 2 else k)


def receipt_closeup(cv, W, H, glow=False, flipped=False, seed=0, bgimg=None):
    """Insert: Hand hält den Pfandbon groß ins Bild (Hintergrund verschwommen)."""
    if bgimg is not None:
        cv.drawImage(bgimg, 0, 0, skia.SamplingOptions(), skia.Paint(ImageFilter=skia.ImageFilters.Blur(22, 22)))
        cv.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Color=skia.Color(10, 10, 30, 60)))
    cx, top = W * 0.5, H * 0.2
    bw, bh = W * 0.56, H * 0.5
    skin, sleeve, vest = "#EDC09A", "#8E949C", "#C8322B"
    hx, hy = W * 0.5, top + bh + 40                         # Hand hinter dem Bon (Finger verdeckt), Daumen davor
    arm = capsule(W * 0.6, H + 260, hx + 10, hy + 40, 180)
    _part(cv, arm, sleeve, 6)
    _part(cv, op(arm, rrect(0, H * 0.84, W, H + 400, 0), INTER), vest, 6)
    _part(cv, oval(hx, hy, 150, 128), skin, 6)
    for i in range(4):
        _part(cv, capsule(hx - 90 + i * 60, hy - 40, hx - 80 + i * 58, hy - 170, 30), dark(skin, 0.95), 5)
    cv.save()
    cv.rotate(-5, cx, top + bh / 2)
    p = skia.Path()
    p.moveTo(cx - bw / 2, top)
    n = 12
    for i in range(n):                                            # Zacken oben
        p.lineTo(cx - bw / 2 + bw * (i + 0.5) / n, top - 16)
        p.lineTo(cx - bw / 2 + bw * (i + 1) / n, top)
    p.lineTo(cx + bw / 2, top + bh)
    for i in range(n, 0, -1):
        p.lineTo(cx - bw / 2 + bw * (i - 0.5) / n, top + bh + 16)
        p.lineTo(cx - bw / 2 + bw * (i - 1) / n, top + bh)
    p.close()
    cv.drawPath(moved(p, 14, 18), skia.Paint(AntiAlias=True, Color=skia.Color(0, 0, 0, 90), MaskFilter=blur(14)))
    cv.drawPath(p, skia.Paint(AntiAlias=True, Color=col("#FBF8F0")))
    _ln(cv, p, 5)
    mono = "DejaVu Sans Mono"

    def mt(s, y, size, h="#2A2620", bold=True):
        f = skia.Font(skia.Typeface(mono, skia.FontStyle.Bold() if bold else skia.FontStyle.Normal()), size)
        w = f.measureText(s)
        cv.drawString(s, cx - w / 2, y, f, skia.Paint(AntiAlias=True, Color=col(h)))
    if flipped:
        mt("RÜCKSEITE", top + bh * 0.3, 44, "#8A8478")
        mt("?", top + bh * 0.62, 220, "#C62828")
    else:
        mt("KAUFHALLE", top + 90, 64)
        mt("Filiale 0815", top + 140, 34, "#5A544C", False)
        mt("- - - - - - - - - - - - -", top + 190, 30, "#8A8478", False)
        mt("LEERGUT-BON", top + 260, 52)
        mt("1 x Flasche   0,25", top + 320, 36, "#2A2620", False)
        mt("0,25 €", top + 440, 110)
        for i in range(34):                                        # Strichcode
            x = cx - bw * 0.36 + i * bw * 0.72 / 34
            wbar = 3 + (i * 7 + seed) % 3 * 3
            cv.drawRect(skia.Rect.MakeXYWH(x, top + 490, wbar, 120), skia.Paint(Color=col("#1E1A1C")))
        if glow:
            g = skia.GradientShader.MakeRadial(skia.Point(cx, top + 700), 260, [col("#FF2D2D", 200), col("#FF2D2D", 0)])
            cv.drawCircle(cx, top + 700, 260, skia.Paint(AntiAlias=True, Shader=g))
        mt("Nr. 000 001", top + 720, 62, "#E01E1E" if glow else "#2A2620")
        mt("Gültig bis Ladenschluss", top + 790, 30, "#5A544C", False)
    cv.restore()
    _part(cv, capsule(hx - 120, hy + 10, hx - 140, hy - 110, 46), skin, 6)      # Daumen vorn auf dem Bon


def bon_tracker(cv, x, y, w, amount, items, clock, label="LADENSCHLUSS IN", head="HÖCHSTGEBOT"):
    """Eigener Gebots-Tracker im Kassenbon-Look (Kaufhallen-Universum)."""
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
    text(cv, head, x + w / 2, y + 44, 30, "#C62828", "black")
    _ln(cv, smooth([(x + 20, y + 62), (x + w - 20, y + 62)], closed=False), 2.5, "#9A948A")
    f = skia.Font(skia.Typeface(FONT, skia.FontStyle(900, 5, skia.FontStyle.kUpright_Slant)), 64)
    size = 64 * min(1.0, (w - 36) / max(1.0, f.measureText(amount)))
    text(cv, amount, x + w / 2, y + 100 + size * 0.44, size, "#141014", "black")
    yy = y + 150
    for it in items:
        cv.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x + 22, yy + 4, x + w - 22, yy + 40), 8, 8),
                     skia.Paint(AntiAlias=True, Color=col("#FFD43B")))
        fi = skia.Font(skia.Typeface(FONT, skia.FontStyle(900, 5, skia.FontStyle.kUpright_Slant)), 24)
        si = 24 * min(1.0, (w - 60) / max(1.0, fi.measureText("+ " + it)))
        text(cv, "+ " + it, x + w / 2, yy + 22 + si * 0.42, si, "#141014", "black")
        yy += 46
    _ln(cv, smooth([(x + 20, yy + 14), (x + w - 20, yy + 14)], closed=False), 2.5, "#9A948A")
    text(cv, label, x + w / 2, yy + 50, 22, "#5A544C", "bold")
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


# ------------------------------------------------------------------ Altstadt 1906 (Fakten-Storys)
def _cobble(cv, W, H, top, k, seed=0):
    """Kopfsteinpflaster ab `top` bis unten, leicht perspektivisch."""
    _part(cv, rrect(-20, top, W + 20, H + 20, 0), "#B9AE98", 3, 0.95)
    y, row = top + 14 * k, 0
    while y < H:
        h = (22 + row * 3) * k
        w = (46 + row * 6) * k
        x = -((row * 37 + seed * 13) % int(w))
        while x < W:
            st = rrect(x + 4, y, x + w - 4, y + h, h * 0.45)
            cv.drawPath(st, skia.Paint(AntiAlias=True, Color=col("#CFC4AD")))
            _ln(cv, st, 1.6, dark("#B9AE98", 0.7))
            x += w
        y += h + 6 * k
        row += 1


def _gaslamp(cv, x, base, k):
    _part(cv, rrect(x - 8 * k, base - 330 * k, x + 8 * k, base, 4), "#2F3338", 3)
    _part(cv, rrect(x - 22 * k, base - 22 * k, x + 22 * k, base, 6), "#2F3338", 3)
    head = poly([(x - 30 * k, base - 330 * k), (x + 30 * k, base - 330 * k), (x + 20 * k, base - 400 * k), (x - 20 * k, base - 400 * k)])
    _part(cv, head, "#F6E7B0", 3)
    _part(cv, poly([(x - 38 * k, base - 400 * k), (x + 38 * k, base - 400 * k), (x, base - 430 * k)]), "#2F3338", 3)


def _arch_win(cv, l, t, w, h, glass="#8FB6C9", frame="#F1E6CF"):
    p = op(rrect(l, t + w / 2, l + w, t + h, 0), oval(l + w / 2, t + w / 2, w / 2, w / 2), UNION)
    cv.drawPath(p, skia.Paint(AntiAlias=True, Color=col(frame)))
    inner = op(rrect(l + 7, t + w / 2, l + w - 7, t + h - 7, 0), oval(l + w / 2, t + w / 2, w / 2 - 7, w / 2 - 7), UNION)
    cv.drawPath(inner, skia.Paint(AntiAlias=True, Color=col(glass)))
    _ln(cv, smooth([(l + w / 2, t + 8), (l + w / 2, t + h - 7)], closed=False), 3, frame)
    _ln(cv, p, 3)


def _sign(cv, s, cx, cy, k, bg="#1F3B2E", fg="#F3E2B0", size=46):
    w = (len(s) * size * 0.62 + 50) * k
    plate = rrect(cx - w / 2, cy - size * 0.95 * k, cx + w / 2, cy + size * 0.45 * k, 8)
    _part(cv, plate, bg, 3.5)
    text(cv, s, cx, cy, size * k, fg, "black")


def altstadt(cv, W, H, floor, k=1.0, kind="rathaus", seed=0):
    """Preußische Kleinstadt um 1906: kind = rathaus | gasse | gefaengnis | schloss."""
    sh = skia.GradientShader.MakeLinear([skia.Point(0, 0), skia.Point(0, floor)], [col("#8DB4D6"), col("#F2E4C4")])
    cv.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Shader=sh))
    for (x, y, r) in ((0.12, 0.13, 70), (0.88, 0.2, 58)):
        cv.drawPath(_crown(W * x, H * y, r * k), skia.Paint(AntiAlias=True, Color=col("#FFF8EA", 230)))
    base = floor - 70 * k
    if kind == "rathaus":
        for side, x0 in ((-1, -40), (1, W * 0.8)):            # Nachbarhäuser
            _part(cv, rrect(x0, base - 620 * k, x0 + W * 0.26, base, 0), "#E9D8B4")
            _part(cv, poly([(x0 - 10, base - 620 * k), (x0 + W * 0.13, base - 760 * k), (x0 + W * 0.26 + 10, base - 620 * k)]), "#8E3B2A")
            for wy in (0.25, 0.6):
                _arch_win(cv, x0 + W * 0.07, base - 620 * k + 620 * k * wy, 70 * k, 120 * k)
        l, r = W * 0.17, W * 0.83                               # Backstein-Rathaus
        top = base - 1080 * k
        _part(cv, rrect(l, top, r, base, 0), "#B5523B")
        for yy in range(int(top) + 40, int(base), int(46 * k)):  # Ziegel-Fugen
            _ln(cv, smooth([(l + 4, yy), (r - 4, yy)], closed=False), 1.4, "#93402E")
        steps = 5
        for i in range(steps):                                  # Treppengiebel
            sw = (r - l) / (2 * steps)
            _part(cv, rrect(l + i * sw, top - (i + 1) * 46 * k, r - i * sw, top - i * 46 * k + 2, 0), "#B5523B")
        tx = (l + r) / 2                                        # Turm mit Uhr
        _part(cv, rrect(tx - 85 * k, top - 520 * k, tx + 85 * k, top - 200 * k, 0), "#A8492F")
        _part(cv, poly([(tx - 105 * k, top - 520 * k), (tx, top - 830 * k), (tx + 105 * k, top - 520 * k)]), "#4E6B5E")
        cv.drawCircle(tx, top - 400 * k, 58 * k, skia.Paint(AntiAlias=True, Color=col("#F3E9D2")))
        _ln(cv, oval(tx, top - 400 * k, 58 * k, 58 * k), 3.5)
        _ln(cv, smooth([(tx, top - 400 * k), (tx, top - 440 * k)], closed=False), 4)
        _ln(cv, smooth([(tx, top - 400 * k), (tx + 28 * k, top - 400 * k)], closed=False), 4)
        for row, wy in enumerate((0.12, 0.42)):
            for i in range(5):
                if row == 1 and i == 2:
                    continue
                _arch_win(cv, l + (r - l) * (0.07 + i * 0.185), top + 1080 * k * wy, 78 * k, 170 * k)
        dl, dr = tx - 110 * k, tx + 110 * k                     # Portal
        door = op(rrect(dl, base - 300 * k, dr, base, 0), oval(tx, base - 300 * k, 110 * k, 110 * k), UNION)
        _part(cv, door, "#5A3520", 3.5)
        _ln(cv, smooth([(tx, base - 390 * k), (tx, base)], closed=False), 3)
        _sign(cv, "RATHAUS", tx, top + 1080 * k * 0.40, k, "#1F3B2E", "#F3E2B0", 50)
        _part(cv, rrect(dl - 40 * k, base - 16 * k, dr + 40 * k, base + 10 * k, 0), "#9A9488", 3)
    elif kind == "gefaengnis":
        _part(cv, rrect(-20, base - 760 * k, W + 20, base, 0), "#8F8A82")
        for yy in range(int(base - 760 * k) + 30, int(base), int(60 * k)):
            off = (yy // int(60 * k)) % 2 * 60 * k
            _ln(cv, smooth([(-20, yy), (W + 20, yy)], closed=False), 2, "#6E6A63")
            for xx in range(int(-off), int(W), int(120 * k)):
                _ln(cv, smooth([(xx, yy), (xx, yy + 60 * k)], closed=False), 2, "#6E6A63")
        gl, gr, gt = W * 0.26, W * 0.74, base - 640 * k
        gate = op(rrect(gl, gt + (gr - gl) / 2, gr, base, 0), oval(W / 2, gt + (gr - gl) / 2, (gr - gl) / 2, (gr - gl) / 2), UNION)
        _part(cv, gate, "#3A3430", 4)
        for i in range(1, 9):
            xx = gl + (gr - gl) * i / 9
            _ln(cv, smooth([(xx, gt + 40 * k), (xx, base)], closed=False), 9 * k, "#1E1A1C")
        _sign(cv, "GEFÄNGNIS", W / 2, base - 700 * k, k, "#2A2A30", "#E9E2D0", 46)
        for x in (W * 0.1, W * 0.9):
            _part(cv, rrect(x - 50 * k, base - 520 * k, x + 50 * k, base - 400 * k, 0), "#2A2A30", 3)
            for j in range(1, 4):
                _ln(cv, smooth([(x - 50 * k + j * 25 * k, base - 520 * k), (x - 50 * k + j * 25 * k, base - 400 * k)], closed=False), 5, "#8F8A82")
    elif kind == "schloss":
        _part(cv, rrect(-20, base - 900 * k, W + 20, base, 0), "#F1EBDD")
        _part(cv, poly([(W * 0.25, base - 900 * k), (W * 0.5, base - 1080 * k), (W * 0.75, base - 900 * k)]), "#E5DCC6")
        cv.drawCircle(W * 0.5, base - 960 * k, 44 * k, skia.Paint(AntiAlias=True, Color=col("#D9B34A")))
        _ln(cv, oval(W * 0.5, base - 960 * k, 44 * k, 44 * k), 3)
        for i in range(6):                                       # Säulen
            x = W * (0.12 + i * 0.152)
            _part(cv, rrect(x - 26 * k, base - 820 * k, x + 26 * k, base, 0), "#FBF7EE", 3, 0.9)
        _part(cv, rrect(-20, base - 900 * k, W + 20, base - 820 * k, 0), "#E5DCC6", 3)
        for x in (W * 0.27, W * 0.5, W * 0.73):
            _arch_win(cv, x - 50 * k, base - 640 * k, 100 * k, 220 * k, "#7FA6BD", "#D9B34A")
        _part(cv, rrect(W * 0.3, base - 40 * k, W * 0.7, base + 10 * k, 0), "#8E2F3A", 3)
    else:                                                        # gasse mit Trödelladen
        houses = [("#EAD9B2", "#8E3B2A"), ("#DCC9A5", "#5A5F6E"), ("#F0E2C2", "#7A3324")]
        hw, x, i = 380 * k, -80 * k + (seed * 71) % 120, seed
        while x < W:
            wall, roof = houses[i % 3]
            hh = (680 + (i * 53) % 120) * k
            _part(cv, rrect(x, base - hh, x + hw, base, 0), wall)
            for yy in (0.33, 0.66):                              # Fachwerk-Balken
                _ln(cv, smooth([(x, base - hh * yy), (x + hw, base - hh * yy)], closed=False), 10 * k, "#5A3A26")
            for xx in (0.05, 0.5, 0.95):
                _ln(cv, smooth([(x + hw * xx, base - hh), (x + hw * xx, base)], closed=False), 10 * k, "#5A3A26")
            _ln(cv, smooth([(x + hw * 0.05, base - hh * 0.66), (x + hw * 0.5, base - hh)], closed=False), 9 * k, "#5A3A26")
            _part(cv, poly([(x - 20 * k, base - hh + 4), (x + hw / 2, base - hh - 210 * k), (x + hw + 20 * k, base - hh + 4)]), roof)
            for wx in (0.15, 0.6):
                _part(cv, rrect(x + hw * wx, base - hh * 0.9, x + hw * wx + 90 * k, base - hh * 0.72, 3), "#9DBFD0", 3)
            if i % 3 == 1:                                       # Trödelladen
                _part(cv, rrect(x + hw * 0.1, base - 300 * k, x + hw * 0.9, base, 4), "#3E5A44", 3.5)
                _part(cv, rrect(x + hw * 0.16, base - 270 * k, x + hw * 0.84, base - 80 * k, 4), "#C9DCE2", 3)
                _part(cv, poly([(x, base - 330 * k), (x + hw, base - 330 * k), (x + hw - 20 * k, base - 290 * k), (x + 20 * k, base - 290 * k)]), "#B33A2E")
                _sign(cv, "TRÖDEL", x + hw / 2, base - 360 * k, k, "#3E2A1E", "#F3E2B0", 40)
            x += hw
            i += 1
        _gaslamp(cv, W * 0.08, base + 20 * k, k)
        _gaslamp(cv, W * 0.92, base + 20 * k, k)
    if kind in ("rathaus", "gefaengnis"):
        _gaslamp(cv, W * 0.06, base + 20 * k, k)
        _gaslamp(cv, W * 0.94, base + 20 * k, k)
    _cobble(cv, W, H, base, k, seed)


# ------------------------------------------------------------------ Heist (Bankraub-Fakten-Storys)
def heist(cv, W, H, floor, k=1.0, kind="tresor", seed=0, rauch=False, blaulicht=True):
    """Bankraub-Kulissen: kind = tiefgarage | tunnel | tresor | strasse_nacht."""
    if kind == "tunnel":
        cv.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Color=col("#2A1E16")))
        cx, cy = W / 2, floor - 520 * k
        for i, (rx, c_) in enumerate(((760, "#5A4130"), (600, "#4A3426"), (450, "#3A291D"), (310, "#2C1F16"), (180, "#1E150F"))):
            cv.drawPath(oval(cx, cy, rx * k * 0.62, rx * k * 0.78), skia.Paint(AntiAlias=True, Color=col(c_)))
        for i, s in enumerate((1.0, 0.72, 0.5)):                 # Holzstützen
            hw, hh = 470 * k * s, 600 * k * s
            y0 = cy + hh * 0.55
            for side in (-1, 1):
                _part(cv, rrect(cx + side * hw - 18 * k * s, y0 - hh, cx + side * hw + 18 * k * s, y0, 4), "#8A6236", 3)
            _part(cv, rrect(cx - hw - 30 * k * s, y0 - hh - 30 * k * s, cx + hw + 30 * k * s, y0 - hh + 6, 4), "#9A6E3E", 3)
        _ln(cv, smooth([(cx - 420 * k, cy - 300 * k), (cx - 120 * k, cy - 170 * k), (cx + 30 * k, cy - 80 * k)], closed=False), 3, "#1E1A1C")
        for (x, y) in ((cx - 380 * k, cy - 280 * k), (cx - 220 * k, cy - 205 * k), (cx - 90 * k, cy - 140 * k)):
            g = skia.GradientShader.MakeRadial(skia.Point(x, y + 20), 160 * k, [col("#FFD98A", 120), col("#FFD98A", 0)])
            cv.drawCircle(x, y + 20, 160 * k, skia.Paint(AntiAlias=True, Shader=g))
            cv.drawCircle(x, y + 16, 14 * k, skia.Paint(AntiAlias=True, Color=col("#FFF1C2")))
        _part(cv, rrect(-20, floor - 60 * k, W + 20, H + 20, 0), "#6B4E36", 3, 0.9)
        for i in range(14):                                       # Erdklumpen
            x = (i * 173 + seed * 61) % W
            cv.drawPath(oval(x, floor + 60 * k + (i * 37) % 140, 26 * k, 14 * k), skia.Paint(AntiAlias=True, Color=col("#4E3826")))
        _part(cv, rrect(W * 0.66, floor - 120 * k, W * 0.66 + 150 * k, floor - 10 * k, 10), "#C9C2B2", 3)   # Eimer
        _part(cv, poly([(W * 0.2, floor - 20 * k), (W * 0.25, floor - 260 * k), (W * 0.27, floor - 258 * k), (W * 0.23, floor - 18 * k)]), "#7A5A3A", 2.5)
        _part(cv, poly([(W * 0.18, floor - 10 * k), (W * 0.27, floor - 10 * k), (W * 0.25, floor + 40 * k), (W * 0.2, floor + 40 * k)]), "#9AA3AD", 3)
        return
    if kind == "tresor":
        cv.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Color=col("#C7CDD3")))
        top, bot = 140 * k, floor - 80 * k
        fw, fh = 118 * k, 92 * k
        cols, rows = int(W // fw) + 1, int((bot - top) // fh)
        import random
        rnd = random.Random(seed + 7)
        for r_ in range(rows):
            for c_ in range(cols):
                x, y = c_ * fw + 6, top + r_ * fh
                box = rrect(x, y, x + fw - 10, y + fh - 10, 4)
                if rnd.random() < 0.22:                           # aufgebrochen
                    cv.drawPath(box, skia.Paint(AntiAlias=True, Color=col("#2A2D33")))
                    _ln(cv, box, 2.5)
                    door = poly([(x + fw - 10, y), (x + fw + 22, y + 10), (x + fw + 22, y + fh - 20), (x + fw - 10, y + fh - 10)])
                    _part(cv, door, "#A9B1BA", 2.5)
                else:
                    _part(cv, box, "#B3BBC4", 2.5, 0.9)
                    cv.drawCircle(x + fw * 0.75, y + fh * 0.5, 9 * k, skia.Paint(AntiAlias=True, Color=col("#6E7782")))
                    _part(cv, rrect(x + 14 * k, y + fh * 0.36, x + 52 * k, y + fh * 0.6, 3), "#E9ECEF", 1.8)
        _part(cv, rrect(-20, bot, W + 20, H + 20, 0), "#8C949C", 3, 0.92)
        hole = oval(W * 0.5, bot + 120 * k, 230 * k, 70 * k)      # Loch im Boden
        cv.drawPath(hole, skia.Paint(AntiAlias=True, Color=col("#120D0A")))
        _ln(cv, hole, 4)
        for a in range(10):
            import math as _m
            ang = a / 10 * 2 * _m.pi
            x1, y1 = W * 0.5 + _m.cos(ang) * 235 * k, bot + 120 * k + _m.sin(ang) * 74 * k
            x2, y2 = W * 0.5 + _m.cos(ang) * 300 * k, bot + 120 * k + _m.sin(ang) * 100 * k
            _ln(cv, smooth([(x1, y1), (x2, y2)], closed=False), 3)
        for i in range(9):
            x = (i * 151 + seed * 41) % W
            cv.drawPath(oval(x, bot + 260 * k + (i * 29) % 100, 30 * k, 10 * k), skia.Paint(AntiAlias=True, Color=col("#6A5A4A")))
        if rauch:                                                  # Rauch aus dem Loch
            for i in range(9):
                cx_, cy_ = W * (0.3 + 0.05 * i + ((i * 37) % 11) / 100), bot - 120 * k - i * 150 * k
                r_ = (120 + i * 26) * k
                cv.drawPath(_crown(cx_, cy_, r_), skia.Paint(AntiAlias=True, Color=col("#4A4A50", 150 - i * 10)))
            g = skia.GradientShader.MakeRadial(skia.Point(W * 0.5, bot + 100 * k), 420 * k, [col("#FF8A2A", 170), col("#FF8A2A", 0)])
            cv.drawCircle(W * 0.5, bot + 100 * k, 420 * k, skia.Paint(AntiAlias=True, Shader=g))
        return
    if kind == "tiefgarage":
        cv.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Color=col("#8E959C")))
        ceil = 520 * k
        _part(cv, rrect(-20, -20, W + 20, ceil, 0), "#6E757C", 3)
        for x in (W * 0.22, W * 0.62):                           # Neonröhren
            g = skia.GradientShader.MakeRadial(skia.Point(x + 90 * k, ceil + 20), 380 * k, [col("#E9FFF4", 110), col("#E9FFF4", 0)])
            cv.drawCircle(x + 90 * k, ceil + 20, 380 * k, skia.Paint(AntiAlias=True, Shader=g))
            _part(cv, rrect(x, ceil - 6, x + 180 * k, ceil + 18 * k, 8), "#F4FFF9", 2.5)
        for x in (W * 0.05, W * 0.92):                           # Säulen
            _part(cv, rrect(x - 50 * k, ceil, x + 50 * k, floor, 0), "#A7ADB3", 3)
            for j in range(6):
                y = ceil + 60 * k + j * 140 * k
                cv.drawPath(poly([(x - 50 * k, y), (x + 50 * k, y - 40 * k), (x + 50 * k, y), (x - 50 * k, y + 40 * k)]),
                            skia.Paint(AntiAlias=True, Color=col("#E8C33A")))
        _sign(cv, "P  -1", W * 0.5, ceil + 160 * k, k, "#2E6DA4", "#FFFFFF", 56)
        _part(cv, rrect(-20, floor - 60 * k, W + 20, H + 20, 0), "#5E6369", 3, 0.95)
        for x in range(0, int(W), int(330 * k)):
            _ln(cv, smooth([(x + 40 * k, floor - 50 * k), (x - 120 * k, H)], closed=False), 7 * k, "#F2F2EE")
        _car(cv, W * 0.52, floor - 70 * k, 0.95 * k, "#3B3F46")
        return
    # strasse_nacht: Bankfassade bei Nacht, Blaulicht
    sky(cv, W, H, floor, "night")
    for i in range(30):
        cv.drawCircle((i * 197 + seed * 31) % W, (i * 89) % int(floor * 0.4), 2.2, skia.Paint(AntiAlias=True, Color=col("#F2F4FF", 200)))
    base = floor - 70 * k
    _part(cv, rrect(W * 0.08, base - 1000 * k, W * 0.92, base, 0), "#5B6173")
    for r_ in range(3):
        for c_ in range(4):
            x, y = W * 0.13 + c_ * W * 0.2, base - 920 * k + r_ * 230 * k
            lit = (r_ * 4 + c_ + seed) % 5 == 0
            _part(cv, rrect(x, y, x + 140 * k, y + 150 * k, 4), "#F6D98A" if lit else "#2C3247", 3)
    _sign(cv, "BANK", W * 0.5, base - 270 * k, k, "#1E2333", "#E9ECF5", 60)
    _part(cv, rrect(W * 0.38, base - 230 * k, W * 0.62, base, 6), "#2C3247", 3.5)
    _part(cv, rrect(-20, base, W + 20, floor + 95 * k, 0), "#4A4E58", 3)
    _part(cv, rrect(-20, floor + 95 * k, W + 20, H + 20, 0), "#2E3038", 3, 0.95)
    for x, c_ in (((W * 0.15, "#3D7BFF"), (W * 0.85, "#3D7BFF")) if blaulicht else ()):
        g = skia.GradientShader.MakeRadial(skia.Point(x, floor - 300 * k), 420 * k, [col(c_, 120), col(c_, 0)])
        cv.drawCircle(x, floor - 300 * k, 420 * k, skia.Paint(AntiAlias=True, Shader=g))
    _lamp(cv, W * 0.04, base, base - 520 * k)


# ------------------------------------------------------------------ Bäckerei (POV-Serie „Darf's noch was sein?“)
def _broetchen(cv, x, y, k, kind=0):
    """Gebäck in der Vitrine/im Korb: 0 Brötchen, 1 Brezel, 2 Croissant, 3 Kuchenstück, 4 Laib."""
    if kind == 0:
        b = oval(x, y, 46 * k, 30 * k)
        _part(cv, b, "#D99A4E", 2.5, 0.8)
        _ln(cv, smooth([(x - 20 * k, y - 4 * k), (x + 22 * k, y - 10 * k)], closed=False), 2.5, "#F4D7A0")
    elif kind == 1:
        P = skia.Path()
        P.addCircle(x - 20 * k, y + 4 * k, 22 * k); P.addCircle(x + 20 * k, y + 4 * k, 22 * k)
        ring = op(op(oval(x - 20 * k, y + 4 * k, 30 * k, 26 * k), oval(x + 20 * k, y + 4 * k, 30 * k, 26 * k), UNION), P, DIFF)
        ring = op(ring, oval(x, y - 26 * k, 30 * k, 12 * k), UNION)
        _part(cv, ring, "#9A5A26", 2.5, 0.78)
        for i in range(5):
            cv.drawCircle(x - 30 * k + i * 15 * k, y - 22 * k + (i % 2) * 6 * k, 2.6 * k, skia.Paint(AntiAlias=True, Color=col("#FFFFFF")))
    elif kind == 2:
        cr = smooth([(x - 58 * k, y + 14 * k), (x - 30 * k, y - 22 * k), (x, y - 30 * k), (x + 30 * k, y - 22 * k), (x + 58 * k, y + 14 * k), (x, y + 6 * k)])
        _part(cv, cr, "#E3A448", 2.5, 0.8)
        for dx in (-26, 0, 26):
            _ln(cv, smooth([(x + dx * k, y - 26 * k), (x + dx * 1.2 * k, y + 6 * k)], closed=False), 2.2, "#A8662A")
    elif kind == 3:
        sl = poly([(x - 50 * k, y + 22 * k), (x + 50 * k, y + 22 * k), (x + 50 * k, y - 20 * k), (x - 50 * k, y - 34 * k)])
        _part(cv, sl, "#F3E1B8", 2.5, 0.85)
        _part(cv, poly([(x - 50 * k, y - 34 * k), (x + 50 * k, y - 20 * k), (x + 50 * k, y - 6 * k), (x - 50 * k, y - 20 * k)]), "#D8354A", 2.2)
        cv.drawCircle(x + 10 * k, y - 34 * k, 9 * k, skia.Paint(AntiAlias=True, Color=col("#C8203A")))
    else:
        lb = oval(x, y, 78 * k, 40 * k)
        _part(cv, lb, "#B9733A", 2.8, 0.78)
        for dx in (-34, -6, 22):
            _ln(cv, smooth([(x + dx * k, y - 24 * k), (x + (dx + 18) * k, y + 18 * k)], closed=False), 3, "#E7C48A")


def baeckerei(cv, W, H, floor, k=1.0, name="BÄCKEREI KURT", price="BRÖTCHEN 0,45 €", seed=0):
    """Hintergrund: warmer Verkaufsraum hinter der Theke – Fliesenwand, Brotregal mit Körben, Schild, Kreidetafel,
    Ladentür mit Glöckchen rechts, Hängelampen. Die Theke/Vitrine kommt als Vordergrund (baeckerei_fg)."""
    cv.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Color=col("#F3E4C6")))
    tile = 86 * k                                                    # Fliesen (Metro-Fliesen, creme)
    for r_ in range(int(H / (tile * 0.5)) + 1):
        y = r_ * tile * 0.5
        off = (r_ % 2) * tile * 0.5
        for c_ in range(-1, int(W / tile) + 2):
            x = c_ * tile + off
            t_ = rrect(x + 3, y + 3, x + tile - 3, y + tile * 0.5 - 3, 6)
            cv.drawPath(t_, skia.Paint(AntiAlias=True, Color=col("#F8EEDA")))
            _ln(cv, t_, 1.4, "#E2CFA8")
    _part(cv, rrect(-20, 150 * k, W + 20, 330 * k, 0), "#7A4A2A", 3.5, 0.85)       # Holzbalken mit Schild
    _sign(cv, name, W * 0.42, 280 * k, k, "#2F5B3A", "#F6E7B8", 70)
    for x in (W * 0.18, W * 0.62):                                    # Hängelampen
        _ln(cv, smooth([(x, 330 * k), (x, 470 * k)], closed=False), 3)
        g = skia.GradientShader.MakeRadial(skia.Point(x, 540 * k), 420 * k, [col("#FFD98A", 120), col("#FFD98A", 0)])
        cv.drawCircle(x, 540 * k, 420 * k, skia.Paint(AntiAlias=True, Shader=g))
        _part(cv, poly([(x - 70 * k, 540 * k), (x + 70 * k, 540 * k), (x + 28 * k, 470 * k), (x - 28 * k, 470 * k)]), "#2F5B3A", 3)
        cv.drawPath(oval(x, 548 * k, 34 * k, 12 * k), skia.Paint(AntiAlias=True, Color=col("#FFF4C8")))
    # Brotregal (Holz) mit drei Böden, Körbe mit Laiben und Brötchen
    sl, sr = W * 0.06, W * 0.74
    top, bot = 610 * k, floor - 240 * k
    _part(cv, rrect(sl, top, sr, bot, 6), "#8C5A32", 3.5, 0.82)
    cv.drawPath(rrect(sl + 22 * k, top + 22 * k, sr - 22 * k, bot - 10 * k, 4), skia.Paint(AntiAlias=True, Color=col("#5E3A20")))
    rows = 3
    rh = (bot - top - 30 * k) / rows
    for r_ in range(rows):
        by = top + 22 * k + (r_ + 1) * rh
        _part(cv, rrect(sl + 10 * k, by - 18 * k, sr - 10 * k, by + 6 * k, 3), "#A86E3E", 2.8)
        nb = 3
        bw = (sr - sl - 80 * k) / nb
        for b_ in range(nb):
            bx = sl + 40 * k + b_ * bw + bw / 2
            basket = poly([(bx - bw * 0.42, by - 120 * k), (bx + bw * 0.42, by - 120 * k), (bx + bw * 0.36, by - 18 * k), (bx - bw * 0.36, by - 18 * k)])
            kind = (r_ * 3 + b_ + seed) % 5
            if kind == 3:
                kind = 0
            for j in range(3):                                       # Gebäck ragt aus dem Korb
                _broetchen(cv, bx - bw * 0.22 + j * bw * 0.22, by - 128 * k - (j % 2) * 16 * k, 0.9 * k, kind)
            _part(cv, basket, "#C8924E", 2.8, 0.82)
            for i in range(4):
                yy = by - 105 * k + i * 24 * k
                _ln(cv, smooth([(bx - bw * 0.4, yy), (bx + bw * 0.4, yy)], closed=False), 2, "#9A6A34")
    # Kreidetafel links oben am Regal
    bx0, by0 = W * 0.07, 380 * k
    _part(cv, rrect(bx0, by0, bx0 + 330 * k, by0 + 200 * k, 10), "#8C5A32", 3.5)
    cv.drawPath(rrect(bx0 + 16 * k, by0 + 16 * k, bx0 + 314 * k, by0 + 184 * k, 6), skia.Paint(AntiAlias=True, Color=col("#2C3330")))
    words = price.split(" ", 1)
    text(cv, words[0], bx0 + 165 * k, by0 + 88 * k, 46 * k, "#F4F1E6", "black")
    if len(words) > 1:
        text(cv, words[1], bx0 + 165 * k, by0 + 152 * k, 54 * k, "#F6D35A", "black")
    # Ladentür rechts (Glas, Glöckchen)
    dl, dr = W * 0.78, W * 0.98
    dtop = 520 * k
    _part(cv, rrect(dl, dtop, dr, floor + 40 * k, 6), "#2F5B3A", 3.5, 0.82)
    glass = rrect(dl + 26 * k, dtop + 30 * k, dr - 26 * k, floor - 300 * k, 4)
    sh = skia.GradientShader.MakeLinear([skia.Point(dl, dtop), skia.Point(dr, floor)], [col("#BFE3F4"), col("#8FC2DE")])
    cv.drawPath(glass, skia.Paint(AntiAlias=True, Shader=sh))
    cv.drawPath(op(glass, moved(glass, 26 * k, 26 * k), DIFF), skia.Paint(AntiAlias=True, Color=col("#E6F6FF", 200)))
    _ln(cv, glass, 3)
    text(cv, "OFFEN", (dl + dr) / 2, dtop + 160 * k, 34 * k, "#C8203A", "black")
    _part(cv, rrect(dl + 30 * k, floor - 250 * k, dl + 70 * k, floor - 150 * k, 8), "#D9B24A", 2.5)   # Griff
    bx_ = (dl + dr) / 2                                              # Glöckchen über der Tür
    _ln(cv, smooth([(bx_, dtop - 70 * k), (bx_, dtop - 30 * k)], closed=False), 3)
    _part(cv, smooth([(bx_ - 26 * k, dtop + 6 * k), (bx_ - 18 * k, dtop - 32 * k), (bx_, dtop - 40 * k), (bx_ + 18 * k, dtop - 32 * k), (bx_ + 26 * k, dtop + 6 * k)]), "#E6BE3A", 3)
    cv.drawCircle(bx_, dtop + 10 * k, 7 * k, skia.Paint(AntiAlias=True, Color=col("#9A7A1A")))
    _part(cv, rrect(-20, floor - 240 * k, W + 20, H + 20, 0), "#B98A5A", 3, 0.9)     # Boden hinter der Theke (Holz)
    for i in range(8):
        y = floor - 200 * k + i * 70 * k
        _ln(cv, smooth([(-20, y), (W + 20, y)], closed=False), 2, "#9A6E44")


def baeckerei_fg(cv, W, H, top, k=1.0, seed=0):
    """Vordergrund: Theke mit Glasvitrine (Oberkante bei `top`), Gebäck auf Tabletts, Holzsockel."""
    vb = top + 330 * k                                                # Unterkante Glas = Oberkante Sockel
    _part(cv, rrect(-30, vb, W + 30, H + 30, 0), "#8C5A32", 4, 0.82)   # Holzsockel
    for x in range(0, int(W) + 1, int(200 * k)):
        cv.drawPath(rrect(x + 16 * k, vb + 40 * k, x + 184 * k, H, 6), skia.Paint(AntiAlias=True, Color=col("#7A4C2A")))
        _ln(cv, rrect(x + 16 * k, vb + 40 * k, x + 184 * k, H, 6), 2.5, "#5E3A20")
    _part(cv, rrect(-30, vb - 18 * k, W + 30, vb + 22 * k, 4), "#C9C2B2", 3)  # Ablage
    # Glasscheibe (halbtransparent, Figuren dahinter bleiben sichtbar)
    glass = rrect(-30, top, W + 30, vb - 18 * k, 0)
    cv.drawPath(glass, skia.Paint(AntiAlias=True, Color=col("#DFF2F8", 95)))
    for (x0, w0) in ((0.08, 0.06), (0.45, 0.03), (0.7, 0.05)):        # Spiegelungen
        cv.drawPath(poly([(W * x0, top), (W * (x0 + w0), top), (W * (x0 + w0) - 120 * k, vb - 18 * k), (W * x0 - 120 * k, vb - 18 * k)]),
                    skia.Paint(AntiAlias=True, Color=col("#FFFFFF", 70)))
    # Tabletts mit Gebäck in der Vitrine
    for row, (ty, kinds) in enumerate(((top + 150 * k, (1, 0, 2, 1, 0, 2, 1)), (top + 280 * k, (3, 0, 3, 2, 0, 3, 0)))):
        _part(cv, rrect(-30, ty, W + 30, ty + 16 * k, 3), "#B8BEC4", 2.5)
        n = len(kinds)
        for i, kd in enumerate(kinds):
            x = (i + 0.5 + (row * 0.35)) * W / n
            _broetchen(cv, x, ty - 30 * k, 1.05 * k, kd)
            if i % 2 == 0:
                _part(cv, rrect(x - 38 * k, ty - 92 * k, x + 38 * k, ty - 62 * k, 4), "#FFFFFF", 2)
                text(cv, ("0,45", "1,20", "1,60", "2,90", "0,45", "2,90", "1,20")[(i + row) % 7], x, ty - 68 * k, 22 * k, "#1A1420", "black")
    _part(cv, rrect(-30, top - 22 * k, W + 30, top + 4 * k, 4), "#E9E4D8", 3)  # Glaskante oben
    _ln(cv, glass, 3)
