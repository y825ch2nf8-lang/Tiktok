"""Sounddesign: Musik (eigene Dateien oder eingebauter Synthesizer), Soundeffekte an Schnitten,
Ducking der Musik unter der Stimme und Lautheits-Normalisierung auf -14 LUFS (TikTok/Shorts).

Alles wird lokal erzeugt – keine Lizenzprobleme. Eigene, lizenzfreie Musik (z. B. aus der
YouTube Audio Library) einfach nach assets/music/<stimmung>_*.mp3 legen.
"""
from __future__ import annotations

import random
import subprocess
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np

from ..config import Cfg, resolve
from ..models import Script, VoiceTrack
from ..util import FcmError, log, run
from . import earshot_sfx
from .voice import SR, _decode_to_array, write_wav

NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
MOODS = {
    # (bpm, [(root, minor?)...], Oktave)
    "curious": (100, [("A", True), ("F", False), ("C", False), ("G", False)]),
    "dark": (84, [("D", True), ("A#", False), ("G", True), ("A", False)]),
    "upbeat": (118, [("C", False), ("G", False), ("A", True), ("F", False)]),
}


def _freq(semi_from_a4: float) -> float:
    return 440.0 * 2 ** (semi_from_a4 / 12)


def _chord(root: str, minor: bool, octave: int = 3) -> List[float]:
    base = NOTE[root] - 9 + (octave - 4) * 12
    return [_freq(base + iv) for iv in ((0, 3, 7, 12) if minor else (0, 4, 7, 12))]


def _saw(f: float, t: np.ndarray, harmonics: int = 7) -> np.ndarray:
    out = np.zeros_like(t)
    for n in range(1, harmonics + 1):
        out += np.sin(2 * np.pi * f * n * t) / n * (0.85 ** n)
    return out


def synth_music(duration: float, mood: str, seed: int = 0) -> np.ndarray:
    """Erzeugt einen ruhigen Lo-Fi/Doku-Beat. Rückgabe: Stereo float32 (N, 2)."""
    rnd = random.Random(seed)
    bpm, prog = MOODS.get(mood, MOODS["curious"])
    beat = 60 / bpm
    bar = beat * 4
    n = int(duration * SR) + SR
    t = np.arange(n) / SR
    L, R = np.zeros(n, np.float32), np.zeros(n, np.float32)

    # Pad: Akkord pro 2 Takte, leicht verstimmt -> Stereobreite
    seg = 2 * bar
    for k in range(int(np.ceil(duration / seg)) + 1):
        root, minor = prog[k % len(prog)]
        a, b = int(k * seg * SR), min(n, int((k + 1) * seg * SR))
        if a >= n:
            break
        tt = t[a:b] - t[a]
        env = np.minimum(1, tt / 0.6) * np.minimum(1, (seg - tt) / 0.4)
        for f in _chord(root, minor):
            L[a:b] += (_saw(f * 0.998, tt) * env * 0.05).astype(np.float32)
            R[a:b] += (_saw(f * 1.002, tt) * env * 0.05).astype(np.float32)
        # Bass
        bf = _chord(root, minor, 2)[0]
        bass = np.sin(2 * np.pi * bf * tt) * env * 0.16
        L[a:b] += bass
        R[a:b] += bass

    # Arpeggio-Pluck auf Achteln
    step = beat / 2
    for k in range(int(duration / step)):
        root, minor = prog[int(k * step / seg) % len(prog)]
        notes = _chord(root, minor, 5)
        f = notes[[0, 1, 2, 3, 2, 1][k % 6]] if rnd.random() > 0.15 else None
        if f is None:
            continue
        a = int(k * step * SR)
        ln = min(int(0.45 * SR), n - a)
        tt = np.arange(ln) / SR
        tone = (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt * 9) * 0.05
        pan = 0.5 + 0.35 * np.sin(k * 0.7)
        L[a:a + ln] += tone * (1 - pan)
        R[a:a + ln] += tone * pan

    # Drums: Kick auf 1 und 3, Hi-Hat auf Achteln, Sidechain-Pumpen
    pump = np.ones(n, np.float32)
    rng = np.random.default_rng(seed)
    for k in range(int(duration / beat) + 1):
        a = int(k * beat * SR)
        if a >= n:
            break
        if k % 2 == 0:
            ln = min(int(0.35 * SR), n - a)
            tt = np.arange(ln) / SR
            fr = 45 + 75 * np.exp(-tt * 30)
            kick = np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-tt * 9) * 0.32
            L[a:a + ln] += kick
            R[a:a + ln] += kick
            pl = min(int(beat * SR), n - a)
            pump[a:a + pl] = np.minimum(pump[a:a + pl], 0.55 + 0.45 * np.minimum(1, np.arange(pl) / (0.22 * SR)))
        for half in (0, 0.5):
            h = int((k + half) * beat * SR)
            ln = min(int(0.05 * SR), n - h)
            if ln > 0:
                nz = np.diff(rng.normal(0, 1, ln + 1)).astype(np.float32) * np.exp(-np.arange(ln) / SR * 80) * 0.025
                L[h:h + ln] += nz
                R[h:h + ln] += nz * 0.8
    st = np.stack([L * pump, R * pump], axis=1)[: int(duration * SR)]
    return st / (np.max(np.abs(st)) or 1) * 0.8


