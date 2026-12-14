"""Stil R „Klötzchen-3D“ für den Story-Renderer: eigener 3D-Look mit Würfel-Köpfen (Blender-Render) und
2D-Gesicht als Aufdruck auf der Kopf-Vorderseite (Mimik, Mund, Blinzeln in Echtzeit).

Aktiv mit `"style": "R"` in der story.json. Schnittstelle wie illus (Stil E): sprite(...), SETS, FOOT, CAST_DEFAULT.
Kein Nachbau einer fremden Spielfigur: eigene Proportionen, eigenes Gesicht, keine Logos.

Blender-Renders landen im Cache `assets/blocky_cache/` (Schlüssel = Hash aus Figur + Variante) und werden nur
neu erzeugt, wenn sie fehlen. Blender: `apt-get install blender` (4.x, Cycles auf CPU).
"""
from __future__ import annotations

import fcntl
import hashlib
import json
import math
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

from PIL import Image, ImageDraw

from .cartoon import SH, SW

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "assets" / "blocky_cache"
SCRIPT = Path(__file__).with_name("blocky_blender.py")

CW, CH = 800, 1000            # Zelle bei k = 1 (Füße bei FOOT, Mitte bei CW/2)
FOOT = 905
BASE_K = 2.0                  # Render-Auflösung = Zelle · BASE_K
PPU = 240                     # Pixel pro Blender-Einheit bei k = 1
CAST_DEFAULT = {"x": 0.5, "y": 1950, "scale": 1.15}
LOOK_DEFAULT = {"skin": "#EDC09A", "hair": "short", "hair_c": "#4A3426", "top": "hoodie", "top_c": "#5E7FA0",
                "top2": "#F1E6CF", "pants_c": "#33415C", "shoe_c": "#2A2A2A"}
BODY_KEYS = ("skin", "hair", "hair_c", "hat_c", "top", "top_c", "top2", "pants_c", "shoe_c", "tag", "scarf", "scarf_c")


def _fig(fig: Optional[Dict]) -> Dict:
    return {**LOOK_DEFAULT, **(fig or {})}


def _pose_name(pose: Optional[Dict]) -> str:
    p = pose or {}
    return f"{p.get('l', 'down')}-{p.get('r', 'down')}"


def _variant(pose: Optional[Dict], step: int, back: bool, prop: Optional[str]) -> Dict:
    name = f"{'back' if back else 'front'}_{_pose_name(pose)}_{int(step) % 3}_{prop or 'none'}"
    return {"name": name, "pose": pose or {}, "step": int(step) % 3, "back": bool(back), "prop": prop}


def _char_dir(fig: Dict) -> Path:
    body = {k: fig.get(k) for k in BODY_KEYS}
    h = hashlib.sha1(json.dumps(body, sort_keys=True).encode()).hexdigest()[:12]
    return CACHE / "chars" / h


def blender_bin() -> str:
    b = shutil.which("blender")
    if not b:
        raise RuntimeError("Stil R braucht Blender (apt-get install blender) – oder einen gefüllten assets/blocky_cache/.")
    return b


def _run(job: Dict) -> None:
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
        json.dump(job, fh)
    r = subprocess.run([blender_bin(), "-b", "--factory-startup", "-P", str(SCRIPT), "--", fh.name],
                       capture_output=True, text=True)
    Path(fh.name).unlink(missing_ok=True)
    if r.returncode != 0:
        raise RuntimeError("Blender-Render fehlgeschlagen:\n" + r.stdout[-2000:] + r.stderr[-2000:])


