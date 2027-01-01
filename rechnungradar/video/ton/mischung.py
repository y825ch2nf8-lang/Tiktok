"""
Mischt Sprecher, Musik und Klänge.

Aufruf: python3 ton/mischung.py
  ->  ton/mit-stimme.m4a    Sprecher, Musik, Klänge
  ->  ton/ohne-stimme.m4a   Musik und Klänge, für die Fassung ohne Sprecher
Die Musik geht zurück, sobald gesprochen wird, und kommt in den Pausen wieder hoch.
"""
import os
import subprocess

import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d

from werkbank import AUS, DAUER, HIER, LAENGE, SR, ZEITEN, db, filtern, glocke, huelle, laden, lautheit, lege, leer, speichern, verdichten

ZIEL_LUFS = -14.0
SPITZE = -1.3  # wahrer Spitzenpegel in dB, mit etwas Luft für die AAC-Kodierung


def sprecher():
    """Schneidet ton/sprecher.mp3 in die Stücke aus src/film.ts und legt sie an ihre Stelle im Film."""
    roh = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(HIER, "sprecher.mp3"), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(roh, np.float32).astype(np.float64)
    spur, letzte = leer(), 0.0
    for name, s in ZEITEN["SPRECHER"].items():
        assert s["film"] >= letzte, f"{name} beginnt, bevor der Satz davor zu Ende ist"
        stueck = x[int(max(0, s["von"] - 0.03) * SR) : int(s["bis"] * SR)]
        lege(spur, stueck * huelle(len(stueck), 0.012, 0.05), s["film"] - min(0.03, s["von"]))
        letzte = s["film"] + s["bis"] - s["von"]
    y = filtern(spur, "highpass", 78)
    y = glocke(glocke(glocke(y, 240, -1.8, 0.9), 3200, 1.8, 0.8), 9500, 1.5, 0.7)
    y = verdichten(y * (0.1 / np.sqrt((y[np.abs(y).max(1) > 0.01] ** 2).mean())), -21, 2.8, 0.006, 0.12, 8)
    # scharfe S-Laute zähmen
    zisch = filtern(y, "bandpass", (5200, 9800))
    return (y - zisch + verdichten(zisch, -30, 4, 0.002, 0.05, 4)).astype(np.float32)


def spricht(stimme, vorlauf=0.16, nachlauf=0.32, weich=0.2):
    """Kurve von 0 bis 1: Wo wird gesprochen? Geht etwas vor dem ersten Laut hoch und bleibt über kurze Pausen oben."""
    b = int(0.01 * SR)
    n = LAENGE // b
    pegel = np.sqrt((stimme[: n * b, 0] ** 2).reshape(n, b).mean(1))
    an = pegel > db(-46)
    a, h = int(vorlauf / 0.01), int(nachlauf / 0.01)
    breit = np.convolve(an, np.ones(a + h + 1))[a : a + n] > 0
    kern = signal.windows.hann(int(weich / 0.01) | 1)
    kurve = np.convolve(breit.astype(float), kern / kern.sum(), "same")
    return np.interp(np.arange(LAENGE), np.arange(n) * b, kurve)[:, None]


def lufs(x):
    p = speichern(f"mess-{os.getpid()}.wav", x)
    wert = lautheit(p)[0]
    os.remove(p)
    return wert


def begrenzen(x, spitze=SPITZE, vorschau=0.004, loslassen=0.12):
    """Begrenzer mit Vorausschau, der auch Spitzen zwischen den Messpunkten sieht."""
    b = 16
    fein = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(1)
    n = len(x) // b
    hoechst = fein[: n * b * 4].reshape(n, b * 4).max(1)
    noetig = np.minimum(1.0, db(spitze) / np.maximum(hoechst, 1e-9))
    v = int(vorschau * SR / b)
    noetig = minimum_filter1d(noetig, 2 * v + 1)
    # sofort runter, langsam wieder hoch
    k, g, z = np.exp(-b / SR / loslassen), np.empty(n), 1.0
    for i, w in enumerate(noetig):
        z = w if w < z else k * z + (1 - k) * w
        g[i] = z
    g = uniform_filter1d(g, v)
    return x * np.interp(np.arange(len(x)), np.arange(n) * b + b / 2, g)[:, None]


def meister(x, name):
    x = filtern(x, "highpass", 28)
    x = verdichten(x * db(ZIEL_LUFS - 2 - lufs(x)), -17, 1.6, 0.03, 0.25, 8)
    for _ in range(3):
        x = begrenzen(x * db(ZIEL_LUFS - lufs(x)))
    n = int(round(DAUER * SR))
    x = x[:n].copy()
    x[-int(0.05 * SR) :] *= np.linspace(1, 0, int(0.05 * SR))[:, None]
    wav = speichern(f"{name}.wav", x)
    m4a = os.path.join(HIER, f"{name}.m4a")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", wav, "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", m4a], check=True)
    i, r, p = lautheit(m4a)
    print(f"{name}: {i:.1f} LUFS, Schwankung {r:.1f} LU, wahre Spitze {p:.1f} dB, {len(x) / SR:.2f} s")


def main():
    stimme, musik, klaenge = sprecher(), laden("musik.wav"), laden("klaenge.wav")
    stimme = stimme * db(-16.0 - lufs(stimme))
    musik = musik * db(-22.5 - lufs(musik))
    klaenge = klaenge * db(6.0)
    s = spricht(stimme)
    # Unter der Stimme: leiser, und dort noch etwas leiser, wo Sprache verständlich wird
    platz = glocke(glocke(musik, 1500, -4.5, 0.6), 3200, -3.5, 0.7)
    unter = platz * db(-6.0)
    bett = musik * (1 - s) + unter * s
    print("Musik unter der Stimme: %.1f dB leiser als die Stimme" % (20 * np.log10(np.sqrt((stimme[s[:, 0] > 0.95] ** 2).mean()) / np.sqrt((unter[s[:, 0] > 0.95] ** 2).mean()))))
    speichern("stimme.wav", stimme)
    meister(stimme + bett + klaenge * (1 - s * (1 - db(-3.5))), "mit-stimme")
    meister(musik * db(3.0) + klaenge, "ohne-stimme")


if __name__ == "__main__":
    main()
