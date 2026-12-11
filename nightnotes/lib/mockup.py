"""Handy-Vorschau, Hook-Slide, Schluss-Slide, TikTok-Simulation und Kontaktbogen für Nightnotes."""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

from .photo import font, draw_text, text_size

PW, PH = 1080, 1920          # Vorschau-Leinwand
SW, SH = 456, 990            # iPhone-Bildschirm
BEZ = 14                     # Rahmenbreite
R_SCREEN = 64


def _rounded(size, r):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], r, fill=255)
    return m


def _cover(im: Image.Image, size) -> Image.Image:
    """Wie iOS: Bild füllend skalieren, mittig beschneiden (9:16 → iPhone ~9:19.5)."""
    w, h = size
    s = max(w / im.width, h / im.height)
    r = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (r.width - w) // 2, (r.height - h) // 2
    return r.crop((x, y, x + w, y + h))


def _glass(base: Image.Image, box, r, tint=0.16, edge=70):
    x0, y0, x1, y1 = [int(v) for v in box]
    crop = base.crop((x0, y0, x1, y1)).filter(ImageFilter.GaussianBlur(14))
    crop = Image.blend(crop, Image.new("RGB", crop.size, (255, 255, 255)), tint)
    m = _rounded(crop.size, r)
    base.paste(crop, (x0, y0), m)
    d = ImageDraw.Draw(base, "RGBA")
    d.rounded_rectangle([x0, y0, x1 - 1, y1 - 1], r, outline=(255, 255, 255, edge), width=2)


def _top_brightness(scr: Image.Image) -> float:
    a = np.asarray(scr.convert("L").crop((0, int(SH * 0.08), SW, int(SH * 0.3))), np.float32)
    return float(a.mean())


def lock_screen(wp: Image.Image) -> Image.Image:
    scr = _cover(wp, (SW, SH))
    dark = _top_brightness(scr) > 150
    d = ImageDraw.Draw(scr, "RGBA")
    col = (30, 30, 36) if dark else (245, 245, 250)
    f_date = font("Inter-SemiBold.otf", 22)
    date = "Friday, 11 December"
    w, _ = text_size(date, f_date)
    d.text(((SW - w) / 2, 118), date, font=f_date, fill=(*col, 230))
    # große Uhr mit Silberverlauf
    f_clock = font("Anton-Regular.ttf", 150)
    t = "09:41"
    tw = f_clock.getlength(t)
    mask = Image.new("L", (SW, 220), 0)
    ImageDraw.Draw(mask).text(((SW - tw) / 2, 0), t, font=f_clock, fill=255)
    grad = np.linspace(1, 0, 220)[:, None] * np.ones((1, SW))
    if dark:
        g = (np.stack([40 + 30 * grad] * 3, -1)).astype(np.uint8)
    else:
        g = (np.stack([200 + 55 * grad, 205 + 50 * grad, 215 + 40 * grad], -1)).astype(np.uint8)
    scr.paste(Image.fromarray(g), (0, 148), mask)
    # Taschenlampe / Kamera
    for cx in (78, SW - 78):
        _glass(scr, (cx - 34, SH - 132, cx + 34, SH - 64), 34, tint=0.12)
    d = ImageDraw.Draw(scr, "RGBA")
    d.rounded_rectangle([SW / 2 - 70, SH - 26, SW / 2 + 70, SH - 18], 4, fill=(255, 255, 255, 220))
    return scr


