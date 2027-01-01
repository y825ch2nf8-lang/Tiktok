"""
Die Klänge zu dem, was im Bild passiert: Tropfen, Radar, Tippen, Papier, Bestätigung.
Alle Töne liegen in D-Dur und damit in der Musik. Die Zeitpunkte kommen aus src/film.ts (über ton/zeiten.json).

Aufruf: python3 ton/klaenge.py    ->  out/ton/klaenge.wav
"""
import numpy as np

from werkbank import SR, TAKT, ZEITEN, db, filtern, hall, huelle, hz, lautheit, lege, leer, raum, speichern

rng = np.random.default_rng(5)
D5, E5, FIS5, G5, A5, H5, D6, FIS6 = 74, 76, 78, 79, 81, 83, 86, 90


def glas(m, dauer=1.6, hell=1.0):
    """Klarer, weicher Ton wie ein angetipptes Glas. Gehört zum orangen Punkt."""
    n = int(dauer * SR)
    t = np.arange(n) / SR
    f = hz(m)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t * 3.2)
    x += 0.32 * hell * np.sin(2 * np.pi * f * 2.004 * t) * np.exp(-t * 6)
    x += 0.12 * hell * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 11)
    x += 0.05 * hell * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 26)
    return x * huelle(n, 0.003, 0.25)


def tropfen(m):
    """Der Punkt landet: kurzer Fall in der Tonhöhe, dann der Glaston."""
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    f = hz(m) * (1 + 0.55 * np.exp(-t * 55))
    plopp = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 34) * huelle(n, 0.001, 0.03)
    x = glas(m, 1.5, 0.7) * 0.7
    x[:n] += plopp * 0.8
    return x


def ping():
    """Das Radar: tiefer Glaston mit langem Nachklang."""
    return glas(D5, 2.2, 0.4) + 0.55 * glas(A5, 2.2, 0.25)


def wisch(dauer, tief=350, hoch=2200, mitte=0.45):
    """Luftzug für alles, was groß durchs Bild fährt."""
    n = int(dauer * SR)
    t = np.linspace(0, 1, n)
    r = rng.standard_normal((n, 2))
    x = np.zeros((n, 2))
    grenzen = np.geomspace(tief, hoch, 7)
    ort = np.exp(-(((t - mitte) / 0.3) ** 2))
    for k in range(6):
        band = filtern(r, "bandpass", (grenzen[k], grenzen[k + 1]))
        x += band * np.exp(-(((ort * 5.5 - k) / 1.6) ** 2))[:, None]
    h = np.where(t < mitte, (t / mitte) ** 2.2, ((1 - t) / (1 - mitte)) ** 1.8)
    return x / (np.abs(x).max() + 1e-9) * h[:, None]


def tick(m=88, hart=1.0):
    n = int(0.05 * SR)
    t = np.arange(n) / SR
    return (np.sin(2 * np.pi * hz(m) * t) * np.exp(-t * 130) + 0.35 * hart * filtern(rng.standard_normal(n), "highpass", 2500) * np.exp(-t * 420)) * huelle(n, 0.0006, 0.01)


def tippen():
    """Finger oder Maustaste: dumpf runter, leise wieder hoch."""
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    runter = np.sin(2 * np.pi * 205 * t) * np.exp(-t * 75) + 0.5 * filtern(rng.standard_normal(n), "bandpass", (900, 4200)) * np.exp(-t * 280)
    s = np.maximum(t - 0.085, 0)
    hoch = 0.3 * filtern(rng.standard_normal(n), "bandpass", (1600, 6000)) * np.exp(-s * 330) * (t > 0.085)
    return (runter + hoch) * huelle(n, 0.0008, 0.03)


def papier(dauer=0.32):
    n = int(dauer * SR)
    t = np.linspace(0, 1, n)
    r = filtern(rng.standard_normal((n, 2)), "bandpass", (1800, 7500))
    knistern = 0.55 + 0.45 * np.clip(filtern(rng.standard_normal(n), "lowpass", 60) * 9, -1, 1)
    return r * (np.sin(np.pi * t**0.6) ** 1.5 * knistern)[:, None] * 0.6