def ensure_variants(fig: Dict, variants: Iterable[Dict]) -> Path:
    """Rendert fehlende Körper-Varianten einer Figur (ein Blender-Aufruf pro Requisite).

    Mehrere Render-Prozesse können gleichzeitig fragen: eine Datei-Sperre pro Figur sorgt dafür, dass nur einer
    rendert und die anderen danach die fertigen Dateien finden."""
    fig = _fig(fig)
    d = _char_dir(fig)
    d.mkdir(parents=True, exist_ok=True)
    variants = list(variants)
    with open(d / ".lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        faces_p = d / "faces.json"
        faces = json.loads(faces_p.read_text()) if faces_p.exists() else {}
        todo, seen = [], set()
        for v in variants:
            if v["name"] in seen:
                continue
            seen.add(v["name"])
            if not (d / f"{v['name']}.png").exists() or v["name"] not in faces:
                todo.append(v)
        by_prop: Dict[Optional[str], List[Dict]] = {}
        for v in todo:
            by_prop.setdefault(v.get("prop"), []).append(v)
        for prop, vs in by_prop.items():
            tmp = Path(tempfile.mkdtemp(prefix="_new", dir=d))
            try:
                _run({"kind": "char", "fig": {**{k: fig.get(k) for k in BODY_KEYS}, "prop": prop}, "variants": vs,
                      "out": str(tmp), "res": [int(CW * BASE_K), int(CH * BASE_K)], "ppu": PPU * BASE_K,
                      "foot": FOOT * BASE_K, "samples": 28})
                new = json.loads((tmp / "faces.json").read_text())
                for v in vs:
                    (tmp / f"{v['name']}.png").replace(d / f"{v['name']}.png")
                    faces[v["name"]] = new[v["name"]]
                faces_p.write_text(json.dumps(faces))
            finally:
                shutil.rmtree(tmp, ignore_errors=True)
    return d


# ------------------------------------------------------------------ Gesicht (2D-Aufdruck)
INK = (30, 26, 34, 255)


def _face_img(fig: Dict, expr: str, talk: bool, blink: bool, w: int = 520, h: int = 400) -> Image.Image:
    """Gesicht im Rechteck (w×h) – wird danach perspektivisch auf die Kopf-Vorderseite gelegt."""
    S = 3
    im = Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    W, H = w * S, h * S
    ex = {"happy": 0.0, "shocked": 0.0}
    eye_y, eye_dx = 0.38 * H, 0.2 * W
    ew, eh = 0.11 * W, (0.26 if expr != "shocked" else 0.32) * H
    brow_c = tuple(int(x * 0.75) for x in _rgb(fig.get("hair_c", "#4A3426"))) + (255,)
    if fig.get("hair") in ("bald",) or fig.get("old"):
        brow_c = (120, 112, 110, 255)
    # Wangen
    if expr in ("happy", "excited", "smug"):
        for s in (-1, 1):
            cx = W / 2 + s * 0.33 * W
            d.ellipse([cx - 0.07 * W, 0.56 * H, cx + 0.07 * W, 0.68 * H], fill=(240, 120, 120, 90))
    for s in (-1, 1):
        cx = W / 2 + s * eye_dx
        if blink:
            d.arc([cx - ew, eye_y - 0.03 * H, cx + ew, eye_y + 0.1 * H], 200, 340, fill=INK, width=int(0.022 * H))
        elif expr == "happy":
            d.arc([cx - ew * 1.1, eye_y - 0.02 * H, cx + ew * 1.1, eye_y + 0.16 * H], 200, 340, fill=INK, width=int(0.03 * H))
        else:
            d.ellipse([cx - ew / 2 * 1.15, eye_y - eh / 2, cx + ew / 2 * 1.15, eye_y + eh / 2], fill=INK)
            d.ellipse([cx - ew * 0.32, eye_y - eh * 0.36, cx - ew * 0.02, eye_y - eh * 0.06], fill=(255, 255, 255, 255))
        # Augenbrauen
        ang = {"angry": -22, "sad": 20, "worried": 22, "shocked": 0, "sly": -14 if s > 0 else 8, "smug": -10,
               "nervous": 16}.get(expr, 0) * s
        lift = {"shocked": -0.08, "worried": -0.03, "sad": -0.02, "angry": 0.02}.get(expr, 0.0) * H
        by = eye_y - eh / 2 - 0.09 * H + lift
        bw, bh = 0.16 * W, 0.06 * H
        _rot_bar(d, cx, by, bw, bh, ang, brow_c)
    # Brille
    if fig.get("glasses"):
        for s in (-1, 1):
            cx = W / 2 + s * eye_dx
            r = 0.14 * H
            d.ellipse([cx - r * 1.15, eye_y - r, cx + r * 1.15, eye_y + r], outline=(196, 150, 60, 255), width=int(0.018 * H))
        d.line([W / 2 - eye_dx + 0.16 * H, eye_y, W / 2 + eye_dx - 0.16 * H, eye_y], fill=(196, 150, 60, 255), width=int(0.016 * H))
    # Mund
    my, mw = 0.78 * H, 0.26 * W
    if talk:
        oh = 0.15 * H if expr != "shocked" else 0.2 * H
        d.rounded_rectangle([W / 2 - mw * 0.55, my - oh / 2, W / 2 + mw * 0.55, my + oh / 2], radius=int(oh * 0.45), fill=INK)
        d.ellipse([W / 2 - mw * 0.3, my + oh * 0.05, W / 2 + mw * 0.3, my + oh * 0.48], fill=(232, 110, 120, 255))
    elif expr == "shocked":
        d.ellipse([W / 2 - 0.06 * W, my - 0.09 * H, W / 2 + 0.06 * W, my + 0.09 * H], fill=INK)
    elif expr in ("happy", "excited"):
        d.chord([W / 2 - mw * 0.7, my - 0.14 * H, W / 2 + mw * 0.7, my + 0.12 * H], 0, 180, fill=INK)
        d.chord([W / 2 - mw * 0.35, my, W / 2 + mw * 0.35, my + 0.11 * H], 0, 180, fill=(232, 110, 120, 255))
    elif expr in ("sad", "worried", "nervous"):
        d.arc([W / 2 - mw * 0.5, my - 0.02 * H, W / 2 + mw * 0.5, my + 0.14 * H], 200, 340, fill=INK, width=int(0.028 * H))
    elif expr == "angry":
        d.rounded_rectangle([W / 2 - mw * 0.5, my - 0.03 * H, W / 2 + mw * 0.5, my + 0.04 * H], radius=int(0.02 * H), fill=INK)
    elif expr in ("sly", "smug"):
        d.arc([W / 2 - mw * 0.55, my - 0.12 * H, W / 2 + mw * 0.45, my + 0.06 * H], 15, 120, fill=INK, width=int(0.03 * H))
    else:
        d.arc([W / 2 - mw * 0.5, my - 0.1 * H, W / 2 + mw * 0.5, my + 0.05 * H], 30, 150, fill=INK, width=int(0.028 * H))
    # Schnurrbart (über dem Mund)
    if fig.get("mustache"):
        mc = _rgb(fig.get("mustache_c", fig.get("hair_c", "#3A2A20"))) + (255,)
        for s in (-1, 1):
            d.rounded_rectangle([W / 2 + (0 if s > 0 else -0.2 * W), my - 0.24 * H, W / 2 + (0.2 * W if s > 0 else 0),
                                 my - 0.11 * H], radius=int(0.05 * H), fill=mc)
    return im.resize((w, h), Image.LANCZOS)


def _rot_bar(d: ImageDraw.ImageDraw, cx, cy, w, h, ang, fill):
    a = math.radians(ang)
    pts = []
    for (x, y) in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)):
        pts.append((cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a)))
    d.polygon(pts, fill=fill)


