"""Voiceover-Agent (Werkzeugseite): Text -> Sprache + Wort-Zeitstempel.

Jede Szene wird einzeln synthetisiert -> exakte Szenengrenzen für Schnitte/Animationen.
Wort-Timing:
  edge        exakte WordBoundary-Zeitstempel vom Dienst
  elevenlabs  exakte Zeichen-Zeitstempel (with-timestamps-Endpunkt)
  piper/espeak  Satz für Satz synthetisiert, Stille abgeschnitten, Wörter nach Phonem-/Zeichenlänge verteilt
"""
from __future__ import annotations

import asyncio
import base64
import io
import re
import shutil
import subprocess
import tempfile
import wave
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import requests

from ..config import Cfg, resolve, secret
from ..models import Script, VoiceTrack, Word
from ..util import FcmError, log, run

SR = 44100  # Ausgabe-Samplerate


# ---------------------------------------------------------------- Audio-Helfer
def _decode_to_array(data: bytes) -> np.ndarray:
    """Beliebiges Audioformat (mp3/wav) -> float32 mono @ SR, via ffmpeg."""
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-f", "f32le", "-ac", "1", "-ar", str(SR), "pipe:1"],
                       input=data, capture_output=True)
    if p.returncode != 0:
        raise FcmError(f"Audio-Dekodierung fehlgeschlagen: {p.stderr.decode()[-300:]}")
    return np.frombuffer(p.stdout, dtype=np.float32).copy()


def _resample(x: np.ndarray, sr: int) -> np.ndarray:
    if sr == SR:
        return x.astype(np.float32)
    n = int(round(len(x) * SR / sr))
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def trim_silence(x: np.ndarray, thresh: float = 0.012) -> np.ndarray:
    idx = np.where(np.abs(x) > thresh)[0]
    if len(idx) == 0:
        return x
    a, b = max(0, idx[0] - int(0.02 * SR)), min(len(x), idx[-1] + int(0.04 * SR))
    return x[a:b]


def write_wav(path: Path, x: np.ndarray, sr: int = SR) -> None:
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def pronounce(text: str, table: Optional[Dict[str, str]]) -> str:
    """Aussprache-Wörterbuch (voice.pronounce): nur die Stimme hört „Plehreit“, die Untertitel zeigen „Playwright“."""
    for k, v in sorted((table or {}).items(), key=lambda kv: -len(kv[0])):
        text = re.sub(rf"(?<![\w]){re.escape(k)}(?![\w])", v, text, flags=re.I)
    return text


def _tokens(text: str) -> List[str]:
    return [t for t in text.split() if re.search(r"\w", t)]


def distribute(tokens: List[str], start: float, end: float, weights: Optional[List[float]] = None) -> List[Tuple[str, float, float]]:
    """Verteilt Wörter proportional zur Länge (Phoneme/Zeichen) auf [start, end]."""
    if not tokens:
        return []
    w = weights or [max(2, len(re.sub(r"\W", "", t))) + 1.5 for t in tokens]
    total = sum(w)
    out, t = [], start
    for tok, wi in zip(tokens, w):
        d = (end - start) * wi / total
        out.append((tok, t, t + d))
        t += d
    return out


def split_sentences(text: str) -> List[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?…:;])\s+", text.strip()) if s.strip()]


# ---------------------------------------------------------------- Provider
class Provider:
    name = "base"
    exact_timing = False

    def __init__(self, cfg: Cfg) -> None:
        self.cfg = cfg
        self.v = cfg.voice

    def available(self) -> bool:
        return True

    def speak(self, text: str) -> Tuple[np.ndarray, Optional[List[Tuple[str, float, float]]]]:
        """-> (audio float32 @ SR, optionale exakte Wortzeiten relativ zum Clipstart)"""
        raise NotImplementedError


class EdgeVoice(Provider):
    """Microsoft Edge Neural-Stimmen: gratis, online, exakte Wortzeiten. Paket: edge-tts (rany2/edge-tts)."""
    name = "edge"
    exact_timing = True

    def available(self) -> bool:
        try:
            import edge_tts  # noqa: F401
            return True
        except ImportError:
            return False

    def speak(self, text):
        import edge_tts

        async def go():
            kw = dict(voice=self.v.edge_voice, rate=self.v.edge_rate)
            try:
                comm = edge_tts.Communicate(text, boundary="WordBoundary", **kw)
            except TypeError:
                comm = edge_tts.Communicate(text, **kw)
            buf, words = io.BytesIO(), []
            async for ch in comm.stream():
                if ch["type"] == "audio":
                    buf.write(ch["data"])
                elif ch["type"] == "WordBoundary":
                    s = ch["offset"] / 1e7
                    words.append((ch["text"], s, s + ch["duration"] / 1e7))
            return buf.getvalue(), words

        data, words = asyncio.run(asyncio.wait_for(go(), timeout=60))
        if len(data) < 2000:
            raise FcmError("Edge-TTS lieferte kein Audio")
        return _decode_to_array(data), words or None


