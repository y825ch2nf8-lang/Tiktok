"""Gemeinsames Werkzeug für Musik, Klänge und Mischung: Töne erzeugen, filtern, Raumklang, Ablage."""
import json
import os
import subprocess

import numpy as np
from scipy import signal

SR = 48000
HIER = os.path.dirname(os.path.abspath(__file__))
AUS = os.path.join(HIER, "..", "out", "ton")
ZEITEN = json.load(open(os.path.join(HIER, "zeiten.json"), encoding="utf-8"))
DAUER = ZEITEN["DAUER"]
LAENGE = int((DAUER + 4.0) * SR)
SCHLAG = 60 / 90
TAKT = 4 * SCHLAG


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def db(x):
    return 10 ** (x / 20)


def leer():
    return np.zeros((LAENGE, 2), np.float32)


def lege(spur, ton, wann, laut=1.0, seite=0.0):
    """Legt einen Mono- oder Stereoton an eine Stelle der Spur. seite: -1 links, 0 Mitte, 1 rechts."""
    i = int(round(wann * SR))
    if i < 0:
        ton, i = ton[-i:], 0
    n = min(len(ton), LAENGE - i)
    if n <= 0:
        return
    if ton.ndim == 1:
        w = (seite + 1) * np.pi / 4
        ton = np.stack([ton * np.cos(w), ton * np.sin(w)], 1) * np.sqrt(2)
    spur[i : i + n] += (ton[:n] * laut).astype(np.float32)


def filtern(x, art, freq, ordnung=2):
    sos = signal.butter(ordnung, np.asarray(freq) / (SR / 2), art, output="sos")
    return signal.sosfilt(sos, x, axis=0)


def glocke(x, freq, gewinn, guete=0.9):
    """Klangregler: hebt oder senkt einen Bereich um „gewinn“ Dezibel."""
    a = 10 ** (gewinn / 40)
    w = 2 * np.pi * freq / SR
    al = np.sin(w) / (2 * guete)
    b0, b1, b2 = 1 + al * a, -2 * np.cos(w), 1 - al * a
    a0, a1, a2 = 1 + al / a, -2 * np.cos(w), 1 - al / a
    return signal.lfilter(np.array([b0, b1, b2]) / a0, np.array([1, a1 / a0, a2 / a0]), x, axis=0)


def verdichten(x, ab=-24.0, stark=2.5, an=0.012, aus=0.18, knie=6.0):
    """Kompressor: Was lauter als „ab“ ist, steigt nur noch um 1/stark. Beide Kanäle gemeinsam."""
    b = 48
    n = len(x) // b + 1
    p = np.zeros(n * b)
    p[: len(x)] = np.abs(x).max(1) if x.ndim == 2 else np.abs(x)
    pegel = 20 * np.log10(p.reshape(n, b).max(1) + 1e-7)
    u = pegel - ab
    ueber = np.where(u <= -knie / 2, 0, np.where(u >= knie / 2, u, (u + knie / 2) ** 2 / (2 * knie)))
    ziel = -ueber * (1 - 1 / stark)
    ka, kr = np.exp(-b / SR / an), np.exp(-b / SR / aus)
    g, z = np.empty(n), 0.0
    for i, w in enumerate(ziel):
        k = ka if w < z else kr
        z = k * z + (1 - k) * w
        g[i] = z
    kurve = 10 ** (np.interp(np.arange(len(x)), np.arange(n) * b + b / 2, g) / 20)
    return x * (kurve[:, None] if x.ndim == 2 else kurve)


def huelle(n, an, ab, halten=1.0):
    """Einblenden über „an“ Sekunden, ausblenden über „ab“ Sekunden, dazwischen halten."""
    h = np.full(n, halten, np.float64)
    a, b = min(n, int(an * SR)), min(n, int(ab * SR))
    if a:
        h[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if b:
        h[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return h


def raum(dauer=2.4, hoch=7500, tief=260, vorlauf=0.018, saat=7):
    """Antwort eines weichen Raums: abklingendes Rauschen, links und rechts verschieden."""
    rng = np.random.default_rng(saat)
    n = int(dauer * 1.4 * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * (10 ** (-3 * t / dauer))[:, None]
    # Höhen klingen schneller ab als Tiefen, wie in einem echten Raum
    dunkel = filtern(ir, "lowpass", 1800)
    mix = np.exp(-t / (dauer * 0.22))[:, None]
    ir = ir * mix + dunkel * (1 - mix) * 1.6
    ir = filtern(filtern(ir, "lowpass", hoch), "highpass", tief)
    ir *= huelle(n, 0.012, 0.2)[:, None]
    ir = np.vstack([np.zeros((int(vorlauf * SR), 2)), ir])
    return (ir / np.sqrt((ir**2).sum(0).mean())).astype(np.float32)


def hall(x, ir):
    y = np.stack([signal.fftconvolve(x[:, k], ir[:, k])[: len(x)] for k in (0, 1)], 1)
    return y.astype(np.float32)


def speichern(name, x):
    import soundfile as sf

    os.makedirs(AUS, exist_ok=True)
    pfad = os.path.join(AUS, name)
    sf.write(pfad, x.astype(np.float32), SR, subtype="FLOAT")
    return pfad


def laden(name):
    import soundfile as sf

    x, sr = sf.read(os.path.join(AUS, name), dtype="float32", always_2d=True)
    assert sr == SR
    return x


def lautheit(pfad):
    """Integrierte Lautheit (LUFS), Schwankung (LU) und wahrer Spitzenpegel (dB)."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", pfad, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    ende = r[r.rindex("Summary:") :]
    zahl = lambda s: float(ende.split(s)[1].split()[0])
    return zahl("I:"), zahl("LRA:"), zahl("Peak:")