def load_music_file(cfg: Cfg, mood: str, duration: float, seed: int) -> Optional[np.ndarray]:
    files = sorted(p for p in resolve("assets/music").glob("*") if p.suffix.lower() in (".mp3", ".wav", ".m4a", ".ogg"))
    if not files:
        return None
    pref = [p for p in files if p.stem.lower().startswith(mood)] or files
    path = random.Random(seed).choice(pref)
    p = subprocess.run(["ffmpeg", "-v", "error", "-stream_loop", "-1", "-i", str(path), "-t", f"{duration:.2f}",
                        "-f", "f32le", "-ac", "2", "-ar", str(SR), "pipe:1"], capture_output=True)
    if p.returncode != 0:
        return None
    log.info("Musik: %s", path.name)
    load_music_file.last = path
    return np.frombuffer(p.stdout, np.float32).reshape(-1, 2).copy()


def music_license(path: Path) -> str:
    """Eigene Musikdateien brauchen einen Lizenznachweis (<datei>.license.txt oder Eintrag in
    assets/music/LICENSES.txt), sonst blockiert die Qualitätskontrolle (Urheberrecht)."""
    if path.with_suffix(path.suffix + ".license.txt").exists() or path.with_suffix(".license.txt").exists():
        return "licensed"
    lic = path.parent / "LICENSES.txt"
    if lic.exists() and path.name in lic.read_text(encoding="utf-8", errors="ignore"):
        return "licensed"
    return "unlicensed_file"


# ------------------------------------------------------------------ Soundeffekte
def _noise(n: int, seed: int) -> np.ndarray:
    return np.random.default_rng(seed).normal(0, 1, n).astype(np.float32)


def _smooth(x: np.ndarray, k: int) -> np.ndarray:
    return np.convolve(x, np.ones(k) / k, mode="same").astype(np.float32) if k > 1 else x


def sfx(kind: str, seed: int = 0) -> np.ndarray:
    if kind == "whoosh":
        n = int(0.45 * SR)
        t = np.arange(n) / SR
        nz = _noise(n, seed)
        lo, hi = _smooth(nz, 40), _smooth(nz, 6) - _smooth(nz, 40)
        sweep = np.sin(np.pi * t / t[-1]) ** 2
        mix = lo * (1 - t / t[-1]) + hi * (t / t[-1]) * 1.6
        return mix * sweep * 0.9
    if kind == "pop":
        n = int(0.12 * SR)
        t = np.arange(n) / SR
        return (np.sin(2 * np.pi * (900 - 2600 * t) * t) * np.exp(-t * 38)).astype(np.float32) * 0.7
    if kind == "impact":
        n = int(1.1 * SR)
        t = np.arange(n) / SR
        boom = np.sin(2 * np.pi * np.cumsum(38 + 90 * np.exp(-t * 14)) / SR) * np.exp(-t * 3.2)
        crack = _smooth(_noise(n, seed), 3) * np.exp(-t * 28) * 0.5
        return ((boom + crack) * 0.9).astype(np.float32)
    if kind == "riser":
        n = int(1.4 * SR)
        t = np.arange(n) / SR
        env = (t / t[-1]) ** 2
        tone = np.sin(2 * np.pi * np.cumsum(200 + 900 * (t / t[-1]) ** 2) / SR) * 0.25
        nz = (_smooth(_noise(n, seed), 4)) * 0.6
        return ((tone + nz) * env * 0.7).astype(np.float32)
    if kind == "ding":
        n = int(1.2 * SR)
        t = np.arange(n) / SR
        return ((np.sin(2 * np.pi * 1318 * t) + 0.5 * np.sin(2 * np.pi * 1975 * t)) * np.exp(-t * 4) * 0.45).astype(np.float32)
    if kind == "tick":
        n = int(0.03 * SR)
        t = np.arange(n) / SR
        return (np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 200) * 0.35).astype(np.float32)
    raise ValueError(kind)


def _add(buf: np.ndarray, x: np.ndarray, at: float, gain: float) -> None:
    a = int(max(0, at) * SR)
    if a >= len(buf):
        return
    x = x[: len(buf) - a]
    buf[a:a + len(x)] += x * gain


def sfx_source(cfg: Optional[Cfg] = None):
    """Liefert get(kind, seed) -> Effekt. earshot, wenn konfiguriert und installiert, sonst eingebaut."""
    a = dict(cfg.get("audio", {})) if cfg else {}
    use_es = a.get("sfx_provider", "builtin") == "earshot" and earshot_sfx.available()
    mapping = dict(a.get("earshot_map") or {})
    cache = str(resolve(a["earshot_cache"])) if a.get("earshot_cache") else None

    def get(kind: str, seed: int = 0) -> np.ndarray:
        ref = sfx(kind, seed)
        if use_es:
            es = earshot_sfx.matched(kind, seed, ref, SR, mapping, cache)
            if es is not None:
                return es
        return ref
    get.provider = "earshot" if use_es else "builtin"
    return get


