"""POV-Story-Produktion: story.json → Stimmen pro Figur → Timeline → Ton-Mix → Video + Caption + Cover.

    python -m fcm story examples/story_kasse.json

Stimmen: edge-tts (online, echte unterschiedliche Stimmen pro Figur) – sonst piper offline mit
Tonhöhen-/Tempoverschiebung pro Figur (ffmpeg rubberband). Soundeffekte: earshot-Katalog-IDs.
"""
from __future__ import annotations

import copy
import re
import shutil
import subprocess
import time
import wave
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from ..agents import earshot_sfx, sound
from ..agents.voice import (SR, EdgeVoice, PiperVoice, _decode_to_array, _resample, _tokens, distribute,
                            split_sentences, trim_silence)
from ..config import Cfg, resolve
from ..render.encode import render_video
from ..util import FcmError, log, read_json, run, slugify, write_json

FPS = 30


# ------------------------------------------------------------------ Stimmen
# Emotion pro Zeile: Sprechtempo (length), Lebendigkeit der Betonung (noise/noise_w), Tonhöhe, Lautstärke
EMOTIONS = {
    "neutral": dict(length=1.0, noise=0.75, noise_w=0.9, pitch=0.0, gain=1.0, edge_rate=0, edge_pitch=0),
    "calm": dict(length=1.06, noise=0.6, noise_w=0.75, pitch=-0.5, gain=0.9, edge_rate=-6, edge_pitch=-3),
    "happy": dict(length=0.94, noise=0.85, noise_w=1.0, pitch=1.0, gain=1.1, edge_rate=6, edge_pitch=6),
    "excited": dict(length=0.86, noise=0.95, noise_w=1.1, pitch=2.0, gain=1.3, edge_rate=12, edge_pitch=12),
    "shocked": dict(length=0.9, noise=1.0, noise_w=1.15, pitch=3.0, gain=1.3, edge_rate=8, edge_pitch=15),
    "angry": dict(length=0.88, noise=0.9, noise_w=1.0, pitch=-0.5, gain=1.45, edge_rate=10, edge_pitch=-4),
    "sad": dict(length=1.18, noise=0.55, noise_w=0.65, pitch=-1.5, gain=0.8, edge_rate=-12, edge_pitch=-8),
    "nervous": dict(length=0.92, noise=1.0, noise_w=1.2, pitch=1.0, gain=0.95, edge_rate=6, edge_pitch=4),
    "sly": dict(length=1.08, noise=0.8, noise_w=0.9, pitch=-1.0, gain=0.85, edge_rate=-4, edge_pitch=-6),
    "whisper": dict(length=1.04, noise=0.6, noise_w=0.8, pitch=0.0, gain=0.55, edge_rate=-4, edge_pitch=-2),
}


def guess_emotion(text: str) -> str:
    t = text.strip()
    if "?!" in t or "!?" in t:
        return "shocked"
    if t.endswith("!"):
        return "excited"
    if "…" in t or "..." in t:
        return "nervous"
    return "neutral"


