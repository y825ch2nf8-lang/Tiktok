"""Animations-Agent (Werkzeugseite): rendert jeden Frame als reine Funktion der Zeit t.

  Hintergrund   Ken-Burns-Zoom/Pan (abwechselnd rein/raus), Kamera-Shake bei Impact-Szenen
  Vordergrund   Layouts hook|fact|number|list|compare|chart|quote|cta mit Pop-, Slide-, Count-up-,
                Balken- und Typewriter-Animationen; Listenpunkte erscheinen, wenn sie gesprochen werden
  Übergänge     zoom_flash | slide_up | slide_left (wechselnd)
  Untertitel    Wort-für-Wort-Karaoke (aktives Wort farbig, Pop-in), Hervorhebungen
  UI            Fortschrittsbalken oben

Zustandslos -> Frames lassen sich parallel in mehreren Prozessen rendern (render/encode.py).
"""
from __future__ import annotations

import math
import re
from functools import lru_cache
from typing import Dict, List, Optional, Tuple

from PIL import Image, ImageDraw

from ..agents.visuals import OVERSCAN, THEMES, draw_icon, hex_rgb
from .text import fit, font, sprite, text_w

TRANSITIONS = ["zoom_flash", "slide_up", "slide_left"]


# ------------------------------------------------------------------ Easing
def clamp(x: float, a: float = 0.0, b: float = 1.0) -> float:
    return max(a, min(b, x))


def ease_out(x: float) -> float:
    x = clamp(x)
    return 1 - (1 - x) ** 3


def ease_in_out(x: float) -> float:
    x = clamp(x)
    return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def ease_back(x: float, s: float = 1.9) -> float:
    x = clamp(x)
    return 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2


# ------------------------------------------------------------------ Zahlen für Count-up
NUM_RE = re.compile(r"^(?P<pre>[^\d-]*)(?P<num>-?\d[\d.,]*)(?P<suf>.*)$")


def parse_number(s: str) -> Optional[Tuple[str, float, str, int, bool]]:
    m = NUM_RE.match(s.strip())
    if not m:
        return None
    raw = m.group("num")
    german = "," in raw and (raw.rfind(",") > raw.rfind("."))
    if german:
        val_s, dec = raw.replace(".", "").replace(",", "."), len(raw.split(",")[-1])
    elif raw.count(".") == 1 and len(raw.split(".")[-1]) != 3:
        val_s, dec = raw, len(raw.split(".")[-1])
    else:
        val_s, dec = raw.replace(".", "").replace(",", ""), 0
    try:
        return m.group("pre"), float(val_s), m.group("suf"), dec, ("." in raw and dec == 0)
    except ValueError:
        return None


def format_number(val: float, dec: int, thousands: bool) -> str:
    s = f"{val:,.{dec}f}"                       # 1,234.5
    s = s.replace(",", "X").replace(".", ",").replace("X", ".")
    return s if thousands or abs(val) >= 10000 else s.replace(".", "")