def sfx_track(script: Script, duration: float, words: List[dict], cfg: Optional[Cfg] = None) -> np.ndarray:
    sfx = sfx_source(cfg)
    buf = np.zeros(int(duration * SR) + SR, np.float32)
    for i, s in enumerate(script.scenes):
        kind = s.sfx
        if i > 0:
            _add(buf, sfx("whoosh", i), s.start - 0.22, 0.55)          # Whoosh auf jedem Schnitt
        if kind == "impact" or (i == 0 and not kind):
            _add(buf, sfx("impact", i), s.start + (0.02 if i else 0.05), 0.8)
        if kind == "riser" and i + 1 < len(script.scenes):
            nxt = script.scenes[i + 1].start
            _add(buf, sfx("riser", i), nxt - 1.4, 0.5)
        if kind == "ding" or s.layout == "cta":
            _add(buf, sfx("ding", i), s.start + 0.25, 0.5)
        if s.layout in ("hook", "fact", "compare", "quote") and kind not in ("impact",):
            _add(buf, sfx("pop", i), s.start + 0.08, 0.45)
        if s.layout == "number":
            for k in range(12):
                _add(buf, sfx("tick", k), s.start + 0.05 + k * 0.075, 0.35)
            _add(buf, sfx("pop", i), s.start + 0.95, 0.6)
        if s.layout in ("list", "chart"):
            for k in range(len(s.items[:5])):
                _add(buf, sfx("pop", i + k), s.start + 0.25 + k * 0.5, 0.35)
    return buf[: int(duration * SR)]


# ------------------------------------------------------------------ Mix
def duck_curve(voice: np.ndarray, amount: float) -> np.ndarray:
    win = int(0.05 * SR)
    pad = (-len(voice)) % win
    rms = np.sqrt(np.mean(np.pad(voice, (0, pad)).reshape(-1, win) ** 2, axis=1))
    active = (rms > 0.02).astype(np.float32)
    # Attack schnell, Release langsam
    sm = np.zeros_like(active)
    level = 0.0
    for k, a in enumerate(active):
        level = level + (a - level) * (0.6 if a > level else 0.12)
        sm[k] = level
    gain = 1 - (1 - amount) * sm
    return np.repeat(gain, win)[: len(voice)].astype(np.float32)


def mix(script: Script, voice: VoiceTrack, cfg: Cfg, out_dir: Path, seed: int = 0) -> Dict[str, str]:
    a = cfg.audio
    vo = _decode_to_array(Path(voice.path).read_bytes())
    dur = len(vo) / SR
    mood = script.music_mood or ("dark" if script.category in ("Geschichte", "Psychologie") else "curious")
    if a.music_mood != "auto":
        mood = a.music_mood
    music, source = None, "none"
    if a.music:
        load_music_file.last = None
        music = load_music_file(cfg, mood, dur, seed)
        source = music_license(load_music_file.last) if music is not None else "synth"
        if music is None:
            music = synth_music(dur, mood, seed)
        music = music[: len(vo)]
        if len(music) < len(vo):
            music = np.pad(music, ((0, len(vo) - len(music)), (0, 0)))
        fade = np.ones(len(vo), np.float32)
        fi, fo = int(0.8 * SR), int(1.5 * SR)
        fade[:fi] = np.linspace(0, 1, fi)
        fade[-fo:] = np.linspace(1, 0, fo)
        music = music * (duck_curve(vo, float(a.duck_amount)) * fade * float(a.music_volume))[:, None]
    words = [w.__dict__ for w in voice.words]
    fx = sfx_track(script, dur, words, cfg) * float(a.sfx_volume) if a.sfx else np.zeros(len(vo), np.float32)
    fx = np.pad(fx, (0, max(0, len(vo) - len(fx))))[: len(vo)]
    mono = vo + fx
    st = np.stack([mono, mono], axis=1)
    if music is not None:
        st = st + music
    st = st / max(1.0, float(np.max(np.abs(st))) / 0.97)
    raw = out_dir / "mix_raw.wav"
    pcm = (np.clip(st, -1, 1) * 32767).astype(np.int16)
    import wave
    with wave.open(str(raw), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    final = out_dir / "mix.wav"
    run(["ffmpeg", "-y", "-v", "error", "-i", raw, "-af",
         f"loudnorm=I={a.target_lufs}:TP={a.true_peak}:LRA=9", "-ar", "48000", final])
    provider = sfx_source(cfg).provider if a.sfx else "aus"
    log.info("Sounddesign: Musik=%s (%s), SFX=%s, Ziel %s LUFS", "an" if music is not None else "aus", mood,
             provider, a.target_lufs)
    return {"path": str(final), "music_mood": mood, "sfx_provider": provider, "music_source": source}