def stift(dauer):
    """Textmarker auf Papier."""
    n = int(dauer * SR)
    r = filtern(rng.standard_normal(n), "bandpass", (1400, 4200))
    welle = 0.75 + 0.25 * np.sin(2 * np.pi * 7 * np.arange(n) / SR)
    return r * welle * huelle(n, 0.05, 0.12) * 0.5


def tief(dauer=1.2):
    n = int(dauer * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * (36.7 * t + 9 * (1 - np.exp(-t * 14)) / 14)) * np.exp(-t * 4.2) * huelle(n, 0.004, 0.3) + 0.3 * np.sin(2 * np.pi * 73.4 * t) * np.exp(-t * 5) * huelle(n, 0.004, 0.3)


def anlauf(dauer):
    """Rückwärts anschwellender Klang vor einer Landung."""
    n = int(dauer * SR)
    t = np.linspace(0, 1, n)
    x = sum(np.sin(2 * np.pi * hz(m) * np.arange(n) / SR + k) / (1 + k * 0.4) for k, m in enumerate((57, 62, 69, 74)))
    r = filtern(rng.standard_normal(n), "bandpass", (500, 3500)) * 0.8
    return (x * 0.3 + r) * t**3.2 * huelle(n, 0.01, 0.02)


def bestaetigung():
    """Zwei Töne aufwärts: angenommen."""
    x = np.zeros(int(1.9 * SR))
    for k, (m, l) in enumerate(((A5, 0.75), (D6, 1.0))):
        g = glas(m, 1.7, 0.8) * l
        i = int(k * 0.105 * SR)
        x[i : i + len(g)] += g[: len(x) - i]
    return x