def home_screen(wp: Image.Image) -> Image.Image:
    scr = _cover(wp, (SW, SH))
    m, gap = 30, 22
    ww = (SW - 2 * m - gap) / 2
    for i in range(2):
        x = m + i * (ww + gap)
        _glass(scr, (x, 110, x + ww, 110 + ww), 36)
    iw = 76
    step = (SW - 2 * m - iw) / 3
    for row in range(2):
        for col in range(4):
            x = m + col * step
            y = 110 + ww + 46 + row * (iw + 52)
            _glass(scr, (x, y, x + iw, y + iw), 20)
    _glass(scr, (18, SH - 140, SW - 18, SH - 40), 40, tint=0.14)
    for col in range(4):
        x = 38 + col * ((SW - 76 - iw) / 3)
        _glass(scr, (x, SH - 128, x + iw, SH - 52), 20, tint=0.2)
    d = ImageDraw.Draw(scr, "RGBA")
    d.rounded_rectangle([SW / 2 - 70, SH - 26, SW / 2 + 70, SH - 18], 4, fill=(255, 255, 255, 220))
    return scr


def _phone(screen: Image.Image) -> Image.Image:
    W, H = SW + 2 * BEZ, SH + 2 * BEZ
    ph = Image.new("RGBA", (W + 80, H + 80), (0, 0, 0, 0))
    sh = Image.new("L", ph.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle([40, 52, 40 + W, 52 + H], R_SCREEN + BEZ, fill=170)
    ph.putalpha(sh.filter(ImageFilter.GaussianBlur(22)))
    ph = Image.composite(Image.new("RGBA", ph.size, (0, 0, 0, 255)), Image.new("RGBA", ph.size, (0, 0, 0, 0)), ph.getchannel("A"))
    frame = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame)
    fd.rounded_rectangle([0, 0, W - 1, H - 1], R_SCREEN + BEZ, fill=(150, 152, 158, 255))
    fd.rounded_rectangle([3, 3, W - 4, H - 4], R_SCREEN + BEZ - 3, fill=(24, 24, 27, 255))
    fd.rounded_rectangle([1, 1, W - 2, H - 2], R_SCREEN + BEZ - 1, outline=(215, 218, 224, 255), width=2)
    frame.paste(screen, (BEZ, BEZ), _rounded(screen.size, R_SCREEN))
    fd = ImageDraw.Draw(frame)
    fd.rounded_rectangle([W / 2 - 62, BEZ + 18, W / 2 + 62, BEZ + 54], 18, fill=(0, 0, 0, 255))
    ph.alpha_composite(frame, (40, 40))
    return ph


def preview(wp: Image.Image) -> Image.Image:
    bg = _cover(wp, (PW, PH)).filter(ImageFilter.GaussianBlur(28))
    bg = ImageEnhance.Brightness(bg).enhance(0.38).convert("RGBA")
    draw_text_rgba(bg, "NIGHTNOTES", font("CormorantGaramond.ttf", 58), 290, tracking=0.42)
    p1, p2 = _phone(lock_screen(wp)), _phone(home_screen(wp))
    gap = 36
    total = (SW + 2 * BEZ) * 2 + gap
    x0 = (PW - total) // 2 - 40
    y0 = 430
    bg.alpha_composite(p1, (x0, y0))
    bg.alpha_composite(p2, (x0 + SW + 2 * BEZ + gap, y0))
    f = font("Inter-Medium.otf", 30)
    for i, label in enumerate(("Lock screen", "Home screen")):
        cx = x0 + 40 + (SW + 2 * BEZ) / 2 + i * (SW + 2 * BEZ + gap)
        draw_text_rgba(bg, label, f, y0 + 40 + SH + 2 * BEZ + 60, cx=cx, tracking=0.04, fill=(225, 225, 230))
    return bg.convert("RGB")


def draw_text_rgba(im, txt, f, cy, cx=None, tracking=0.0, fill=(240, 236, 228)):
    rgb = im.convert("RGB")
    draw_text(rgb, txt, f, cy, cx=cx, tracking=tracking, fill=fill, shadow=0.4)
    im.paste(rgb.convert("RGBA"))


def _arrow(im: Image.Image, cx, top, length, width, color=(255, 255, 255)):
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([cx - width / 2, top, cx + width / 2, top + length - width * 1.6], width / 2, fill=color)
    head = width * 3.4
    d.polygon([(cx - head, top + length - head * 1.2), (cx + head, top + length - head * 1.2), (cx, top + length)], fill=color)


