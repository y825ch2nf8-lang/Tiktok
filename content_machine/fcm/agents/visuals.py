"""Bildgenerierungs-Agent (Werkzeugseite): ein Hintergrundbild pro Szene.

Anbieter (Reihenfolge aus config.visuals.providers):
  comfyui     lokales Stable Diffusion / Flux über die ComfyUI-HTTP-API (gratis, braucht GPU + laufendes ComfyUI)
  openai      gpt-image-1 (kostenpflichtig -> nur mit safety.allow_paid_services)
  procedural  eingebauter Generator: Farbverläufe, Licht-Blobs, Muster, Icon – immer verfügbar, offline
"""
from __future__ import annotations

import base64
import io
import json
import math
import random
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import requests
from PIL import Image, ImageDraw, ImageFilter

from ..config import Cfg, resolve, secret
from ..models import Script
from ..util import log

OVERSCAN = 1.15   # Hintergründe sind größer als das Video -> Platz für Zoom/Pan

THEMES: Dict[str, dict] = {
    "midnight": {"top": (9, 12, 32), "bottom": (30, 18, 72), "blobs": [(76, 201, 240), (247, 37, 133), (114, 9, 183), (58, 12, 163)],
                 "accents": ["#FFD43B", "#4CC9F0", "#F72585", "#80FFDB"], "text": "#FFFFFF", "muted": "#B8C1EC"},
    "sunset": {"top": (24, 8, 36), "bottom": (92, 24, 52), "blobs": [(255, 107, 107), (255, 159, 67), (238, 82, 83), (95, 39, 205)],
               "accents": ["#FFD166", "#FF6B6B", "#06D6A0", "#F8F9FA"], "text": "#FFFFFF", "muted": "#FFD9D0"},
    "neon": {"top": (4, 6, 10), "bottom": (10, 20, 24), "blobs": [(0, 255, 163), (0, 184, 255), (190, 0, 255), (0, 255, 255)],
             "accents": ["#00FFA3", "#00B8FF", "#FF2E97", "#FAFF00"], "text": "#FFFFFF", "muted": "#9FB3C8"},
    "paper": {"top": (28, 30, 36), "bottom": (52, 46, 40), "blobs": [(233, 196, 106), (244, 162, 97), (42, 157, 143), (231, 111, 81)],
              "accents": ["#E9C46A", "#F4A261", "#2A9D8F", "#E76F51"], "text": "#FFFFFF", "muted": "#E8E2D6"},
}


def hex_rgb(h: str) -> Tuple[int, int, int]:
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))  # type: ignore