def main():
    z, w, a, b = ZEITEN["AB"], ZEITEN["WORT"], ZEITEN["ABLAUF"], ZEITEN["BEISPIEL"]
    spur = leer()
    leg = lambda ton, wann, pegel, seite=0.0: lege(spur, ton, wann, db(pegel), seite)
    t = tippen()

    # Frage: der Punkt fällt auf den Zeitstrahl, Wochen ziehen vorbei, die Rechnung kommt, die Zeile fehlt
    leg(tropfen(A5), 2.95, -17, -0.3)
    leg(wisch(1.5, 250, 1500, 0.5), 4.75, -30)
    leg(papier(0.4), w["rechnungSchreiben"] - 0.1, -31, 0.35)
    leg(tropfen(D5 - 12), w["nichtDarauf"], -20, 0.3)
    leg(anlauf(1.4), z["radar"] - 1.4, -27)

    # Radar: Ankunft, vier Dokumente von links nach rechts, dann der Fund
    leg(tief(1.6), z["radar"], -17)
    leg(ping(), z["radar"], -21)
    for name, ton, seite in (("angebot", D5, -0.6), ("auftrag", FIS5, -0.25), ("aenderungen", A5, 0.25), ("rechnung", D6, 0.6)):
        leg(glas(ton, 1.1, 0.5), w[name] + 0.05, -26, seite)
    for d, p in ((0, -19), (0.45, -26), (0.9, -31)):
        leg(glas(A5, 1.8, 0.9), w["fehlen"] + d, p, -0.15)
        leg(glas(E5, 1.8, 0.5), w["fehlen"] + d, p - 5, -0.15)
    leg(wisch(0.7, 400, 2600), 18.02, -31)

    # Vier Schritte
    for ab, ton in zip(ZEITEN["SCHRITTE_AB"], (D5, E5, FIS5, A5)):
        leg(tick(ton + 12, 0.4), ab + 0.06, -27)
        leg(glas(ton, 0.6, 0.3), ab + 0.06, -33)
    leg(wisch(0.8, 300, 1800), a["klein"] + 0.15, -31, 0.3)
    for wann in (a["neu"], a["anlegen"], a["speichern"], a["pruefung"] + 0.03, a["starten"]):
        leg(t, wann, -21, 0.2)
    for k in range(9):  # tippen auf der Tastatur
        leg(tick(70 + rng.integers(0, 5), 1.2), 22.12 + k * 0.088 + rng.normal(0, 0.012), -38, 0.25)
    leg(papier(0.35), a["fallenlassen"] - 0.12, -28, 0.1)
    leg(tropfen(D5 - 12), a["fallenlassen"] + 0.06, -25, 0.1)
    for name, ton in (("pdf", A5), ("word", H5), ("excel", D6), ("email", E5 + 12)):
        leg(tick(ton, 0.5), w[name], -30, 0.35)
    leg(ping(), a["starten"] + 0.3, -26, 0.2)
    for wann, ton, p in ((33.17, D5, -20), (33.57, FIS5, -21), (33.72, A5, -20)):
        leg(glas(ton, 1.4, 0.8), wann, p, 0.3)
    leg(wisch(0.7, 350, 2000), b["ab"] + 0.02, -32)

    # Das Beispiel
    leg(glas(D5, 1.2, 0.6), 35.08, -24, -0.4)
    leg(tropfen(D5), b["zurMail"], -23, -0.6)
    leg(stift(1.15), w["zusaetzlich"] - 0.05, -33, -0.5)
    leg(stift(0.8), w["stundenbasis"], -33, -0.4)
    leg(tropfen(E5), b["zuStunden"], -23, -0.1)
    leg(stift(0.6), w["elf"] - 0.05, -33, 0.0)
    leg(tropfen(FIS5), b["zurRechnung"], -23, 0.4)
    leg(tropfen(D5 - 12), w["keine"] + 0.5, -19, 0.4)
    leg(tief(1.0), w["keine"] + 0.5, -25)

    # Entscheiden
    leg(wisch(0.8, 300, 1700), z["entscheiden"] - 0.1, -31, 0.4)
    for name, ton in (("stelle", D5), ("betrag", E5), ("sicher", FIS5)):
        leg(glas(ton, 1.0, 0.5), w[name] + 0.1, -27, -0.1)
    leg(wisch(0.7, 350, 2000), w["entscheiden"] - 0.35, -31)
    for name in ("bestaetigen", "ablehnen", "unklar"):
        leg(tick(D6, 0.5), w[name], -30, -0.2)
    leg(t, ZEITEN["TIPP"], -17, -0.2)
    leg(bestaetigung(), ZEITEN["TIPP"] + 0.04, -17, -0.1)
    leg(wisch(0.6, 400, 2400), ZEITEN["TIPP"] + 0.35, -33, 0.1)

    # Nutzen: drei Haken, drei Töne
    for wann, ton in ((w["vonHand"] - 0.2, D5), (w["projekte"] - 0.15, FIS5), (w["vergessen"] - 0.3, A5)):
        leg(glas(ton, 1.4, 0.7), wann, -23, -0.3)
        leg(papier(0.3), wann + 0.05, -36, 0.4)

    # Schluss: der Punkt fliegt ins Logo und landet als Satzzeichen
    leg(wisch(1.0, 300, 2600, 0.7), z["schluss"], -29)
    leg(glas(A5, 1.6, 0.8), z["schluss"] + 0.95, -23, -0.2)
    leg(wisch(0.7, 500, 2400, 0.75), ZEITEN["LANDUNG"] - 0.66, -31)
    leg(tropfen(D6), ZEITEN["LANDUNG"], -16, 0.1)
    leg(tief(1.8), ZEITEN["LANDUNG"], -18)

    trocken = filtern(spur, "highpass", 30).astype(np.float32)
    nass = hall(filtern(spur, "highpass", 300).astype(np.float32), raum(2.8, saat=21))
    pfad = speichern("klaenge.wav", trocken + nass * 0.42)
    print("Klänge: %.1f LUFS, Schwankung %.1f LU, Spitze %.1f dB" % lautheit(pfad))


if __name__ == "__main__":
    main()