def hook(wp_clean: Image.Image, n: int) -> Image.Image:
    """Hook-Slide: 4K / WALLPAPER / ↓ / Night N, Block-Mitte bei ~30 % Höhe (TikTok-Sicherheitszone)."""
    im = wp_clean.copy()
    W, H = im.size
    fb = font("Inter-Bold.otf", 250)
    fs = font("Inter-SemiBold.otf", 150)
    cy = H * 0.335
    draw_text(im, "4K", fb, cy - 330, tracking=-0.01, fill=(255, 255, 255), shadow=0.6)
    draw_text(im, "WALLPAPER", fb, cy - 60, tracking=-0.01, fill=(255, 255, 255), shadow=0.6)
    _arrow(im, W / 2, cy + 110, 190, 22)
    draw_text(im, f"Night {n}", fs, cy + 420, fill=(255, 255, 255), shadow=0.6)
    return im


def end_slide(wp: Image.Image, n: int) -> Image.Image:
    W, H = wp.size
    im = ImageEnhance.Brightness(wp.filter(ImageFilter.GaussianBlur(40))).enhance(0.55)
    draw_text(im, f"Night {n + 1}", font("Inter-SemiBold.otf", 210), H * 0.36, fill=(255, 255, 255))
    draw_text(im, "tomorrow.", font("Cardo-Italic.ttf", 170), H * 0.36 + 250, fill=(240, 232, 216))
    draw_text(im, "FOLLOW SO YOU DON'T MISS IT", font("Inter-Medium.otf", 64), H * 0.36 + 520, tracking=0.22,
              fill=(230, 230, 236))
    return im


def tiktok_sim(im: Image.Image) -> Image.Image:
    """Feed-Ansicht: auf 1170 skalieren, je 192 px oben/unten abschneiden, UI-Flächen einzeichnen."""
    s = im.resize((1170, round(im.height * 1170 / im.width)), Image.LANCZOS)
    s = s.crop((0, 192, 1170, s.height - 192)).convert("RGBA")
    ov = Image.new("RGBA", s.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    W, H = s.size
    d.rectangle([0, 0, W, 150], fill=(255, 0, 80, 70))                       # Suchleiste / Tabs / Zähler
    d.rectangle([int(W * 0.85), int(H * 0.48), W, H], fill=(255, 0, 80, 70))  # Buttons rechts
    d.rectangle([0, int(H * 0.85), W, H], fill=(255, 0, 80, 70))              # Caption
    s.alpha_composite(ov)
    return s.convert("RGB")


def contact_sheet(paths, cols=5, thumb=360) -> Image.Image:
    ims = [Image.open(p).convert("RGB") for p in paths]
    th = round(thumb * 16 / 9)
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * (thumb + 16) + 16, rows * (th + 56) + 16), (18, 18, 20))
    f = font("Inter-Medium.otf", 22)
    d = ImageDraw.Draw(sheet)
    for i, (p, im) in enumerate(zip(paths, ims)):
        x, y = 16 + (i % cols) * (thumb + 16), 16 + (i // cols) * (th + 56)
        t = im.resize((thumb, th), Image.LANCZOS)
        # Hilfslinien: 25 % (Uhr), 33 %, 85 %, 10 %/90 % Breite
        td = ImageDraw.Draw(t, "RGBA")
        for fy, c in ((0.25, (255, 80, 80, 140)), (0.33, (255, 200, 80, 120)), (0.85, (255, 80, 80, 140))):
            td.line([0, th * fy, thumb, th * fy], fill=c, width=1)
        for fx in (0.1, 0.9):
            td.line([thumb * fx, 0, thumb * fx, th], fill=(80, 200, 255, 110), width=1)
        sheet.paste(t, (x, y))
        d.text((x, y + th + 10), Path(p).stem[:30], font=f, fill=(210, 210, 215))
    return sheet