class PiperVoice(Provider):
    """Piper (offline, schnell). Stimmen: rhasspy/piper-voices. Standard: Thorsten (CC0)."""
    name = "piper"
    _voice = None

    def available(self) -> bool:
        try:
            import piper  # noqa: F401
        except ImportError:
            return False
        return resolve(self.v.piper_model).exists()

    def _load(self):
        if PiperVoice._voice is None:
            import logging
            for name in ("piper", "piper_tts"):
                logging.getLogger(name).setLevel(logging.ERROR)
            from piper import PiperVoice as PV
            PiperVoice._voice = PV.load(str(resolve(self.v.piper_model)))
        return PiperVoice._voice

    def speak(self, text):
        from piper import SynthesisConfig
        voice = self._load()
        syn = SynthesisConfig(length_scale=float(self.v.piper_length_scale))
        sr = voice.config.sample_rate
        parts, words, t = [], [], 0.0
        pause = np.zeros(int(float(self.v.sentence_pause) * SR), np.float32)
        table = dict(self.v.get("pronounce") or {})
        for sent in split_sentences(text):
            audio = np.concatenate([c.audio_float_array for c in voice.synthesize(pronounce(sent, table), syn_config=syn)])
            audio = trim_silence(_resample(audio, sr))
            toks = _tokens(sent)
            try:   # Phonemanzahl pro Wort = bessere Schätzung als Zeichen
                weights = [sum(len(p) for p in voice.phonemize(pronounce(tok, table))) + 1.0 for tok in toks]
            except Exception:
                weights = None
            dur = len(audio) / SR
            words += distribute(toks, t, t + dur, weights)
            parts += [audio, pause]
            t += dur + len(pause) / SR
        return np.concatenate(parts[:-1]) if parts else np.zeros(1, np.float32), words


class ElevenLabsVoice(Provider):
    """ElevenLabs – kostenpflichtig. Nur aktiv mit safety.allow_paid_services: true + ELEVENLABS_API_KEY."""
    name = "elevenlabs"
    exact_timing = True

    def available(self) -> bool:
        return bool(self.cfg.safety.allow_paid_services and secret("ELEVENLABS_API_KEY") and self.v.elevenlabs_voice_id)

    def speak(self, text):
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{self.v.elevenlabs_voice_id}/with-timestamps"
        r = requests.post(url, timeout=120, headers={"xi-api-key": secret("ELEVENLABS_API_KEY")},
                          json={"text": text, "model_id": self.v.elevenlabs_model})
        r.raise_for_status()
        d = r.json()
        audio = _decode_to_array(base64.b64decode(d["audio_base64"]))
        al = d.get("alignment") or {}
        chars, starts, ends = al.get("characters", []), al.get("character_start_times_seconds", []), \
            al.get("character_end_times_seconds", [])
        words, cur, ws = [], "", None
        for ch, s, e in zip(chars, starts, ends):
            if ch.isspace():
                if cur:
                    words.append((cur, ws, e))
                cur, ws = "", None
            else:
                ws = s if ws is None else ws
                cur += ch
                last_e = e
        if cur:
            words.append((cur, ws, last_e))
        return audio, words or None


class EspeakVoice(Provider):
    """espeak-ng – Notfall-Stimme (roboterhaft), offline. apt install espeak-ng"""
    name = "espeak"

    def available(self) -> bool:
        return bool(shutil.which("espeak-ng") or shutil.which("espeak"))

    def speak(self, text):
        exe = shutil.which("espeak-ng") or shutil.which("espeak")
        with tempfile.TemporaryDirectory() as td:
            out = Path(td) / "e.wav"
            run([exe, "-v", self.cfg.channel.language, "-s", "165", "-w", out, pronounce(text, dict(self.v.get("pronounce") or {}))])
            audio = trim_silence(_decode_to_array(out.read_bytes()))
        return audio, distribute(_tokens(text), 0, len(audio) / SR)


PROVIDERS = {p.name: p for p in (EdgeVoice, PiperVoice, ElevenLabsVoice, EspeakVoice)}


# ---------------------------------------------------------------- Agent
def synthesize(script: Script, cfg: Cfg, out_dir: Path, prefer: Optional[str] = None) -> VoiceTrack:
    order = ([prefer] if prefer else []) + [p for p in cfg.voice.providers if p != prefer]
    errors = []
    for name in order:
        cls = PROVIDERS.get(name)
        if not cls:
            continue
        prov = cls(cfg)
        if not prov.available():
            errors.append(f"{name}: nicht verfügbar")
            continue
        try:
            return _build_track(script, prov, cfg, out_dir)
        except Exception as exc:
            errors.append(f"{name}: {exc}")
            log.warning("Voice %s fehlgeschlagen: %s", name, str(exc)[:200])
    raise FcmError("Kein TTS-Anbieter funktioniert:\n  " + "\n  ".join(errors))


def _build_track(script: Script, prov: Provider, cfg: Cfg, out_dir: Path) -> VoiceTrack:
    log.info("Voiceover: %s", prov.name)
    v = cfg.voice
    pad_s, pad_e = float(v.pad_start), float(v.pad_end)
    gap = np.zeros(int(0.08 * SR), np.float32)          # Mini-Atempause zwischen Szenen
    chunks = [np.zeros(int(pad_s * SR), np.float32)]
    words: List[Word] = []
    t = pad_s
    for i, scene in enumerate(script.scenes):
        audio, wt = prov.speak(scene.text)
        dur = len(audio) / SR
        if not wt:
            wt = distribute(_tokens(scene.text), 0, dur)
        scene.start = t
        for tok, s, e in wt:
            words.append(Word(tok, round(t + s, 3), round(t + min(e, dur), 3), i))
        t += dur
        scene.end = t
        chunks += [audio, gap]
        t += len(gap) / SR
    chunks.append(np.zeros(int(pad_e * SR), np.float32))
    full = np.concatenate(chunks)
    peak = float(np.max(np.abs(full))) or 1.0
    full = full / peak * 0.89
    # Szenengrenzen lückenlos machen (Bild wechselt in der Atempause)
    for a, b in zip(script.scenes, script.scenes[1:]):
        a.end = b.start
    script.scenes[-1].end = len(full) / SR
    script.scenes[0].start = 0.0
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / "voice.wav"
    write_wav(path, full)
    return VoiceTrack(path=str(path), duration=len(full) / SR, words=words, provider=prov.name, sample_rate=SR)