class Voices:
    def __init__(self, cfg: Cfg, prefer: Optional[str] = None):
        self.cfg = cfg
        self.edge_ok = prefer in (None, "edge") and EdgeVoice(cfg).available()
        self.piper = PiperVoice(cfg)
        if not self.piper.available() and not self.edge_ok:
            raise FcmError("Keine Stimme verfügbar: edge-tts (online) oder piper + Stimme (tools/download_voice.py)")

    _models: Dict[str, object] = {}

    def _piper_model(self, path: str):
        if path not in self._models:
            import logging
            for name in ("piper", "piper_tts"):
                logging.getLogger(name).setLevel(logging.ERROR)
            from piper import PiperVoice as PV
            p = resolve(path)
            if not p.exists():
                log.warning("Stimme %s fehlt (tools/download_voice.py --all) – nehme Standardstimme", path)
                p = resolve(self.cfg.voice.piper_model)
            self._models[path] = PV.load(str(p))
        return self._models[path]

    def _piper(self, text: str, v: Dict, emo: Dict):
        from piper import SynthesisConfig
        voice = self._piper_model(v.get("piper_model", self.cfg.voice.piper_model))
        syn = SynthesisConfig(length_scale=float(self.cfg.voice.piper_length_scale) * emo["length"] * float(v.get("length", 1.0)),
                              noise_scale=emo["noise"], noise_w_scale=emo["noise_w"])
        sr = voice.config.sample_rate
        parts, words, t = [], [], 0.0
        pause = np.zeros(int(0.1 * SR), np.float32)
        for sent in split_sentences(text):
            chunks_ = [c.audio_float_array for c in voice.synthesize(sent, syn_config=syn)]
            if not chunks_:                          # z. B. nur "…" – nichts zu sprechen
                continue
            audio = trim_silence(_resample(np.concatenate(chunks_), sr))
            toks = _tokens(sent)
            try:
                weights = [sum(len(p) for p in voice.phonemize(tok)) + 1.0 for tok in toks]
            except Exception:
                weights = None
            dur = len(audio) / SR
            words += distribute(toks, t, t + dur, weights)
            parts += [audio, pause]
            t += dur + len(pause) / SR
        return (np.concatenate(parts[:-1]) if parts else np.zeros(1, np.float32)), words

    def _edge(self, text: str, v: Dict, emo: Dict = None):
        import asyncio
        import io
        import edge_tts

        async def go():
            e = emo or EMOTIONS["neutral"]
            rate = int(str(v.get("edge_rate", "+8%")).rstrip("%")) + e["edge_rate"]
            pitch = int(str(v.get("edge_pitch", "+0Hz")).rstrip("Hz")) + e["edge_pitch"]
            comm = edge_tts.Communicate(text, voice=v.get("edge", "de-DE-ConradNeural"), rate=f"{rate:+d}%",
                                        pitch=f"{pitch:+d}Hz", boundary="WordBoundary")
            buf, words = io.BytesIO(), []
            async for ch in comm.stream():
                if ch["type"] == "audio":
                    buf.write(ch["data"])
                elif ch["type"] == "WordBoundary":
                    s = ch["offset"] / 1e7
                    words.append((ch["text"], s, s + ch["duration"] / 1e7))
            return buf.getvalue(), words
        data, words = asyncio.run(asyncio.wait_for(go(), timeout=20))
        if len(data) < 2000:
            raise FcmError("edge lieferte kein Audio")
        audio = _decode_to_array(data)
        lead = 0.0
        nz = np.flatnonzero(np.abs(audio) > 0.012)
        if len(nz):
            lead = nz[0] / SR
            audio = audio[nz[0]:nz[-1] + 1]
        return audio, [(w, s - lead, e - lead) for w, s, e in words] or None

    @staticmethod
    def _shift(audio: np.ndarray, pitch: float, tempo: float) -> np.ndarray:
        if abs(pitch) < 0.01 and abs(tempo - 1) < 0.01:
            return audio
        f = 2 ** (pitch / 12)
        p = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0",
                            "-af", f"rubberband=pitch={f:.4f}:tempo={tempo:.4f}:formant=shifted",
                            "-f", "f32le", "-ar", str(SR), "-ac", "1", "pipe:1"],
                           input=audio.astype(np.float32).tobytes(), capture_output=True)
        if p.returncode != 0:
            log.warning("rubberband fehlgeschlagen – Stimme unverändert (%s)", p.stderr.decode()[-200:])
            return audio
        return np.frombuffer(p.stdout, np.float32).copy()

    def speak(self, text: str, v: Dict, emotion: Optional[str] = None) -> Tuple[np.ndarray, List[Tuple[str, float, float]], str]:
        emo = EMOTIONS.get(emotion or guess_emotion(text), EMOTIONS["neutral"])
        gain = emo["gain"] * float(v.get("gain", 1.0))
        if self.edge_ok and v.get("edge"):
            try:
                a, w = self._edge(text, v, emo)
                if not w:
                    w = distribute(text.split(), 0, len(a) / SR)
                return a * gain, w, "edge"
            except Exception as e:
                log.info("edge-tts nicht erreichbar (%s) – weiter mit piper (eigene Stimme pro Figur)", type(e).__name__)
                self.edge_ok = False
        audio, words = self._piper(text, v, emo)
        tempo = float(v.get("tempo", 1.0))
        audio = self._shift(audio, float(v.get("pitch", 0)) + emo["pitch"], tempo)
        audio = trim_silence(audio)
        words = [(w, s / tempo, e / tempo) for w, s, e in words]
        return audio * gain, words, "piper"


