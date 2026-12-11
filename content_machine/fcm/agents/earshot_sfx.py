"""Soundeffekte aus earshot (github.com/Leonxlnx/earshot, MIT).

earshot rendert realistische Effekte lokal auf der CPU aus einem Katalog (viele davon aus gemeinfreien
Aufnahmen gelernt) – kein Modell, kein Download, keine Kosten, die Sounds sind frei nutzbar.

Jeder Effekt wird so verschoben und angeglichen, dass seine Spitze an derselben Stelle liegt und genauso
laut ist wie beim eingebauten Effekt gleichen Typs. Damit bleibt das Timing des Renderers framegenau,
egal welcher Katalog-Sound gewählt ist. Fehlt earshot oder schlägt ein Render fehl, gibt es None zurück
und sound.py nimmt den eingebauten Effekt.
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Dict, Optional

import numpy as np

from ..util import log

ES_SR = 48000

# Effekt-Typ der Pipeline -> earshot-Katalog-ID (per config audio.earshot_map überschreibbar)
DEFAULT_MAP: Dict[str, str] = {
    "whoosh": "whoosh/soft",
    "pop": "pop/soft",
    "impact": "pro_impact/deep",
    "riser": "riser/air",
    "ding": "success/fifth",
    "tick": "tick/soft",
}
TAKES = 4  # verschiedene Takes pro Effekt (Variation ohne endloses Neu-Rendern)

_warned = False


def available() -> bool:
    try:
        import earshot.sounds  # noqa: F401
        return True
    except Exception:
        return False


def _peak(x: np.ndarray) -> tuple:
    env = np.abs(x)
    i = int(env.argmax())
    return i, float(env[i])


@lru_cache(maxsize=128)
def _render(sound_id: str, take: int, sr: int, cache_dir: Optional[str]) -> Optional[np.ndarray]:
    """Mono float32 bei `sr`. Plattencache: <cache_dir>/<id>_<take>_<sr>.npy"""
    global _warned
    path = None
    if cache_dir:
        path = Path(cache_dir) / f"{sound_id.replace('/', '__')}_{take}_{sr}.npy"
        if path.exists():
            return np.load(path)
    try:
        from earshot import sounds as catalogue
        y, _meta = catalogue.render(sound_id, seed=take + 1)
        y = np.asarray(y, np.float64)
        mono = y.mean(axis=1) if y.ndim == 2 else y
        if sr != ES_SR:
            import soxr
            mono = soxr.resample(mono, ES_SR, sr)
        out = mono.astype(np.float32)
    except Exception as e:  # earshot fehlt oder Katalog-ID unbekannt
        if not _warned:
            log.warning("earshot nicht nutzbar (%s) – nehme eingebaute Soundeffekte.", e)
            _warned = True
        return None
    if path is not None:
        path.parent.mkdir(parents=True, exist_ok=True)
        np.save(path, out)
    return out


def matched(kind: str, seed: int, reference: np.ndarray, sr: int, mapping: Optional[Dict[str, str]] = None,
            cache_dir: Optional[str] = None) -> Optional[np.ndarray]:
    """earshot-Effekt mit Spitze und Pegel wie `reference` (der eingebaute Effekt desselben Typs)."""
    sid = (mapping or {}).get(kind) or DEFAULT_MAP.get(kind)
    if not sid:
        return None
    y = _render(sid, seed % TAKES, sr, cache_dir)
    if y is None or not len(y):
        return None
    ri, rp = _peak(reference)
    yi, yp = _peak(y)
    if yp <= 0:
        return None
    y = y * (rp / yp)
    shift = ri - yi
    if shift > 0:
        y = np.concatenate([np.zeros(shift, np.float32), y])
    elif shift < 0:
        y = y[-shift:]
    # sanft ausblenden, falls der Sound sehr lang ist (z. B. Nachhall), damit nichts in die nächste Szene läuft
    limit = max(len(reference), int(0.4 * sr)) + int(0.6 * sr)
    if len(y) > limit:
        y = y[:limit].copy()
        fo = int(0.3 * sr)
        y[-fo:] *= np.linspace(1, 0, fo, dtype=np.float32)
    return y.astype(np.float32)