# ------------------------------------------------------------------ Icons (Vektor, selbst gezeichnet)
def draw_icon(name: str, size: int, color: Tuple[int, int, int], alpha: int = 255) -> Image.Image:
    """Einfache, klare Icons in Flat-Design. Rückgabe: RGBA size x size."""
    s = size * 4                                    # 4x Supersampling für glatte Kanten
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = (*color, alpha)
    w = max(6, s // 14)                             # Linienstärke
    m = s * 0.12                                    # Rand
    box = (m, m, s - m, s - m)
    name = (name or "question").lower()
    if name == "heart":
        r = s * 0.2
        d.ellipse((s * 0.14, s * 0.2, s * 0.14 + 2 * r, s * 0.2 + 2 * r), fill=c)
        d.ellipse((s * 0.86 - 2 * r, s * 0.2, s * 0.86, s * 0.2 + 2 * r), fill=c)
        d.polygon([(s * 0.155, s * 0.47), (s * 0.845, s * 0.47), (s * 0.5, s * 0.86)], fill=c)
        d.rectangle((s * 0.3, s * 0.3, s * 0.7, s * 0.5), fill=c)
    elif name == "money":
        d.ellipse(box, outline=c, width=w)
        _center_text(d, "€", s, c, 0.55)
    elif name == "clock":
        d.ellipse(box, outline=c, width=w)
        d.line((s / 2, s / 2, s / 2, s * 0.26), fill=c, width=w)
        d.line((s / 2, s / 2, s * 0.68, s * 0.6), fill=c, width=w)
        d.ellipse((s / 2 - w, s / 2 - w, s / 2 + w, s / 2 + w), fill=c)
    elif name == "eye":
        d.ellipse((m, s * 0.28, s - m, s * 0.72), outline=c, width=w)
        d.ellipse((s * 0.36, s * 0.36, s * 0.64, s * 0.64), fill=c)
    elif name == "bolt":
        d.polygon([(s * 0.58, m), (s * 0.22, s * 0.56), (s * 0.48, s * 0.56), (s * 0.4, s - m),
                   (s * 0.8, s * 0.42), (s * 0.53, s * 0.42)], fill=c)
    elif name == "globe":
        d.ellipse(box, outline=c, width=w)
        d.ellipse((s * 0.34, m, s * 0.66, s - m), outline=c, width=w)
        d.line((m, s / 2, s - m, s / 2), fill=c, width=w)
        d.arc((m, s * 0.1, s - m, s * 0.55), 20, 160, fill=c, width=w)
        d.arc((m, s * 0.45, s - m, s * 0.9), 200, 340, fill=c, width=w)
    elif name == "warning":
        d.polygon([(s / 2, m), (s - m, s - m), (m, s - m)], outline=c, width=w)
        _center_text(d, "!", s, c, 0.5, dy=0.08)
    elif name == "star":
        pts = []
        for k in range(10):
            r = (s * 0.42) if k % 2 == 0 else (s * 0.18)
            a = -math.pi / 2 + k * math.pi / 5
            pts.append((s / 2 + r * math.cos(a), s / 2 + r * math.sin(a) + s * 0.03))
        d.polygon(pts, fill=c)
    elif name == "rocket":
        d.polygon([(s / 2, m), (s * 0.66, s * 0.35), (s * 0.66, s * 0.7), (s * 0.34, s * 0.7), (s * 0.34, s * 0.35)], fill=c)
        d.polygon([(s * 0.34, s * 0.5), (s * 0.18, s * 0.78), (s * 0.34, s * 0.7)], fill=c)
        d.polygon([(s * 0.66, s * 0.5), (s * 0.82, s * 0.78), (s * 0.66, s * 0.7)], fill=c)
        d.polygon([(s * 0.42, s * 0.74), (s * 0.58, s * 0.74), (s / 2, s - m)], fill=c)
        d.ellipse((s * 0.43, s * 0.32, s * 0.57, s * 0.46), fill=(0, 0, 0, 0))
    elif name == "chart":
        for k, hgt in enumerate((0.35, 0.55, 0.8)):
            x0 = s * (0.16 + k * 0.25)
            d.rounded_rectangle((x0, s * (0.88 - hgt), x0 + s * 0.18, s * 0.88), radius=s // 40, fill=c)
    elif name == "brain":
        for (x, y, r) in [(0.36, 0.38, 0.2), (0.6, 0.36, 0.21), (0.3, 0.58, 0.18), (0.52, 0.6, 0.2), (0.7, 0.55, 0.16)]:
            d.ellipse((s * (x - r), s * (y - r), s * (x + r), s * (y + r)), fill=c)
        bg = (0, 0, 0, 0)
        d.line((s * 0.5, s * 0.2, s * 0.5, s * 0.78), fill=bg, width=w // 2)
        d.arc((s * 0.25, s * 0.3, s * 0.45, s * 0.5), 180, 360, fill=bg, width=w // 2)
        d.arc((s * 0.55, s * 0.45, s * 0.75, s * 0.65), 0, 180, fill=bg, width=w // 2)
        d.rectangle((s * 0.46, s * 0.74, s * 0.56, s * 0.9), fill=c)
    elif name == "check":
        d.line((s * 0.2, s * 0.52, s * 0.42, s * 0.74, s * 0.82, s * 0.28), fill=c, width=w * 2, joint="curve")
    elif name == "cross":
        d.line((s * 0.22, s * 0.22, s * 0.78, s * 0.78), fill=c, width=w * 2)
        d.line((s * 0.78, s * 0.22, s * 0.22, s * 0.78), fill=c, width=w * 2)
    else:  # question
        d.ellipse(box, outline=c, width=w)
        _center_text(d, "?", s, c, 0.55)
    return im.resize((size, size), Image.LANCZOS)


def _center_text(d: ImageDraw.ImageDraw, ch: str, s: int, c, rel: float, dy: float = 0.0) -> None:
    from ..render.text import font
    f = font("black", int(s * rel))
    bb = d.textbbox((0, 0), ch, font=f)
    d.text(((s - (bb[2] - bb[0])) / 2 - bb[0], (s - (bb[3] - bb[1])) / 2 - bb[1] + s * dy), ch, font=f, fill=c)


# ------------------------------------------------------------------ Prozeduraler Hintergrund
def procedural_background(w: int, h: int, theme: dict, seed: int, icon: str = "") -> Image.Image:
    rnd = random.Random(seed)
    W, H = int(w * OVERSCAN), int(h * OVERSCAN)
    yy = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    top, bot = np.array(theme["top"], np.float32), np.array(theme["bottom"], np.float32)
    img = np.broadcast_to(top + (bot - top) * yy[..., None], (H, W, 3)).copy()
    # Licht-Blobs (weiche radiale Verläufe) auf reduzierter Auflösung -> schnell
    sw, sh = W // 4, H // 4
    gy, gx = np.mgrid[0:sh, 0:sw].astype(np.float32)
    glow = np.zeros((sh, sw, 3), np.float32)
    for k in range(3):
        col = np.array(theme["blobs"][(seed + k) % len(theme["blobs"])], np.float32)
        cx, cy = rnd.uniform(0.1, 0.9) * sw, rnd.uniform(0.05, 0.95) * sh
        r = rnd.uniform(0.3, 0.55) * sw
        glow += col * (np.exp(-((gx - cx) ** 2 + (gy - cy) ** 2) / (2 * r * r)) * rnd.uniform(0.35, 0.6))[..., None]
    glow_img = Image.fromarray(np.clip(glow, 0, 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)
    img = np.clip(img + np.asarray(glow_img, np.float32), 0, 255)
    base = Image.fromarray(img.astype(np.uint8)).convert("RGBA")

    # Muster: Punktraster oder diagonale Linien
    pat = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(pat)
    if seed % 2 == 0:
        step = 54
        for y in range(0, H, step):
            for x in range((y // step % 2) * step // 2, W, step):
                d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(255, 255, 255, 22))
    else:
        for x in range(-H, W, 90):
            d.line((x, 0, x + H, H), fill=(255, 255, 255, 10), width=2)
    base.alpha_composite(pat)

    # großes, angeschnittenes Icon als Deko
    if icon:
        ic = draw_icon(icon, int(W * 0.95), (255, 255, 255), alpha=14).rotate(rnd.uniform(-18, 18), resample=Image.BICUBIC)
        base.alpha_composite(ic, (int(W * rnd.uniform(0.15, 0.45)), int(H * rnd.uniform(0.45, 0.6))))

    # Vignette
    vy, vx = np.mgrid[0:sh, 0:sw].astype(np.float32)
    v = 1 - 0.55 * np.clip((((vx / sw - 0.5) ** 2) * 1.6 + ((vy / sh - 0.5) ** 2) * 1.2) * 2.2, 0, 1)
    vig = Image.fromarray((v * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)
    out = Image.composite(base.convert("RGB"), Image.new("RGB", (W, H), (0, 0, 0)), vig)
    # leichtes Filmkorn
    noise = np.random.default_rng(seed).normal(0, 4, (H, W, 1)).astype(np.float32)
    arr = np.clip(np.asarray(out, np.float32) + noise, 0, 255).astype(np.uint8)
    return Image.fromarray(arr)


def fit_ai_image(img: Image.Image, w: int, h: int) -> Image.Image:
    """KI-Bild auf Overscan-Format zuschneiden und für Textlesbarkeit abdunkeln."""
    W, H = int(w * OVERSCAN), int(h * OVERSCAN)
    img = img.convert("RGB")
    scale = max(W / img.width, H / img.height)
    img = img.resize((int(img.width * scale) + 1, int(img.height * scale) + 1), Image.LANCZOS)
    x, y = (img.width - W) // 2, (img.height - H) // 2
    img = img.crop((x, y, x + W, y + H))
    arr = np.asarray(img, np.float32) * 0.62
    return Image.fromarray(arr.astype(np.uint8))


# ------------------------------------------------------------------ KI-Anbieter
def comfyui_image(cfg: Cfg, prompt: str, seed: int) -> Image.Image:
    url = cfg.visuals.comfyui_url.rstrip("/")
    wf_text = resolve(cfg.visuals.comfyui_workflow).read_text(encoding="utf-8")
    wf = json.loads(wf_text.replace("{{PROMPT}}", json.dumps(prompt)[1:-1]).replace('"{{SEED}}"', str(seed)))
    r = requests.post(f"{url}/prompt", json={"prompt": wf}, timeout=10)
    r.raise_for_status()
    pid = r.json()["prompt_id"]
    for _ in range(300):
        time.sleep(1)
        hist = requests.get(f"{url}/history/{pid}", timeout=10).json()
        if pid in hist:
            for node in hist[pid]["outputs"].values():
                for im in node.get("images", []):
                    data = requests.get(f"{url}/view", params=im, timeout=30).content
                    return Image.open(io.BytesIO(data))
    raise TimeoutError("ComfyUI hat kein Bild geliefert")


def openai_image(cfg: Cfg, prompt: str, seed: int) -> Image.Image:
    if not cfg.safety.allow_paid_services:
        raise PermissionError("kostenpflichtig – safety.allow_paid_services ist false")
    key = secret("OPENAI_API_KEY")
    if not key:
        raise RuntimeError("OPENAI_API_KEY fehlt")
    r = requests.post("https://api.openai.com/v1/images/generations", timeout=180,
                      headers={"Authorization": f"Bearer {key}"},
                      json={"model": "gpt-image-1", "prompt": prompt, "size": "1024x1536", "n": 1})
    r.raise_for_status()
    return Image.open(io.BytesIO(base64.b64decode(r.json()["data"][0]["b64_json"])))


AI = {"comfyui": comfyui_image, "openai": openai_image}


def _comfy_up(cfg: Cfg) -> bool:
    try:
        return requests.get(cfg.visuals.comfyui_url.rstrip("/") + "/system_stats", timeout=2).ok
    except Exception:
        return False


def generate(script: Script, cfg: Cfg, out_dir: Path, seed: int = 0) -> List[dict]:
    """Erzeugt bg_XX.png pro Szene. Rückgabe: Liste {path, provider} je Szene."""
    out_dir.mkdir(parents=True, exist_ok=True)
    theme = THEMES.get(cfg.visuals.theme, THEMES["midnight"])
    w, h = int(cfg.render.width), int(cfg.render.height)
    providers = list(cfg.visuals.providers)
    if "comfyui" in providers and not _comfy_up(cfg):
        log.info("Visuals: ComfyUI nicht erreichbar -> übersprungen")
        providers.remove("comfyui")
    result = []
    for i, sc in enumerate(script.scenes):
        path = out_dir / f"bg_{i:02d}.png"
        used = "procedural"
        for prov in providers:
            if prov == "procedural":
                break
            if prov not in AI or not sc.visual_prompt:
                continue
            try:
                img = AI[prov](cfg, f"{sc.visual_prompt}, {cfg.visuals.style_suffix}", seed + i)
                fit_ai_image(img, w, h).save(path)
                used = prov
                break
            except Exception as exc:
                log.warning("Visuals %s (Szene %d): %s", prov, i + 1, str(exc)[:150])
        if used == "procedural":
            procedural_background(w, h, theme, seed * 31 + i, sc.icon).save(path)
        result.append({"path": str(path), "provider": used})
    log.info("Visuals: %d Hintergründe (%s)", len(result), ", ".join(sorted({r['provider'] for r in result})))
    return result