def _trim_take(audio: np.ndarray, words: List[Tuple[str, float, float]], pre: float = 0.03, post: float = 0.09,
               rel_db: float = -38.0) -> Tuple[np.ndarray, List[Tuple[str, float, float]]]:
    """Stille vor/nach einem Take abschneiden (ElevenLabs lässt ~0,1 s vorn und ~0,3 s hinten frei).

    Gemessen in 10-ms-Fenstern relativ zur lautesten Stelle; Wort-Timings werden mitverschoben."""
    fr = int(0.01 * SR)
    n = len(audio) // fr
    if n < 3:
        return audio, words
    e = np.sqrt((audio[:n * fr].reshape(n, fr) ** 2).mean(1) + 1e-12)
    act = np.where(20 * np.log10(e / e.max()) > rel_db)[0]
    if not len(act):
        return audio, words
    a = max(0, int((act[0] * 0.01 - pre) * SR))
    b = min(len(audio), int(((act[-1] + 1) * 0.01 + post) * SR))
    y = audio[a:b].astype(np.float32).copy()
    fi, fo = min(len(y), int(0.005 * SR)), min(len(y), int(0.02 * SR))
    y[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)
    y[len(y) - fo:] *= np.linspace(1, 0, fo, dtype=np.float32)
    off, end = a / SR, len(y) / SR
    return y, [(w, min(max(0.0, s - off), end), min(max(0.0, t - off), end)) for w, s, t in words]