def _rgb(h: str) -> Tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _persp_coeffs(dst: List[Tuple[float, float]], src: List[Tuple[float, float]]) -> List[float]:
    """Koeffizienten für Image.transform(PERSPECTIVE): bildet Ziel-Punkte (dst) auf Quell-Punkte (src) ab."""
    import numpy as np
    A, B = [], []
    for (x, y), (u, v) in zip(dst, src):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.append(u)
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y]); B.append(v)
    return list(np.linalg.solve(np.array(A, float), np.array(B, float)))


def apply_face(body: Image.Image, quad, fig: Dict, expr: str, talk: bool, blink: bool) -> Image.Image:
    if not quad:
        return body
    fw, fh = 520, 400
    face = _face_img(fig, expr, talk, blink, fw, fh)
    coeffs = _persp_coeffs([tuple(p) for p in quad], [(0, 0), (fw, 0), (fw, fh), (0, fh)])
    layer = face.transform(body.size, Image.PERSPECTIVE, coeffs, Image.BICUBIC)
    out = body.copy()
    out.alpha_composite(layer)
    return out


# ------------------------------------------------------------------ Schnittstelle wie illus
_BODY: Dict[Tuple, Image.Image] = {}


def sprite(fig: Dict, cid: str, k: float, expr: str = "neutral", talk: bool = False, blink: bool = False, step: int = 0,
           back: bool = False, pose: Optional[Dict] = None, prop: Optional[str] = None, flip: bool = False,
           extra: Optional[Dict] = None) -> Image.Image:
    """Figur als RGBA-Bild (Größe CW·k × CH·k, Füße bei y = FOOT·k, Mitte bei x = CW·k/2)."""
    f = _fig(fig)
    v = _variant(pose, step, back, prop)
    d = ensure_variants(f, [v])
    key = (str(d), v["name"], expr, talk, blink)
    if key not in _BODY:
        if len(_BODY) > 120:
            _BODY.clear()
        body = Image.open(d / f"{v['name']}.png").convert("RGBA")
        quad = json.loads((d / "faces.json").read_text())[v["name"]]["face"]
        _BODY[key] = apply_face(body, quad, f, expr, talk, blink)
    im = _BODY[key].resize((max(1, int(CW * k)), max(1, int(CH * k))), Image.LANCZOS if k < BASE_K else Image.BICUBIC)
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im