# ------------------------------------------------------------------ Renderer
class Renderer:
    def __init__(self, plan: dict) -> None:
        self.p = plan
        self.W, self.H = plan["w"], plan["h"]
        self.fps = plan["fps"]
        self.dur = plan["duration"]
        self.scenes = plan["scenes"]
        self.theme = THEMES.get(plan.get("theme", "midnight"), THEMES["midnight"])
        self.acc = [hex_rgb(c) for c in self.theme["accents"]]
        self.text_col = hex_rgb(self.theme["text"])
        self.muted = hex_rgb(self.theme["muted"])
        self.cap = plan["captions"]
        self.T = float(plan["render"].get("transition", 0.28))
        self.zoom = float(plan["render"].get("zoom", 0.1))
        self._bg: Dict[int, Image.Image] = {}
        self._fg: Dict[int, list] = {}
        self._cap_cache: Dict[tuple, Image.Image] = {}
        self.chunks = self._build_chunks(plan["words"])

    # ---------------------------------------------------------------- Hilfen
    def accent(self, i: int) -> Tuple[int, int, int]:
        return self.acc[i % len(self.acc)]

    def bg(self, i: int) -> Image.Image:
        if i not in self._bg:
            self._bg[i] = Image.open(self.scenes[i]["bg"]).convert("RGB")
        return self._bg[i]

    def scene_at(self, t: float) -> int:
        for i, s in enumerate(self.scenes):
            if t < s["end"]:
                return i
        return len(self.scenes) - 1

    # ---------------------------------------------------------------- Frame
    def frame(self, t: float) -> Image.Image:
        i = self.scene_at(t)
        half = self.T / 2
        img = None
        if self.T > 0:
            # Übergang um die Grenze zur nächsten / vorigen Szene
            if i + 1 < len(self.scenes) and t > self.scenes[i]["end"] - half:
                img = self._transition(i, i + 1, (t - (self.scenes[i]["end"] - half)) / self.T, t)
            elif i > 0 and t < self.scenes[i]["start"] + half:
                img = self._transition(i - 1, i, (t - (self.scenes[i]["start"] - half)) / self.T, t)
        if img is None:
            img = self.scene_frame(i, t)
        self._captions(img, t)
        if self.p["render"].get("progress_bar", True):
            self._progress(img, t)
        return img

    def _transition(self, a: int, b: int, p: float, t: float) -> Image.Image:
        kind = TRANSITIONS[a % len(TRANSITIONS)]
        if self.scenes[b].get("sfx") == "impact" or self.scenes[b].get("layout") == "cta":
            kind = "zoom_flash"
        e = ease_in_out(p)
        A, B = self.scene_frame(a, t), self.scene_frame(b, t)
        W, H = self.W, self.H
        if kind == "slide_up":
            out = Image.new("RGB", (W, H))
            out.paste(A, (0, int(-e * H)))
            out.paste(B, (0, int((1 - e) * H)))
            return out
        if kind == "slide_left":
            out = Image.new("RGB", (W, H))
            out.paste(A, (int(-e * W), 0))
            out.paste(B, (int((1 - e) * W), 0))
            return out
        # zoom_flash: alte Szene zoomt rein, weißer Blitz, neue Szene zoomt aus
        if e < 0.5:
            z = 1 + 0.35 * (e * 2) ** 2
            src = A
        else:
            z = 1 + 0.2 * (1 - (e - 0.5) * 2) ** 2
            src = B
        cw, ch = W / z, H / z
        x0, y0 = (W - cw) / 2, (H - ch) / 2
        img = src.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + cw, y0 + ch))
        flash = math.sin(math.pi * e) ** 2 * 0.32
        return Image.blend(img, Image.new("RGB", (W, H), (255, 255, 255)), flash)

    def scene_frame(self, i: int, t: float) -> Image.Image:
        s = self.scenes[i]
        span = max(0.01, s["end"] - s["start"])
        u = (t - s["start"]) / span
        lt = t - s["start"]                              # lokale Zeit in der Szene
        bg = self.bg(i)
        BW, BH = bg.size
        ez = ease_in_out(clamp(u, -0.2, 1.2))
        z = 1 + self.zoom * (ez if i % 2 == 0 else 1 - ez)
        cw, ch = BW / OVERSCAN / z, BH / OVERSCAN / z
        slack_x, slack_y = BW - cw, BH - ch
        dirx = (-1) ** i * 0.35
        cx = BW / 2 + dirx * slack_x * (ez - 0.5)
        cy = BH / 2 + 0.2 * slack_y * (0.5 - ez)
        # Kamera-Shake beim Szenenstart (Impact/Hook)
        if self.p["render"].get("shake_on_impact", True) and (s.get("sfx") == "impact" or s.get("layout") == "hook"):
            if 0 <= lt < 0.35:
                amp = 22 * (1 - lt / 0.35) ** 2
                cx += amp * math.sin(lt * 90)
                cy += amp * math.cos(lt * 70)
        x0 = clamp(cx - cw / 2, 0, BW - cw)
        y0 = clamp(cy - ch / 2, 0, BH - ch)
        img = bg.resize((self.W, self.H), Image.BILINEAR, box=(x0, y0, x0 + cw, y0 + ch))
        self._foreground(img, i, lt, span)
        return img

    # ---------------------------------------------------------------- Vordergrund-Elemente
    def _paste(self, img: Image.Image, spr: Image.Image, cx: float, cy: float, scale: float = 1.0,
               alpha: float = 1.0, dx: float = 0, dy: float = 0) -> None:
        if alpha <= 0.01 or scale <= 0.02:
            return
        if abs(scale - 1) > 0.01:
            spr = spr.resize((max(1, int(spr.width * scale)), max(1, int(spr.height * scale))), Image.BILINEAR)
        if alpha < 0.99:
            spr = spr.copy()
            a = spr.getchannel("A").point(lambda v: int(v * alpha))
            spr.putalpha(a)
        img.paste(spr, (int(cx - spr.width / 2 + dx), int(cy - spr.height / 2 + dy)), spr)

    def _anim(self, kind: str, lt: float, delay: float = 0.0) -> Tuple[float, float, float, float]:
        """-> (scale, alpha, dx, dy) für Eingangsanimationen."""
        x = (lt - delay) / 0.42
        if x <= 0:
            return 0, 0, 0, 0
        float_y = math.sin(lt * 2.2 + delay * 7) * 6           # sanftes Schweben
        if kind == "pop":
            return ease_back(x), clamp(x * 3), 0, float_y
        if kind == "drop":
            return 1, clamp(x * 2.5), 0, -160 * (1 - ease_out(x)) + float_y
        if kind == "up":
            return 1, clamp(x * 2), 0, 90 * (1 - ease_out(x)) + float_y
        if kind == "left":
            return 1, clamp(x * 2), -self.W * 0.6 * (1 - ease_out(x)), 0
        if kind == "right":
            return 1, clamp(x * 2), self.W * 0.6 * (1 - ease_out(x)), 0
        return 1, clamp(x * 2), 0, float_y                     # fade

    def _badge(self, icon: str, size: int, color) -> Image.Image:
        im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.ellipse((0, 0, size - 1, size - 1), fill=(*color, 255))
        ic = draw_icon(icon or "question", int(size * 0.6), (18, 18, 30))
        im.alpha_composite(ic, ((size - ic.width) // 2, (size - ic.height) // 2))
        return im

    def _card(self, w: int, h: int, color=(255, 255, 255), alpha: int = 34, border=None) -> Image.Image:
        im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle((0, 0, w - 1, h - 1), radius=int(min(w, h) * 0.22), fill=(*color, alpha),
                            outline=(*(border or (255, 255, 255)), 70), width=3)
        return im

    def _elements(self, i: int) -> list:
        """Statische Sprites einer Szene (einmal pro Szene gebaut)."""
        if i in self._fg:
            return self._fg[i]
        s, W, H = self.scenes[i], self.W, self.H
        acc = self.accent(i)
        els: list = []
        head = (s.get("headline") or "").strip()
        lay = s.get("layout", "fact")
        caps = (lambda x: x.upper()) if self.cap.get("uppercase", True) else (lambda x: x)

        if lay == "hook":
            if s.get("icon"):
                els.append(dict(spr=draw_icon(s["icon"], 230, acc), x=W / 2, y=H * 0.2, anim="drop", d=0))
            if head:
                top = H * 0.27 if s.get("icon") else H * 0.15
                max_h = H * 0.58 - top                        # unterhalb beginnt die Untertitel-Zone
                for size in range(150, 60, -8):
                    f, lines = fit(caps(head), "black", int(W * 0.86), size, 60, 4)
                    cols = [self.text_col] * (len(lines) - 1) + [acc]
                    spr = sprite(lines, f, self.text_col, stroke=6, shadow=10, colors=cols)
                    if spr.height <= max_h:
                        break
                els.append(dict(spr=spr, x=W / 2, y=max(H * 0.4, top + spr.height / 2), anim="pop", d=0.06))
        elif lay in ("fact", "quote"):
            if lay == "quote":
                els.append(dict(spr=sprite(["“"], font("black", 300), acc), x=W / 2, y=H * 0.17, anim="pop", d=0))
            elif s.get("icon"):
                els.append(dict(spr=self._badge(s["icon"], 200, acc), x=W / 2, y=H * 0.19, anim="pop", d=0))
            if head:
                f, lines = fit(caps(head) if lay == "fact" else head, "black", int(W * 0.84), 118, 60, 3)
                els.append(dict(spr=sprite(lines, f, self.text_col, stroke=5, shadow=8), x=W / 2, y=H * 0.36,
                                anim="up", d=0.1, typewriter=(lay == "quote")))
            if s.get("sub"):
                f, lines = fit(s["sub"], "semi", int(W * 0.8), 62, 36, 2)
                els.append(dict(spr=sprite(lines, f, self.muted, stroke=3, shadow=4), x=W / 2, y=H * 0.5,
                                anim="fade", d=0.3))
        elif lay == "number":
            if head:
                f, lines = fit(caps(head), "black", int(W * 0.84), 84, 48, 2)
                els.append(dict(spr=sprite(lines, f, self.text_col, stroke=5, shadow=6), x=W / 2, y=H * 0.47,
                                anim="up", d=0.25))
            els.append(dict(number=s.get("number") or head, x=W / 2, y=H * 0.3, color=acc))
        elif lay in ("list", "chart"):
            if head:
                f, lines = fit(caps(head), "black", int(W * 0.84), 92, 50, 2)
                els.append(dict(spr=sprite(lines, f, self.text_col, stroke=5, shadow=6), x=W / 2, y=H * 0.15,
                                anim="drop", d=0))
            items = s.get("items", [])[:7 if lay == "list" else 5]
            appear = self._item_times(i, items)
            if len(items) > 5:          # lange Liste (z. B. „7 Tools“): kompakter, endet über den Untertiteln
                top, step = H * 0.21, H * 0.44 / len(items)
            else:
                top, step = H * 0.25, min(H * 0.095, H * 0.36 / max(1, len(items)))
            values = s.get("values") or []
            vmax = max(values) if values else 1
            card_w = int(W * 0.84)
            item_size = min((fit(it, "bold", int(card_w - step * 1.1), int(step * (0.42 if len(items) > 5 else 0.36)), 30, 1)[0].size
                             for it in items), default=30)          # einheitliche Schriftgröße
            for k, it in enumerate(items):
                y = top + k * step + step / 2
                if lay == "list":
                    card = self._card(int(W * 0.84), int(step * 0.84))
                    num = self._badge("", int(step * 0.62), self.accent(i + k))
                    dn = ImageDraw.Draw(num)
                    fnum = font("black", int(step * 0.38))
                    tw = text_w(fnum, str(k + 1))
                    dn.ellipse((0, 0, num.width - 1, num.height - 1), fill=(*self.accent(i + k), 255))
                    dn.text(((num.width - tw) / 2, num.height * 0.16), str(k + 1), font=fnum, fill=(18, 18, 30))
                    card.alpha_composite(num, (int(step * 0.12), int((card.height - num.height) / 2)))
                    f, lines = fit(it, "bold", int(card.width - step * 1.1), item_size, 30, 1)
                    tx = sprite(lines, f, self.text_col, stroke=2)
                    card.alpha_composite(tx, (int(step * 0.9), int((card.height - tx.height) / 2)))
                    els.append(dict(spr=card, x=W / 2, y=y, anim="left", d=appear[k]))
                else:
                    val = values[k] if k < len(values) else 0
                    els.append(dict(bar=True, label=it, value=val, frac=(val / vmax if vmax else 0), y=y,
                                    h=step * 0.62, color=self.accent(i + k), d=appear[k]))
        elif lay == "compare":
            if head:
                f, lines = fit(caps(head), "black", int(W * 0.84), 92, 50, 2)
                els.append(dict(spr=sprite(lines, f, self.text_col, stroke=5, shadow=6), x=W / 2, y=H * 0.15,
                                anim="drop", d=0))
            items = (s.get("items") or ["A", "B"])[:2]
            for k, it in enumerate(items):
                col = self.accent(i + k * 2)
                card = self._card(int(W * 0.42), int(H * 0.24), color=col, alpha=60, border=col)
                label, _, detail = it.partition(":")
                f, lines = fit(caps(label.strip()), "black", int(card.width * 0.7), 84, 40, 2)
                tx = sprite(lines, f, self.text_col, stroke=4)
                parts = [tx]
                if detail.strip():
                    fd, dl = fit(detail.strip(), "bold", int(card.width * 0.82), 50, 30, 3)
                    parts.append(sprite(dl, fd, self.text_col, stroke=2))
                total_h = sum(p.height for p in parts)
                yy = (card.height - total_h) // 2
                for part in parts:
                    card.alpha_composite(part, ((card.width - part.width) // 2, yy))
                    yy += part.height
                els.append(dict(spr=card, x=W * (0.27 if k == 0 else 0.73), y=H * 0.35,
                                anim="left" if k == 0 else "right", d=0.1 + 0.25 * k))
            vs = Image.new("RGBA", (150, 150), (0, 0, 0, 0))
            dv = ImageDraw.Draw(vs)
            dv.ellipse((0, 0, 149, 149), fill=(255, 255, 255, 255))
            fv = font("black", 60)
            dv.text(((150 - text_w(fv, "VS")) / 2, 38), "VS", font=fv, fill=(18, 18, 30))
            els.append(dict(spr=vs, x=W / 2, y=H * 0.35, anim="pop", d=0.45))
        elif lay == "cta":
            els.append(dict(spr=draw_icon(s.get("icon") or "star", 220, acc), x=W / 2, y=H * 0.2, anim="pop", d=0))
            if head:
                f, lines = fit(caps(head), "black", int(W * 0.84), 120, 60, 2)
                els.append(dict(spr=sprite(lines, f, self.text_col, stroke=6, shadow=8), x=W / 2, y=H * 0.35,
                                anim="up", d=0.12))
            btn_label = caps(s.get("sub") or "Folgen")
            fb = font("black", 64)
            bw = text_w(fb, btn_label) + 140
            btn = Image.new("RGBA", (bw, 130), (0, 0, 0, 0))
            db = ImageDraw.Draw(btn)
            db.rounded_rectangle((0, 0, bw - 1, 129), radius=65, fill=(*acc, 255))
            db.text((70, 28), btn_label, font=fb, fill=(18, 18, 30))
            els.append(dict(spr=btn, x=W / 2, y=H * 0.49, anim="pop", d=0.3, pulse=True))
        self._fg[i] = els
        return els

    def _item_times(self, i: int, items: List[str]) -> List[float]:
        """Listenpunkt erscheint, wenn sein erstes Wort gesprochen wird (sonst gleichmäßig verteilt)."""
        s = self.scenes[i]
        span = s["end"] - s["start"]
        words = [w for w in self.p["words"] if w["scene"] == i]
        out = []
        for k, it in enumerate(items):
            key = re.sub(r"\W", "", (it.split() or [""])[0].lower())
            hit = next((w["start"] - s["start"] for w in words if key and re.sub(r"\W", "", w["text"].lower()).startswith(key[:5])), None)
            default = 0.25 + k * min(0.9, span * 0.6 / max(1, len(items)))
            t = max(0.15, hit - 0.1) if hit is not None else default
            gap = min(0.3, span * 0.5 / max(1, len(items)))     # kurze Szene: alle Punkte sicher vor dem Schnitt
            out.append(max(t, out[-1] + gap) if out else t)        # Reihenfolge bleibt immer erhalten
        return out

    def _foreground(self, img: Image.Image, i: int, lt: float, span: float) -> None:
        exit_p = clamp((lt - (span - 0.18)) / 0.18)          # kurzer Fade-out vor dem Schnitt
        for el in self._elements(i):
            if "number" in el:
                self._draw_number(img, el, lt)
                continue
            if el.get("bar"):
                self._draw_bar(img, el, lt)
                continue
            sc, al, dx, dy = self._anim(el["anim"], lt, el["d"])
            if el.get("pulse") and lt > el["d"] + 0.4:
                sc *= 1 + 0.045 * math.sin((lt - el["d"]) * 7)
            spr = el["spr"]
            if el.get("typewriter"):
                frac = clamp((lt - el["d"]) / 1.1)
                spr = spr.crop((0, 0, max(1, int(spr.width * frac)), spr.height)) if frac < 1 else spr
                if frac < 1:
                    pad = Image.new("RGBA", el["spr"].size, (0, 0, 0, 0))
                    pad.paste(spr, (0, 0))
                    spr = pad
            self._paste(img, spr, el["x"], el["y"], sc, al * (1 - exit_p), dx, dy)

    @lru_cache(maxsize=512)
    def _num_sprite(self, text: str, color: tuple) -> Image.Image:
        f, lines = fit(text, "black", int(self.W * 0.88), 250, 90, 1)
        return sprite(lines, f, color, stroke=8, shadow=12)

    def _draw_number(self, img: Image.Image, el: dict, lt: float) -> None:
        raw = el["number"]
        parsed = parse_number(raw)
        x = clamp((lt - 0.05) / 0.9)
        if parsed:
            pre, val, suf, dec, th = parsed
            text = pre + format_number(val * ease_out(x), dec, th) + suf
        else:
            text = raw
        spr = self._num_sprite(text.strip(), el["color"])
        sc = 0.7 + 0.3 * ease_back(clamp(lt / 0.35))
        if x >= 1:                                            # Zahl "landet": kleiner Puls
            sc *= 1 + 0.06 * math.exp(-(lt - 0.95) * 6) * math.sin((lt - 0.95) * 20)
        self._paste(img, spr, el["x"], el["y"], sc, clamp(lt * 4))

    def _draw_bar(self, img: Image.Image, el: dict, lt: float) -> None:
        W = self.W
        x = ease_out((lt - el["d"]) / 0.8)
        if x <= 0:
            return
        d = ImageDraw.Draw(img, "RGBA")
        left, maxw, h, y = W * 0.08, W * 0.84, el["h"], el["y"]
        fl = font("bold", int(h * 0.42))
        d.text((left, y - h * 0.95), el["label"], font=fl, fill=(*self.text_col, int(255 * clamp(x * 2))),
               stroke_width=3, stroke_fill=(0, 0, 0))
        d.rounded_rectangle((left, y - h * 0.3, left + maxw, y + h * 0.5), radius=int(h * 0.3), fill=(255, 255, 255, 30))
        bw = max(h * 0.6, maxw * el["frac"] * x)
        d.rounded_rectangle((left, y - h * 0.3, left + bw, y + h * 0.5), radius=int(h * 0.3), fill=(*el["color"], 255))
        v = el["value"] * x
        vt = format_number(v, 0 if float(el["value"]).is_integer() else 1, False)
        fv = font("black", int(h * 0.5))
        tx = left + bw - text_w(fv, vt) - 22
        if tx < left + 10:
            tx = left + bw + 14
        d.text((tx, y - h * 0.26), vt, font=fv, fill=(18, 18, 30) if tx < left + bw else self.text_col)

    # ---------------------------------------------------------------- Untertitel
    def _build_chunks(self, words: List[dict]) -> List[dict]:
        maxw = int(self.cap.get("max_words", 3))
        chunks, cur = [], []
        for k, w in enumerate(words):
            cur.append(w)
            nxt = words[k + 1] if k + 1 < len(words) else None
            brk = (len(cur) >= maxw or re.search(r"[.!?,:;–]$", w["text"]) or nxt is None
                   or nxt["scene"] != w["scene"] or (nxt["start"] - w["end"]) > 0.35)
            if brk:
                chunks.append({"words": cur, "start": cur[0]["start"], "end": cur[-1]["end"]})
                cur = []
        for a, b in zip(chunks, chunks[1:]):
            a["end"] = min(b["start"], a["end"] + 0.6)
        if chunks:
            chunks[-1]["end"] += 0.4
        emph = {}
        for i, s in enumerate(self.scenes):
            for e in s.get("emphasis", []) or []:
                emph.setdefault(i, set()).add(re.sub(r"\W", "", e.lower()))
        self._emph = emph
        return chunks

    def _caption_sprite(self, ci: int, active: int) -> Image.Image:
        key = (ci, active)
        if key in self._cap_cache:
            return self._cap_cache[key]
        ch = self.chunks[ci]
        size = int(self.cap.get("size", 88))
        f = font(self.cap.get("font_weight", "black"), size)
        up = self.cap.get("uppercase", True)
        act_col = hex_rgb(self.cap.get("active_color", "#FFD43B"))
        base_col = hex_rgb(self.cap.get("color", "#FFFFFF"))
        emph_col = self.accent(2)
        toks = []
        for k, w in enumerate(ch["words"]):
            txt = w["text"].upper() if up else w["text"]
            clean = re.sub(r"\W", "", w["text"].lower())
            col = act_col if k == active else (emph_col if clean in self._emph.get(w["scene"], set()) else base_col)
            toks.append((txt, col))
        maxw = int(self.W * 0.86)
        space = text_w(f, " ")
        lines, cur, cw = [], [], 0
        for txt, col in toks:
            tw = text_w(f, txt)
            if cur and cw + space + tw > maxw:
                lines.append(cur)
                cur, cw = [], 0
            cur.append((txt, col, tw))
            cw += tw + (space if len(cur) > 1 else 0)
        if cur:
            lines.append(cur)
        stroke = int(self.cap.get("stroke", 8))
        asc, desc = f.getmetrics()
        lh = int((asc + desc) * 1.02)
        widths = [sum(t[2] for t in l) + space * (len(l) - 1) for l in lines]
        pad = stroke + 14
        im = Image.new("RGBA", (max(widths) + pad * 2, lh * len(lines) + pad * 2), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        for li, l in enumerate(lines):
            x = pad + (max(widths) - widths[li]) / 2
            for txt, col, tw in l:
                d.text((x + 4, pad + li * lh + 7), txt, font=f, fill=(0, 0, 0, 150), stroke_width=stroke,
                       stroke_fill=(0, 0, 0, 150))
                d.text((x, pad + li * lh), txt, font=f, fill=col, stroke_width=stroke, stroke_fill=(0, 0, 0))
                x += tw + space
        self._cap_cache[key] = im
        return im

    def _captions(self, img: Image.Image, t: float) -> None:
        if not self.cap.get("enabled", True):
            return
        ci = next((k for k, c in enumerate(self.chunks) if c["start"] - 0.05 <= t < c["end"]), None)
        if ci is None:
            return
        ch = self.chunks[ci]
        active = 0
        for k, w in enumerate(ch["words"]):
            if t >= w["start"] - 0.03:
                active = k
        spr = self._caption_sprite(ci, active)
        sc = 0.82 + 0.18 * ease_back(clamp((t - ch["start"]) / 0.14))
        self._paste(img, spr, self.W / 2, self.H * float(self.cap.get("y", 0.69)), sc, 1.0)

    def _progress(self, img: Image.Image, t: float) -> None:
        d = ImageDraw.Draw(img, "RGBA")
        d.rectangle((0, 0, self.W, 9), fill=(255, 255, 255, 40))
        d.rectangle((0, 0, int(self.W * clamp(t / self.dur)), 9), fill=(*self.accent(0), 255))