def _squeeze_pauses(audio: np.ndarray, words: List[Tuple[str, float, float]], max_pause: float = 0.28,
                    rel_db: float = -40.0) -> Tuple[np.ndarray, List[Tuple[str, float, float]]]:
    """Lange Sprechpausen INNERHALB eines Takes auf `max_pause` kürzen (Erzählstimmen dehnen gern).

    Stille = 10-ms-Fenster unter `rel_db` relativ zur lautesten Stelle; Ränder bleiben (macht _trim_take).
    Die Mitte jeder zu langen Pause fällt weg, 5-ms-Blenden an den Schnitten; Wort-Timings rücken nach."""
    fr = int(0.01 * SR)
    n = len(audio) // fr
    if n < 10 or max_pause <= 0:
        return audio, words
    e = np.sqrt((audio[:n * fr].reshape(n, fr) ** 2).mean(1) + 1e-12)
    quiet = 20 * np.log10(e / e.max()) < rel_db
    cuts: List[Tuple[float, float]] = []
    i = 0
    while i < n:
        if not quiet[i]:
            i += 1
            continue
        j = i
        while j < n and quiet[j]:
            j += 1
        if i > 0 and j < n and (j - i) * 0.01 > max_pause:
            cuts.append((i * 0.01 + max_pause / 2, j * 0.01 - max_pause / 2))
        i = j
    if not cuts:
        return audio, words
    fade = int(0.005 * SR)
    parts, pos = [], 0
    for a, b in cuts + [(len(audio) / SR, None)]:
        seg = audio[pos:int(a * SR)].astype(np.float32).copy()
        if len(seg) > 2 * fade:
            if pos:
                seg[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
            if b is not None:
                seg[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
        parts.append(seg)
        pos = int(b * SR) if b is not None else len(audio)

    def mp(t: float) -> float:
        shift = 0.0
        for a, b in cuts:
            if t >= b:
                shift += b - a
            elif t > a:
                return a - shift
        return t - shift

    return np.concatenate(parts), [(w, mp(s), mp(t)) for w, s, t in words]


def load_take(ref: str, text: str, story_dir: Path, tempo: float = 1.0,
              trim: bool = True, max_pause: float = 0.0) -> Tuple[np.ndarray, List[Tuple[str, float, float]]]:
    """Fertig eingesprochene Zeile (z. B. ElevenLabs-Take) statt TTS.

    Wort-Timings aus `<take>.words.json` ({"words": [[wort, start, ende], ...]}), sonst gleichmäßig verteilt.
    Untertitel zeigen immer den Text aus der story.json (Audio-Tags wie [whispers] stehen nur im Prompt).
    Stille an den Rändern wird abgeschnitten; `tempo` != 1 strafft tonhöhenneutral (rubberband)."""
    path = Path(ref)
    if not path.is_absolute():
        path = story_dir / ref if (story_dir / ref).exists() else resolve(ref)
    if not path.exists():
        raise FcmError(f"Take nicht gefunden: {ref}")
    audio = _decode_to_array(path.read_bytes())
    toks = text.split()
    side = path.with_suffix(".words.json")
    words: List[Tuple[str, float, float]] = []
    if side.exists():
        words = [(w, float(a), float(b)) for w, a, b in read_json(side).get("words", [])]
    if len(words) == len(toks):
        words = [(t, a, b) for t, (_, a, b) in zip(toks, words)]
    elif words:
        words = distribute(toks, words[0][1], words[-1][2])
    else:
        words = distribute(toks, 0.0, len(audio) / SR)
    if trim:
        audio, words = _trim_take(audio, words)
    if max_pause > 0:
        audio, words = _squeeze_pauses(audio, words, max_pause)
    if abs(tempo - 1.0) > 0.005:
        audio = Voices._shift(audio, 0.0, tempo)
        words = [(w, s / tempo, e / tempo) for w, s, e in words]
    return audio, words


# ------------------------------------------------------------------ Hilfen
def chunks(words, max_words=3, max_chars=18) -> List[Dict]:
    out, cur = [], []
    for w in words:
        txt = " ".join(x[0] for x in cur + [w])
        if cur and (len(cur) >= max_words or len(txt) > max_chars):
            out.append(cur)
            cur = []
        cur.append(w)
        if re.search(r"[.!?,…]$", w[0]):
            out.append(cur)
            cur = []
    if cur:
        out.append(cur)
    # Mindeststandzeit ~20 Frames: zu kurze Häppchen (ohne Satzende) mit dem nächsten zusammenlegen
    i = 0
    while i + 1 < len(out):
        c, n = out[i], out[i + 1]
        short = n[0][1] - c[0][1] < 0.67
        joined = " ".join(x[0] for x in c + n)
        if short and not re.search(r"[.!?…]$", c[-1][0]) and len(joined) <= 22 and len(c) + len(n) <= 4:
            out[i] = c + n
            del out[i + 1]
            continue
        i += 1
    res = []
    for i, c in enumerate(out):
        end = out[i + 1][0][1] if i + 1 < len(out) else c[-1][2] + 0.25
        res.append({"text": " ".join(x[0] for x in c), "start": c[0][1], "end": max(end, c[-1][2]),
                    "words": [[x[0], round(x[1], 3), round(x[2], 3)] for x in c]})
    return res


def talk_mask(audio: np.ndarray, fps: int = FPS) -> str:
    hop = SR // fps
    n = max(1, len(audio) // hop)
    rms = np.sqrt(np.mean(audio[: n * hop].reshape(n, hop) ** 2, axis=1)) if len(audio) >= hop else np.zeros(1)
    thr = max(1e-4, float(rms.max()) * 0.22)
    m = rms > thr
    # sehr kurze Lücken schließen (natürlicheres Mundbild), Rhythmus offen/zu beim Sprechen
    out = []
    for i, v in enumerate(m):
        out.append("1" if v and (i % 4 != 3) else "0")
    return "".join(out)


def _loop(x: np.ndarray, n: int, xf: int = 4410) -> np.ndarray:
    if len(x) >= n:
        return x[:n]
    out = np.zeros(n, np.float32)
    pos, xf = 0, min(xf, len(x) // 4)
    ramp = np.linspace(0, 1, xf, dtype=np.float32)
    while pos < n:
        seg = x.copy()
        if pos > 0 and xf:
            seg[:xf] *= ramp
            out[pos:pos + xf] *= 1 - ramp[: max(0, min(xf, n - pos))]
        end = min(n, pos + len(seg))
        out[pos:end] += seg[: end - pos]
        pos += len(seg) - xf
    return out


def sfx_audio(sid: str, take: int, cache: Optional[str]) -> np.ndarray:
    y = earshot_sfx._render(sid, take, SR, cache) if earshot_sfx.available() else None
    if y is None:
        kind = next((k for k in ("whoosh", "impact", "riser", "ding", "tick") if k in sid), "pop")
        y = sound.sfx(kind, take)
    return y


# ------------------------------------------------------------------ Pegel (Skill editing-videos)
# Musik ~20 dB unter der Stimme (beim Sprechen, nach Ducking), Ducking 8 dB, Effekte 15 dB darunter,
# Atmo/Raumton 30 dB darunter. Gain wird aus gemessenen Lautheiten berechnet, nicht geraten:
#     gain = 10 ** ((voice_lufs - under - sound_lufs) / 20)
MIX_DEFAULTS = {"music_under": 20.0, "duck_db": 8.0, "sfx_under": 15.0, "amb_under": 30.0,
                "burp_under": 6.0, "sfx_on_voice_db": 3.0,
                "take_lufs": -19.0, "whisper_under": 4.5, "take_max_gain_db": 9.0}


def _level_take(audio: np.ndarray, emotion: Optional[str], mx: Dict) -> np.ndarray:
    """Takes auf gleiche Dialog-Lautheit bringen (editing-videos: Stimmen angleichen).

    Flüstern bleibt `whisper_under` dB leiser, sonst würde es unter Musik und SFX verschwinden – oder
    unnatürlich laut wirken. Verstärkung ist auf ±`take_max_gain_db` begrenzt."""
    if not np.any(audio):
        return audio
    target = float(mx["take_lufs"]) - (float(mx["whisper_under"]) if emotion == "whisper" else 0.0)
    g = float(np.clip(target - _lufs(audio), -mx["take_max_gain_db"], mx["take_max_gain_db"]))
    return audio * np.float32(10 ** (g / 20))


def _lufs(x: np.ndarray) -> float:
    """Integrierte Lautheit (EBU R128 via pyloudnorm, sonst gegatete RMS-Näherung)."""
    x = np.asarray(x, np.float64)
    if len(x) < int(0.45 * SR):
        x = np.pad(x, (0, int(0.45 * SR) - len(x)))
    try:
        import pyloudnorm  # optional
        v = float(pyloudnorm.Meter(SR).integrated_loudness(x))
        if np.isfinite(v):
            return v
    except Exception:
        pass
    w, h = int(0.4 * SR), int(0.1 * SR)
    blocks = np.array([np.mean(x[i:i + w] ** 2) for i in range(0, len(x) - w + 1, h)]) + 1e-12
    ld = -0.691 + 10 * np.log10(blocks)
    ld = ld[ld > -70]
    if not len(ld):
        return -120.0
    rel = -0.691 + 10 * np.log10(np.mean(10 ** ((ld + 0.691) / 10))) - 10
    ld = ld[ld > rel]
    return float(-0.691 + 10 * np.log10(np.mean(10 ** ((ld + 0.691) / 10))))


def _playing_lufs(y: np.ndarray) -> float:
    """Lautheit eines kurzen Effekts dort, wo er klingt (lautestes 400-ms-Fenster), nicht über die Stille gemittelt."""
    w = int(0.4 * SR)
    if len(y) <= w:
        return _lufs(y[: max(1, len(y))])
    e = np.convolve(y.astype(np.float64) ** 2, np.ones(w) / w, mode="valid")
    i = int(np.argmax(e))
    return _lufs(y[i:i + w])


def _trim_head(y: np.ndarray, rel_db: float = -40.0) -> np.ndarray:
    """Stille am Anfang eines Effekts entfernen, damit der Transient da sitzt, wo er geplant ist."""
    pk = float(np.max(np.abs(y))) if len(y) else 0.0
    if pk <= 0:
        return y
    idx = np.nonzero(np.abs(y) > pk * 10 ** (rel_db / 20))[0]
    return y[max(0, int(idx[0]) - int(0.004 * SR)):] if len(idx) else y


def _gain_for(voice_lufs: float, under: float, sound_lufs: float, cap: float = 4.0) -> float:
    if not np.isfinite(sound_lufs) or sound_lufs < -90:
        return 0.0
    return float(min(cap, 10 ** ((voice_lufs - under - sound_lufs) / 20)))


def load_music(story: Dict, story_path: Path, n: int, duration: float) -> Tuple[np.ndarray, str]:
    """Musikbett: eigene Datei (z. B. real-music-Komposition) oder prozedurale Synth-Musik als Rückfall."""
    mf = story.get("music_file")
    if mf:
        p = Path(mf)
        cands = [p] if p.is_absolute() else [story_path.parent / p, resolve(mf)]
        f = next((c for c in cands if c.exists()), None)
        if f is not None:
            y = _decode_to_array(f.read_bytes())
            y = y[int(float(story.get("music_offset", 0.0)) * SR):]
            if len(y) < n:
                y = _loop(y, n, int(0.5 * SR))
            y = y[:n].copy()
            fade = int(min(1.6, duration / 4) * SR)
            end = int(duration * SR)
            if 0 < fade < end:
                y[end - fade:end] *= np.linspace(1, 0, fade, dtype=np.float32)
                y[end:] = 0
            lic = f.with_name(f.name + ".license.txt").exists() or (f.parent / "LICENSES.txt").exists()
            return y.astype(np.float32), ("own:" if lic else "unlicensed:") + f.name
        log.warning("music_file %s nicht gefunden – nehme Synth-Musik", mf)
    y = sound.synth_music(duration + 1, story.get("music", "curious"), 3).mean(axis=1)[:n]
    return np.pad(y, (0, max(0, n - len(y)))).astype(np.float32), f"synth:{story.get('music', 'curious')}"


def punch_stops(n: int, times: List[Tuple[float, float]], depth: float = 0.12, ramp: float = 0.06) -> np.ndarray:
    """Comedy-Timing: Musik setzt kurz vor der Pointe aus und kommt danach wieder (Kurve 0..1)."""
    g = np.ones(n, np.float32)
    r = max(1, int(ramp * SR))
    for a, b in times:
        i, j = int(max(0, a) * SR), int(b * SR)
        if j <= i:
            continue
        g[i:j] = np.minimum(g[i:j], depth)
        k0 = max(0, i - r)
        g[k0:i] = np.minimum(g[k0:i], np.linspace(1, depth, i - k0, dtype=np.float32))
        k1 = min(n, j + r)
        g[j:k1] = np.minimum(g[j:k1], np.linspace(depth, 1, k1 - j, dtype=np.float32))
    return g


def normalize(src: Path, dst: Path, target: float, tp: float) -> None:
    """Zweistufig: messen, dann linear verstärken + Limiter (genauer als einstufiges loudnorm)."""
    import json as _json
    st = dst.with_name(dst.stem + "_st.wav")
    run(["ffmpeg", "-y", "-v", "error", "-i", src, "-af", "pan=stereo|c0=c0|c1=c0", "-ar", "48000", st])
    src = st
    p = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(src), "-af", f"loudnorm=I={target}:TP={tp}:print_format=json",
                        "-f", "null", "-"], capture_output=True, text=True)
    m = _json.loads(p.stderr[p.stderr.rindex("{"):])
    gain = target - float(m["input_i"])
    lim = 10 ** ((tp - 0.7) / 20)          # Reserve: AAC-Kodierung hebt Inter-Sample-Peaks an (Ziel ≤ -1 dBTP)
    run(["ffmpeg", "-y", "-v", "error", "-i", src, "-af", f"volume={gain:.2f}dB,alimiter=limit={lim:.3f}:level=false",
         "-ac", "2", "-ar", "48000", dst])


# ------------------------------------------------------------------ Produktion
def produce(story_path: Path, cfg: Cfg, out_root: Optional[Path] = None, fast: bool = False,
            prefer_voice: Optional[str] = None, keep_work: bool = False) -> Dict:
    t0 = time.time()
    story_path = Path(story_path)
    story = read_json(story_path)
    chars = story["characters"]
    pov_id = next((k for k, v in chars.items() if v.get("pov")), None)
    slug = slugify(story.get("title", "story"))
    out = (out_root or resolve(cfg.export.output_dir)) / f"story_{time.strftime('%Y-%m-%d_%H%M%S')}_{slug}"
    work = out / "work"
    work.mkdir(parents=True, exist_ok=True)
    voices = Voices(cfg, prefer_voice)
    cache = str(resolve(cfg.audio.get("earshot_cache", "data/cache/earshot")))

    plan_shots, events, providers = [], [], set()
    mx = {**MIX_DEFAULTS, **story.get("mix", {})}
    level = bool(story.get("take_level", True))
    punch_windows: List[Tuple[float, float]] = []
    voice_parts: List[Tuple[float, np.ndarray]] = []
    tracker_steps: List[Dict] = []
    t = 0.35
    for si, sh in enumerate(story["shots"]):
        s = copy.deepcopy(sh)
        s["start"] = t
        lines = []
        for li, ln in enumerate(sh.get("lines", [])):
            who = ln["who"]
            v = chars[who].get("voice", {})
            if ln.get("take"):
                audio, words = load_take(ln["take"], ln["text"], story_path.parent,
                                         float(ln.get("tempo", story.get("take_tempo", 1.0))),
                                         max_pause=float(story.get("take_max_pause", 0.0)))
                if level:
                    audio = _level_take(audio, ln.get("emotion"), mx)
                audio = audio * float(v.get("gain", 1.0)) * float(ln.get("gain", 1.0))
                prov = story.get("take_source", "take")
            else:
                audio, words, prov = voices.speak(ln["text"], v, ln.get("emotion"))
            providers.add(prov)
            st = t + float(ln.get("pause", 0.12))
            dur = len(audio) / SR
            voice_parts.append((st, audio))
            wabs = [(w, st + a, st + b) for w, a, b in words]
            lines.append({"who": who, "text": ln["text"], "start": st, "end": st + dur, "talk": talk_mask(audio),
                          "chunks": chunks(wabs), "expr": ln.get("expr", {}), "lip": ln.get("lip"),
                          "keywords": ln.get("keywords", []), "change": ln.get("change")})
            if ln.get("bid"):                              # Gebots-Tracker: neuer Stand ab dieser Zeile
                bid = dict(ln["bid"])
                bid["at"] = st + float(bid.pop("delay", 0.0))
                tracker_steps.append(bid)
            if ln.get("punch"):
                s.setdefault("punches", []).append(st)
                punch_windows.append((st - 0.22, st + min(dur, 1.6) + 0.1))
            t = st + dur + float(ln.get("gap", 0.18))
            if ln.get("burp"):                             # Rülpser nach der Zeile (z. B. mitten im Satz geteilt)
                events.append((t, "burp/person", float(ln.get("burp_gain", 0.85)), si * 10 + 7 + len(lines)))
                s.setdefault("shakes", []).append(t + 0.05)
                t += float(ln.get("burp_len", 0.75))
        t = max(t + float(sh.get("hold", 0.25)), s["start"] + float(sh.get("min", 0)))
        s["end"] = t
        s["lines"] = lines
        for k, e in enumerate(sh.get("sfx", [])):
            base = lines[e["line"]]["start"] if "line" in e and e["line"] < len(lines) else s["start"]
            at = base + float(e.get("at", 0))
            if "line" not in e and float(e.get("at", 0)) < 0.05:
                at = max(0.0, at - 0.08)            # Transient 2–4 Frames vor dem Bildwechsel (editing-videos)
            events.append((at, e["id"], float(e.get("gain", 0.7)), si * 10 + k))
            if e.get("shake"):
                s.setdefault("shakes", []).append(at)
            if e.get("confetti"):
                s.setdefault("confetti", []).append(at)
        s.pop("sfx", None)
        plan_shots.append(s)

    poll = None
    if story.get("poll"):
        poll = dict(story["poll"])
        poll["start"] = t
        pv = poll.get("say")
        pdur = 4.8
        if pv:
            who = poll.get("voice", pov_id) or next(iter(chars))
            if poll.get("take"):
                audio, _ = load_take(poll["take"], pv, story_path.parent, float(story.get("take_tempo", 1.0)),
                                     max_pause=float(story.get("take_max_pause", 0.0)))
                if level:
                    audio = _level_take(audio, poll.get("emotion"), mx)
            else:
                audio, _, _ = voices.speak(pv, chars[who].get("voice", {}), poll.get("emotion", "excited"))
            voice_parts.append((t + 0.4, audio))
            pdur = max(pdur, 0.4 + len(audio) / SR + 1.6)
        events.append((t, "whoosh/soft", 0.6, 999))
        events.append((t + 0.35, "pop/soft", 0.5, 998))
        events.append((t + 0.6, "pop/soft", 0.5, 997))
        t += pdur
    duration = t

    # ---------------------------------------------------------- Ton
    n = int(duration * SR) + SR
    vo = np.zeros(n, np.float32)
    for st, a in voice_parts:
        i = int(st * SR)
        vo[i:i + len(a)] += a[: max(0, n - i)]
    mx = {**MIX_DEFAULTS, **story.get("mix", {})}
    voice_lufs = _lufs(vo[np.abs(vo) > 0] if np.any(vo) else vo)
    vact = sound.duck_curve(vo, 0.0)                     # 0 wo gesprochen wird, 1 in Pausen
    fx = np.zeros(n, np.float32)
    for i, (at, sid, gain, take) in enumerate(events):
        y = _trim_head(sfx_audio(sid, take, cache))
        under = mx["burp_under"] if sid.startswith("burp") else mx["sfx_under"]
        a = int(max(0, at) * SR)
        if a < n and float(np.min(vact[a:a + int(0.5 * SR)] if a + 1 < n else [1])) < 0.5:
            under += mx["sfx_on_voice_db"]                  # nie gegen die Stimme kämpfen
        g = _gain_for(voice_lufs, under, _playing_lufs(y)) * (gain / 0.7)
        fx[a:a + len(y)] += y[: max(0, n - a)] * g
    amb_ids = story.get("ambience", ["room_tone/quiet", "fridge/hum"])
    amb = np.zeros(n, np.float32)
    for k, aid in enumerate(amb_ids):
        y = _loop(sfx_audio(aid, k, cache), n)
        amb += y * _gain_for(voice_lufs, mx["amb_under"] + 3.0 * (len(amb_ids) > 1), _lufs(y))
    music, music_src = load_music(story, story_path, n, duration)
    duck = 10 ** (-mx["duck_db"] / 20)
    music *= _gain_for(voice_lufs, mx["music_under"] - mx["duck_db"], _lufs(music[: int(duration * SR)]))
    music *= sound.duck_curve(vo, duck) * float(story.get("music_volume", 1.0))
    if story.get("music_stop_on_punch") and punch_windows:
        music *= punch_stops(n, punch_windows)
    mix = vo + fx + amb + music
    levels = {"voice_lufs": round(voice_lufs, 1), "music": music_src,
              "music_under_voice_db": round(voice_lufs - _lufs(music[vact < 0.5]) if np.any(vact < 0.5) else 0, 1),
              "amb_under_voice_db": round(voice_lufs - _lufs(amb), 1), "sfx_events": len(events)}
    log.info("Mix-Pegel: %s", levels)
    mix = mix[: int(duration * SR)]
    mix /= max(1.0, float(np.max(np.abs(mix))) / 0.97)
    raw = work / "mix_raw.wav"
    with wave.open(str(raw), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes())
    audio_path = work / "mix.wav"
    normalize(raw, audio_path, float(cfg.audio.target_lufs), float(cfg.audio.true_peak))

    # ---------------------------------------------------------- Bild
    title = story.get("title", "")
    tl = []
    for word in [w for w in title.split(" ") if w]:   # geschütztes Leerzeichen (\u00a0) hält Wörter zusammen
        if tl and len(tl[-1] + " " + word) <= 22:
            tl[-1] += " " + word
        else:
            tl.append(word)
    plan = {"renderer": "story", "w": 1080, "h": 1920, "fps": FPS, "duration": duration,
            "characters": chars, "pov": story.get("pov_look", {}), "shots": plan_shots, "poll": poll,
            "caption_y": story.get("caption_y", 0.63), "karaoke": story.get("karaoke", True),
            "style": story.get("style"), "caption_upper": story.get("caption_upper", story.get("style") == "E"),
            "tracker": {**story.get("tracker", {}), "steps": tracker_steps} if tracker_steps else None,
            "title_card": {"lines": tl, "chip": f"TEIL {story['part']}" if story.get("part") else "", "until": 3.2,
                           "y": float(story.get("title_y", 0.17))}
            if title else None}
    plan_path = write_json(work / "plan.json", plan)
    video = out / f"{slug}.mp4"
    if plan.get("style") == "R":                       # Blender-Renders einmal im Hauptprozess, nicht pro Segment
        from . import blocky
        blocky.prepare(plan, sets=True)
    render_video(plan, plan_path, audio_path, video, crf=23 if fast else 19, preset="veryfast" if fast else "medium")
    run(["ffmpeg", "-y", "-v", "error", "-ss", "1.2", "-i", video, "-frames:v", "1", "-q:v", "3", out / "cover.jpg"])
    tags = story.get("hashtags", ["#pov", "#storytime", "#fyp"])
    caption = (f"{title}" + (f" (Teil {story['part']})" if story.get("part") else "")
               + (f" {story['comment_prompt']}" if story.get("comment_prompt") else "")
               + (f" {story['caption_note']}" if story.get("caption_note") else "") + "\n" + " ".join(tags))
    (out / "caption.txt").write_text(caption + "\n", encoding="utf-8")
    shutil.copy(story_path, out / "story.json")
    if not keep_work:
        shutil.rmtree(out / "segments", ignore_errors=True)
        shutil.rmtree(work, ignore_errors=True)
    info = {"video": str(video), "duration": round(duration, 2), "voices": sorted(providers),
            "sfx": "earshot" if earshot_sfx.available() else "builtin", "levels": levels,
            "music_source": "own" if music_src.startswith("own:") else ("synth" if music_src.startswith("synth")
                                                                        else music_src),
            "seconds": round(time.time() - t0, 1)}
    write_json(out / "info.json", info)
    log.info("STORY FERTIG in %.0fs: %s (%.1fs, Stimmen: %s)", info["seconds"], video, duration, ", ".join(info["voices"]))
    return info