def ringing_args(set_args: Dict) -> Dict:
    """Kulissen-Argumente der klingelnden Variante eines Shots mit `klingelt_ab` (Wechsel mitten im Shot)."""
    return {**{k: v for k, v in set_args.items() if k != "klingelt_ab"}, "klingelt": True}


def prepare(plan: Dict, sets: bool = False) -> None:
    """Vorab alle benötigten Körper-Varianten (und mit sets=True die Kulissen) rendern."""
    for sh in plan.get("shots", []):           # Schläfer im Traumbett = Look der Figur "schlaefer" (Standard: ich)
        if sh.get("set") == "traumbett":
            sa = sh.setdefault("set_args", {})
            if "fig" not in sa:
                sa["fig"] = plan.get("characters", {}).get(sa.get("schlaefer", "ich"), {}).get("figure", {})
    if sets:
        for sh in plan.get("shots", []):
            if sh.get("set") in SETS:
                SETS[sh["set"]](**sh.get("set_args", {}))
                if sh.get("set_args", {}).get("klingelt_ab") is not None:      # zweites Bild: ab dann klingelt's
                    SETS[sh["set"]](**ringing_args(sh["set_args"]))
    need: Dict[str, List[Dict]] = {}
    for sh in plan.get("shots", []):
        for c in sh.get("cast", []):
            steps = (0, 1, 2) if c.get("walk") else (0,)
            for st in steps:
                need.setdefault(c["id"], []).append(_variant(c.get("pose"), st, bool(c.get("back")), c.get("prop")))
    for cid, vs in need.items():
        ensure_variants(plan["characters"][cid].get("figure", {}), vs)


# ------------------------------------------------------------------ Kulissen
_SET_EXTRA = ("uhr", "klingelt", "decke", "hand", "bett_x", "blick")


def _set(name: str, seed: int = 0, cam_x: float = 0.0, lens: float = 30.0, floor: float = 1950, fig: Dict = None, **kw):
    extra = {k: kw[k] for k in _SET_EXTRA if k in kw}
    if name == "traumbett":                    # schlafende Hauptfigur im Bett: ihr Look gehört in den Cache-Schlüssel
        fig = fig or {}
        extra["fig"] = hashlib.sha1(json.dumps(fig, sort_keys=True).encode()).hexdigest()[:10]
    base = [name, seed, cam_x, lens, SW, SH, 3] + ([extra] if extra else [])
    key = hashlib.sha1(json.dumps(base, sort_keys=True).encode()).hexdigest()[:12]
    p = CACHE / "sets" / f"{name}_{key}.png"
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p.with_suffix(".lock"), "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if not p.exists():
            tmp = p.with_name(p.stem + ".tmp.png")
            job = {"kind": "set", "name": name, "seed": seed, "cam_x": cam_x, "lens": lens, "out": str(tmp),
                   "res": [SW, SH], "samples": 64, **{k: v for k, v in extra.items() if k != "fig"}}
            if name == "traumbett":
                face = p.with_name(p.stem + "_face.png")
                _face_img(fig, "neutral", False, True).save(face)        # Augen zu
                job.update(fig=fig, face_png=str(face))
            _run(job)
            tmp.replace(p)
    bg = Image.open(p).convert("RGBA")
    return bg, Image.new("RGBA", (SW, SH), (0, 0, 0, 0)), {"cast_default": dict(CAST_DEFAULT), "floor": floor}


def street(**kw):
    return _set("street", **kw)


def busstop(**kw):
    return _set("busstop", **kw)


def traumstrasse(**kw):
    """Wohnstraße mit Riesenwecker am Himmel (uhr "7:00", klingelt); decke=True: Auflösung von oben auf dem Bett."""
    return _set("traumstrasse", **kw)


def traumbett(**kw):
    """Bett auf dem Gehweg mit der schlafenden Hauptfigur (fig, kommt aus prepare), Nachttisch-Wecker; klingelt/hand."""
    return _set("traumbett", **kw)


SETS = {"street": street, "busstop": busstop, "traumstrasse": traumstrasse, "traumbett": traumbett}
