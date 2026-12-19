"""Frame-Renderer für POV-Storys (wird von render/encode.py parallel aufgerufen, renderer="story").

Ebenen pro Frame: Kulisse (hinten) → Figuren → Kulisse (vorne) → Display → Kamera (Zoom/Wackeln/Shake)
→ POV-Hand → Konfetti → Untertitel → Titel/Teil-Chip → Umfrage am Ende.
"""
from __future__ import annotations

import json
import math
import random
from typing import Dict, List, Optional

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

from ..render.text import font
from . import cartoon as C

W, H = C.W, C.H


# TikTok-Sicherheitszone: rechts liegen ab ~85 % Breite Profilbild/Herz/Teilen → Text in x 100…920
SAFE_W = 820
SAFE_CX = 510


def ease(x: float) -> float:
    x = min(1.0, max(0.0, x))
    return 1 - (1 - x) ** 3


def back(x: float) -> float:
    x = min(1.0, max(0.0, x))
    c1 = 1.70158
    return 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2


class StoryRenderer:
    def __init__(self, plan: Dict):
        self.p = plan
        self.fps = plan["fps"]
        self.chars = plan["characters"]
        self._sets: Dict[str, tuple] = {}
        self._sprites: Dict[tuple, Image.Image] = {}
        self._screens: Dict[tuple, Image.Image] = {}
        self._text: Dict[tuple, Image.Image] = {}
        self._poll_base: Optional[Image.Image] = None
        self.style = plan.get("style")
        self._illus = None
        if self.style == "E":
            from . import illus
            self._illus = illus
        elif self.style == "R":                               # Klötzchen-3D (Blender-Körper + 2D-Gesicht)
            from . import blocky
            self._illus = blocky
            blocky.prepare(plan)

    # ------------------------------------------------------------ Caches
    def set_layers(self, shot):
        key = shot["set"] + json.dumps(shot.get("set_args", {}), sort_keys=True)
        if key not in self._sets:
            if self._illus and shot["set"] in self._illus.SETS:
                self._sets[key] = self._illus.SETS[shot["set"]](**shot.get("set_args", {}))
            else:
                self._sets[key] = C.SETS[shot["set"]](**shot.get("set_args", {}))
        return self._sets[key]

    def sprite_e(self, cid: str, c: Dict, expr: str, talk: bool, blink: bool, step: int, k: float):
        """Stil-E-Figur (skia, vektorbasiert – direkt in der Zielgröße gezeichnet)."""
        pose = c.get("pose")
        key = ("E", cid, expr, talk, blink, step, round(k, 3), bool(c.get("flip")), bool(c.get("back")),
               json.dumps(pose, sort_keys=True), c.get("prop"), json.dumps(c.get("extra", {}), sort_keys=True))
        if key not in self._sprites:
            if len(self._sprites) > 300:
                self._sprites.clear()
            fig = self.chars[cid].get("figure", {})
            self._sprites[key] = self._illus.sprite(fig, cid, k, expr, talk, blink, step, bool(c.get("back")), pose,
                                                    c.get("prop"), bool(c.get("flip")), c.get("extra"))
        return self._sprites[key]

    def sprite(self, cid: str, expr: str, mouth: str, blink: bool, step: int, scale: float, flip: bool):
        sc = round(scale, 3)
        key = (cid, expr, mouth, blink, step, sc, flip)
        if key not in self._sprites:
            base_key = (cid, expr, mouth, blink, step, None, False)
            if base_key not in self._sprites:
                self._sprites[base_key] = C.draw_character(self.chars[cid].get("look", {}), expr, mouth, blink, step)
            im = self._sprites[base_key]
            im = im.resize((max(1, int(C.CW * sc)), max(1, int(C.CH * sc))), Image.BILINEAR)
            if flip:
                im = im.transpose(Image.FLIP_LEFT_RIGHT)
            if len(self._sprites) > 400:
                self._sprites = {k: v for k, v in self._sprites.items() if k[5] is None}
            self._sprites[key] = im
        return self._sprites[key]

    def text_img(self, s: str, size: int, color, stroke: int, weight="black") -> Image.Image:
        key = (s, size, tuple(color), stroke, weight)
        if key not in self._text:
            f = font(weight, size)
            l, t, r, b = f.getbbox(s, stroke_width=stroke)
            im = Image.new("RGBA", (r - l + 16, b - t + 24), (0, 0, 0, 0))
            d = ImageDraw.Draw(im)
            d.text((8 - l, 16 - t), s, font=f, fill=(0, 0, 0, 150), stroke_width=stroke, stroke_fill=(0, 0, 0, 150))
            im = im.filter(ImageFilter.GaussianBlur(3))
            d = ImageDraw.Draw(im)
            d.text((8 - l, 8 - t), s, font=f, fill=tuple(color), stroke_width=stroke, stroke_fill=(16, 14, 20))
            if len(self._text) > 300:
                self._text.clear()
            self._text[key] = im
        return self._text[key]

    def word_img(self, s: str, size: int, color, stroke: int, alpha: int = 255) -> Image.Image:
        """Ein Wort mit fester Grundlinie (für Karaoke-Untertitel, alle Wörter gleich hoch)."""
        key = ("w", s, size, tuple(color), stroke, alpha)
        if key not in self._text:
            f = font("black", size)
            asc, desc = f.getmetrics()
            w = int(f.getlength(s)) + 2 * stroke + 16
            h = asc + desc + 2 * stroke + 24
            base = 8 + stroke + asc
            im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            d = ImageDraw.Draw(im)
            d.text((8 + stroke, base + 8), s, font=f, anchor="ls", fill=(0, 0, 0, int(150 * alpha / 255)),
                   stroke_width=stroke, stroke_fill=(0, 0, 0, int(150 * alpha / 255)))
            im = im.filter(ImageFilter.GaussianBlur(3))
            d = ImageDraw.Draw(im)
            d.text((8 + stroke, base), s, font=f, anchor="ls", fill=tuple(color[:3]) + (alpha,),
                   stroke_width=stroke, stroke_fill=(16, 14, 20, alpha))
            if len(self._text) > 300:
                self._text.clear()
            self._text[key] = im
        return self._text[key]

    @staticmethod
    def _norm(w: str) -> str:
        return "".join(ch for ch in w.lower() if ch.isalnum() or ch in "€.,")

    def karaoke(self, frame: Image.Image, ch, col, t: float, cy_rel: float = 0.63, keys=()) -> None:
        """Wort-für-Wort (Skill caption-animation): gesprochenes Wort ploppt auf, kommende Wörter blass."""
        size, stroke = 92, 10
        words = ch["words"]
        if self.p.get("caption_upper"):
            words = [(w.upper(), a, b) for w, a, b in words]
        keyset = {self._norm(k) for k in keys}
        act = max((i for i, (_, a, _b) in enumerate(words) if a <= t), default=0)
        # Kommende Wörter: voll deckend (Lesbarkeit vor Stil), aber entsättigt statt transparent
        bright = sum(col[:3]) / 3 > 225
        upcoming = (165, 165, 172, 255) if bright else tuple(int(c * 0.45 + 232 * 0.55) for c in col[:3]) + (255,)
        ims, scales = [], []
        hl = (255, 212, 0, 255)
        hl_up = (232, 210, 120, 255)
        for i, (w, a, _b) in enumerate(words):
            key = self._norm(w).strip(".,")
            if key and key in keyset:
                im = self.word_img(w, size, hl if i <= act else hl_up, stroke)
            else:
                im = self.word_img(w, size, col if i <= act else upcoming, stroke)
            k = 1.0
            if i == act:
                k = 1.0 + 0.12 * back(min(1.0, (t - a) / 0.12)) if t >= a else 1.0
            ims.append(im)
            scales.append(k)
        # Großbuchstaben sind breiter und das aktive Wort wächst um 12 % → sonst kleben Wörter aneinander
        gap = int(size * (0.36 if self.p.get("caption_upper") else 0.22))
        # Platz für das wachsende aktive Wort mit einrechnen (Slot × k), sonst überlappt es bei engem Fit
        total = sum((im.width - 16) * k for im, k in zip(ims, scales)) + 16 + gap * (len(ims) - 1)
        fit = min(1.0, SAFE_W / max(1, total))
        cy = int(H * cy_rel)
        x = SAFE_CX - total * fit / 2
        pop = 0.82 + 0.18 * back((t - ch["start"]) / 0.12)
        for im, k in zip(ims, scales):
            f = fit * k * (pop if pop < 1 else 1)
            wim = im if f == 1 else im.resize((max(1, int(im.width * f)), max(1, int(im.height * f))), Image.BILINEAR)
            slot = (im.width - 16) * fit * k
            frame.alpha_composite(wim, (int(x + slot / 2 - wim.width / 2 + 8 * fit), int(cy - wim.height / 2)))
            x += slot + gap * fit

    # ------------------------------------------------------------ Hilfen
    def shot_at(self, t: float):
        shots = self.p["shots"]
        if t < shots[0]["start"]:              # Vorlauf: erstes Bild gehört zum ersten Shot, nicht zum letzten
            return shots[0]
        for s in shots:
            if s["start"] <= t < s["end"]:
                return s
        return shots[-1]

    def blink(self, cid: str, t: float) -> bool:
        off = (sum(map(ord, cid)) % 17) / 7.0
        period = 3.1 + (sum(map(ord, cid)) % 5) * 0.37
        return ((t + off) % period) < 0.12

    def expr_at(self, shot, cid: str, t: float, default: str) -> str:
        e = default
        for ln in shot["lines"]:
            if ln["start"] - 0.05 <= t and cid in ln.get("expr", {}):
                e = ln["expr"][cid]
        return e

    def talking(self, shot, cid: str, t: float) -> bool:
        for ln in shot["lines"]:
            if (ln["who"] == cid or ln.get("lip") == cid) and ln["start"] <= t < ln["end"]:
                i = int((t - ln["start"]) * self.fps)
                m = ln["talk"]
                return i < len(m) and m[i] == "1"
        return False

    # ------------------------------------------------------------ Welt
    def world(self, shot, t: float) -> Image.Image:
        lt = t - shot["start"]
        sa = shot.get("set_args", {})
        if sa.get("klingelt_ab") is not None and lt >= float(sa["klingelt_ab"]) and self._illus is not None \
                and hasattr(self._illus, "ringing_args"):        # Kulisse wechselt mitten im Shot (Wecker klingelt los)
            bg, fg, meta = self.set_layers({**shot, "set_args": self._illus.ringing_args(sa)})
        else:
            bg, fg, meta = self.set_layers(shot)
        im = bg.copy()
        dur = max(0.01, shot["end"] - shot["start"])
        if meta.get("anim"):                               # animierte Sprite-Ebene der Kulisse (z. B. Portal)
            self._draw_anim(im, meta["anim"], lt)
        if meta.get("screen_behind"):                      # Anzeige an der Rückwand: hinter den Figuren
            self._draw_screen(im, meta, shot, lt)
        cast = sorted(shot.get("cast", []), key=lambda c: -c.get("z", 1.0) if "z" in c or "z_from" in c else 0)
        for c in cast:
            cid = c["id"]
            for ln in shot["lines"]:                      # Änderungen ab einer Zeile (Pose, Requisite, Rückansicht …)
                ch_ = (ln.get("change") or {}).get(cid)
                if ch_ and ln["start"] - 0.05 <= t:
                    c = {**c, **ch_}
            u = ease(lt / dur) if c.get("walk") else 0.0
            walking = bool(c.get("walk")) and lt < dur * 0.98
            if "z_from" in c or "z" in c:                     # Perspektive (Gang)
                vx, vy, f = meta["persp"]
                z = c.get("z_from", c.get("z", 2)) + (c.get("z_to", c.get("z", 2)) - c.get("z_from", c.get("z", 2))) * u
                X = c.get("X", 0.0)
                fx, fy = vx + X * f / z, vy + meta["floor"] * f / z
                scale = 0.586 / z * c.get("size", 1.0)
            else:
                d = meta.get("cast_default", {"x": 0.5, "y": 1900, "scale": 0.7})
                x1 = c.get("x", d["x"])
                x0 = c.get("x_from", x1)
                fx = (x0 + (x1 - x0) * u) * C.SW
                fy = c.get("y", d["y"])
                scale = c.get("scale", d["scale"])
            if self._illus:
                run = bool(c.get("run"))
                step = (int(lt * (9 if run else 5)) % 2) + 1 if walking else 0
                bob = (abs(math.sin(lt * math.pi * (4.5 if run else 2.5))) * (26 if run else 12) * scale if walking
                       else math.sin(lt * 1.8 + len(cid)) * 3 * scale)
                talk = self.talking(shot, cid, t)
                expr = self.expr_at(shot, cid, t, c.get("expr", "neutral"))
                sp = self.sprite_e(cid, c, expr, talk, self.blink(cid, t) and not c.get("back"), step, scale)
                x = int(fx - sp.width / 2)
                y = int(fy - self._illus.FOOT * scale - bob)
                self._paste(im, sp, x, y)
                continue
            step = int(lt * 4) % 3 if walking else 0
            bob = abs(math.sin(lt * math.pi * 4)) * 14 * scale if walking else math.sin(lt * 2.2 + len(cid)) * 4 * scale
            mouth = "open" if self.talking(shot, cid, t) else "closed"
            expr = self.expr_at(shot, cid, t, c.get("expr", "neutral"))
            sp = self.sprite(cid, expr, mouth, self.blink(cid, t), step, scale, bool(c.get("flip")))
            x = int(fx - sp.width / 2)
            y = int(fy - 1960 * scale - bob)
            src = (max(0, -x), max(0, -y))
            crop_w, crop_h = min(sp.width - src[0], C.SW - max(0, x)), min(sp.height - src[1], C.SH - max(0, y))
            if crop_w > 0 and crop_h > 0:
                im.alpha_composite(sp.crop((src[0], src[1], src[0] + crop_w, src[1] + crop_h)), (max(0, x), max(0, y)))
        im.alpha_composite(fg)
        if not meta.get("screen_behind"):
            self._draw_screen(im, meta, shot, lt)
        return im

    @staticmethod
    def _paste(im, sp, x, y):
        src = (max(0, -x), max(0, -y))
        cw_, ch_ = min(sp.width - src[0], C.SW - max(0, x)), min(sp.height - src[1], C.SH - max(0, y))
        if cw_ > 0 and ch_ > 0:
            im.alpha_composite(sp.crop((src[0], src[1], src[0] + cw_, src[1] + ch_)), (max(0, x), max(0, y)))

    def _draw_anim(self, im, a, lt):
        """Spielt ein Sprite-Sheet (Aseprite-Raster) in einer Schleife ab, pixelig hochskaliert (NEAREST)."""
        k = int(lt * a["fps"]) % a["frames"]
        key = ("anim", a["sheet"], k, a["scale"])
        if key not in self._screens:
            if ("sheet", a["sheet"]) not in self._screens:
                from ..config import resolve
                self._screens[("sheet", a["sheet"])] = Image.open(resolve(a["sheet"])).convert("RGBA")
            sheet = self._screens[("sheet", a["sheet"])]
            fw, fh = a["frame"]
            ox, oy = (k % a["cols"]) * fw, (k // a["cols"]) * fh
            x0, y0, x1, y1 = a["src"]
            fr = sheet.crop((ox + x0, oy + y0, ox + x1, oy + y1))
            s = a["scale"]
            self._screens[key] = fr.resize((max(1, int((x1 - x0) * s)), max(1, int((y1 - y0) * s))), Image.NEAREST)
        fr = self._screens[key]
        cx, cy = a["center"]
        x0, y0 = a["src"][:2]
        px, py = a["at"]
        im.alpha_composite(fr, (int(px - (cx - x0) * a["scale"]), int(py - (cy - y0) * a["scale"])))
        if a.get("over") is not None:
            im.alpha_composite(a["over"])

    def _draw_screen(self, im, meta, shot, lt):
        if "screen" in meta and shot.get("screen"):
            st = None
            for s in shot["screen"]:
                if lt >= s.get("at", 0):
                    st = s
            if st:
                x0, y0, x1, y1 = meta["screen"]
                on = int(lt * 6) % 2 == 0
                key = (st["text"], bool(st.get("flash")), on, x1 - x0, y1 - y0)
                if key not in self._screens:
                    sty = meta.get("screen_style", {})
                    self._screens[key] = C.draw_screen((int(x1 - x0), int(y1 - y0)), st["text"], bool(st.get("flash")),
                                                       on, sty.get("color", "#7CFFB2"), sty.get("bg", (22, 64, 44)))
                im.alpha_composite(self._screens[key], (int(x0), int(y0)))

    def camera(self, shot, t: float) -> tuple:
        lt = t - shot["start"]
        dur = max(0.01, shot["end"] - shot["start"])
        cam = shot.get("camera", "push")
        z = 1.05
        if cam == "push":
            z += 0.07 * ease(lt / dur)
        elif cam == "pull":
            z += 0.07 * (1 - ease(lt / dur))
        elif cam == "crash":
            z += 0.18 * (1 - ease(lt / 0.35))
        for pt in shot.get("punches", []):
            d = t - pt
            if 0 <= d < 1.2:
                z += 0.09 * min(1.0, d / 0.08) * math.exp(-d * 3)
        dx = math.sin(t * 1.3) * 7 + math.sin(t * 3.1) * 3
        dy = math.cos(t * 1.1) * 6 + math.sin(t * 2.7) * 3
        for st in shot.get("shakes", []):
            d = t - st
            if 0 <= d < 0.45:
                a = 28 * math.exp(-d * 9)
                dx += a * math.sin(d * 90)
                dy += a * math.cos(d * 77)
        return z, dx, dy

    def render_shot(self, shot, t: float) -> Image.Image:
        world = self.world(shot, t)
        z, dx, dy = self.camera(shot, t)
        cw, ch = C.SW / z, C.SH / z
        cx, cy = C.SW / 2 + dx, C.SH / 2 + dy + shot.get("cam_y", 0)
        # Ausschnitt im Bild halten (Wackler + Schwenk bei z≈1.05 ragten sonst über den Rand)
        cx = min(max(cx, cw / 2), world.width - cw / 2)
        cy = min(max(cy, ch / 2), world.height - ch / 2)
        box = (cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2)
        frame = world.resize((W, H), Image.BILINEAR, box=box)
        hand = shot.get("hand")
        if hand and hand.get("prop"):
            lt = t - shot["start"]
            enter = 1 - ease(lt / 0.4)
            pov = self.p.get("pov", {})
            him = C.draw_hand(hand["prop"], pov.get("skin", "#F2C29B"), pov.get("sleeve", "#3C6E9E"),
                              json.dumps(hand.get("data", {}), sort_keys=True))
            ang = math.sin(t * 1.7) * 2.5 - 8
            r = him.rotate(ang, Image.BILINEAR, expand=True)
            hx = int(W - r.width + 60 + math.sin(t * 1.2) * 8 + hand.get("dx", 0))
            hy = int(H - r.height + 140 + enter * 700 + math.cos(t * 1.5) * 8 + hand.get("dy", 0))
            frame.alpha_composite(r, (hx, hy))
        return frame

    # ------------------------------------------------------------ Overlays
    def confetti(self, frame: Image.Image, shot, t: float):
        d = ImageDraw.Draw(frame)
        for k, ct in enumerate(shot.get("confetti", [])):
            age = t - ct
            if not (0 <= age < 3.0):
                continue
            rnd = random.Random(k * 101 + 7)
            for i in range(140):
                x0 = rnd.uniform(-50, W + 50)
                vx = rnd.uniform(-120, 120)
                vy = rnd.uniform(-1500, -700)
                x = x0 + vx * age
                y = H * 0.55 + vy * age + 1400 * age * age
                if y > H + 40:
                    continue
                s = rnd.uniform(14, 26)
                rot = rnd.uniform(0, 6.28) + age * rnd.uniform(-9, 9)
                col = C.PALETTE[i % len(C.PALETTE)]
                pts = [(x + math.cos(rot + a) * s, y + math.sin(rot + a) * s * 0.5) for a in (0, 1.6, 3.14, 4.7)]
                d.polygon(pts, fill=col)

    def captions(self, frame: Image.Image, shot, t: float):
        for ln in shot["lines"]:
            for ch in ln["chunks"]:
                if ch["start"] <= t < ch["end"]:
                    col = self.chars.get(ln["who"], {}).get("color", "#FFFFFF")
                    col = C.hexc(col) + (255,)
                    cy_rel = float(shot.get("caption_y", self.p.get("caption_y", 0.63)))
                    if ch.get("words") and self.p.get("karaoke", True):
                        self.karaoke(frame, ch, col, t, cy_rel, ln.get("keywords", ()))
                        return
                    im = self.text_img(ch["text"], 92, col, 10)
                    k = 0.82 + 0.18 * back((t - ch["start"]) / 0.12)
                    if k != 1:
                        im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.BILINEAR)
                    if im.width > SAFE_W:
                        f = SAFE_W / im.width
                        im = im.resize((int(im.width * f), int(im.height * f)), Image.BILINEAR)
                    frame.alpha_composite(im, (int(SAFE_CX - im.width / 2), int(H * cy_rel - im.height / 2)))
                    return

    def tracker(self, frame: Image.Image, t: float):
        """Gebots-Tracker (Kassenbon) oben links: Stand je Zeitpunkt, Pop beim neuen Gebot, Countdown läuft."""
        tr = self.p.get("tracker")
        if not tr or not tr.get("steps"):
            return
        drawer = self._illus if (self._illus and hasattr(self._illus, "tracker")) else None
        if drawer is None:                                  # Standard-Comicstil: Tracker trotzdem zeichnen
            from . import illus as drawer
        steps = [s_ for s_ in tr["steps"] if s_["at"] <= t]
        if not steps:
            return
        cur = steps[-1]
        items = []
        for s_ in steps:
            if s_.get("add"):
                items.append(s_["add"])
        t0 = tr["steps"][0]["at"]
        rest = max(0, int(tr.get("clock_start", 599) - (t - t0) * float(tr.get("clock_rate", 4))))
        clock = f"00:{rest // 60:02d}:{rest % 60:02d}"
        key = ("tracker", cur["amount"], tuple(items), clock)
        if key not in self._screens:
            if len([k for k in self._screens if k and k[0] == "tracker"]) > 40:
                self._screens = {k: v for k, v in self._screens.items() if not (k and k[0] == "tracker")}
            self._screens[key] = drawer.tracker(cur["amount"], items, clock, int(tr.get("w", 360)),
                                                     tr.get("label", "LADENSCHLUSS IN"), tr.get("head", "HÖCHSTGEBOT"))
        im = self._screens[key]
        age = t - cur["at"]
        k = 1.0
        if age < 0.45:
            k = 1.0 + 0.22 * math.exp(-age * 9) * math.cos(age * 22)
        if cur is tr["steps"][0] and age < 0.35:
            k *= back(age / 0.35)
        x, y = int(tr.get("x", 40)), int(tr.get("y", 190))
        if abs(k - 1.0) > 0.01:
            im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.BILINEAR)
        frame.alpha_composite(im, (x, y))

    def title(self, frame: Image.Image, t: float):
        ti = self.p.get("title_card")
        if not ti or t > ti["until"]:
            return
        a = ease(t / 0.25) * (1 - ease((t - ti["until"] + 0.3) / 0.3))
        if a <= 0.01:
            return
        lines = ti["lines"]
        f = font("black", 62)
        lh = 78
        wmax = max(f.getlength(s) for s in lines)
        bw, bh = int(wmax + 80), int(lh * len(lines) + 50)
        box = Image.new("RGBA", (bw, bh + 70), (0, 0, 0, 0))
        d = ImageDraw.Draw(box)
        d.rounded_rectangle([0, 70, bw - 1, bh + 69], 26, fill=(255, 255, 255, 245), outline=(16, 14, 20), width=6)
        for i, s in enumerate(lines):
            d.text((bw / 2, 70 + 25 + lh * i + lh / 2), s, font=f, fill=(16, 14, 20), anchor="mm")
        if ti.get("chip"):
            fc = font("black", 40)
            cwid = int(fc.getlength(ti["chip"]) + 50)
            d.rounded_rectangle([(bw - cwid) / 2, 10, (bw + cwid) / 2, 82], 20, fill=(230, 50, 60), outline=(16, 14, 20), width=5)
            d.text((bw / 2, 46), ti["chip"], font=fc, fill=(255, 255, 255), anchor="mm")
        if a < 1:
            box.putalpha(box.getchannel("A").point(lambda v: int(v * a)))
        frame.alpha_composite(box, (int(W / 2 - bw / 2), int(H * ti.get("y", 0.17))))

    def poll(self, t: float) -> Image.Image:
        po = self.p["poll"]
        if self._poll_base is None:
            last = self.p["shots"][-1]
            base = self.render_shot(last, last["end"] - 0.01)
            base = base.filter(ImageFilter.GaussianBlur(10))
            self._poll_base = ImageEnhance.Brightness(base).enhance(0.5)
        frame = self._poll_base.copy()
        lt = t - po["start"]
        q = self.text_img(po["question"], 104, (255, 255, 255, 255), 11)
        k = 0.6 + 0.4 * back(lt / 0.3)
        qi = q.resize((max(1, int(q.width * k)), max(1, int(q.height * k))), Image.BILINEAR)
        if qi.width > W - 60:
            f = (W - 60) / qi.width
            qi = qi.resize((int(qi.width * f), int(qi.height * f)))
        frame.alpha_composite(qi, (int(W / 2 - qi.width / 2), int(H * 0.27 - qi.height / 2)))
        for i, (key, col, y) in enumerate((("a", (46, 108, 230), 0.42), ("b", (222, 52, 52), 0.58))):
            u = back((lt - 0.35 - i * 0.25) / 0.35)
            if lt < 0.35 + i * 0.25:
                continue
            bw, bh = SAFE_W, 170
            btn = Image.new("RGBA", (bw + 20, bh + 30), (0, 0, 0, 0))
            d = ImageDraw.Draw(btn)
            d.rounded_rectangle([6, 18, bw + 6, bh + 18], 44, fill=(10, 10, 14, 120))
            d.rounded_rectangle([0, 0, bw, bh], 44, fill=col, outline=(16, 14, 20), width=7)
            d.ellipse([28, 25, 148, 145], fill=(255, 255, 255), outline=(16, 14, 20), width=6)
            d.text((88, 85), key.upper(), font=font("black", 74), fill=col, anchor="mm")
            txt = po[key]
            f = font("black", 70)
            while f.getlength(txt) > bw - 220 and f.size > 40:
                f = font("black", f.size - 4)
            d.text((175 + (bw - 175) / 2, 85), txt, font=f, fill=(255, 255, 255), anchor="mm",
                   stroke_width=3, stroke_fill=(16, 14, 20))
            x = int(SAFE_CX - bw / 2 + (1 - u) * (W if i else -W))
            frame.alpha_composite(btn, (x, int(H * y - bh / 2)))
        if lt > 0.75:
            o = self.text_img(po.get("or", "ODER"), 76, (255, 212, 59, 255), 9)
            frame.alpha_composite(o, (int(W / 2 - o.width / 2), int(H * 0.5 - o.height / 2)))
        if lt > 1.2:
            c = self.text_img(po.get("cta", "Schreib es in die Kommentare"), 58, (255, 255, 255, 255), 7)
            pulse = 1 + 0.04 * math.sin(lt * 6)
            c = c.resize((int(c.width * pulse), int(c.height * pulse)), Image.BILINEAR)
            frame.alpha_composite(c, (int(W / 2 - c.width / 2), int(H * 0.69 - c.height / 2)))
        return frame

    # ------------------------------------------------------------ Frame
    def frame(self, t: float) -> np.ndarray:
        po = self.p.get("poll")
        if po and t >= po["start"]:
            fr = self.poll(t)
        else:
            shot = self.shot_at(t)
            fr = self.render_shot(shot, t)
            self.confetti(fr, shot, t)
            if shot.get("tracker", True):
                self.tracker(fr, t)
            self.captions(fr, shot, t)
            self.title(fr, t)
        return np.asarray(fr.convert("RGB"))
