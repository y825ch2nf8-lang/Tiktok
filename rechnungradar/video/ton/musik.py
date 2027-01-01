"""
Die Musik zum Film: eigenes Stück, D-Dur, 90 Schläge je Minute, 29 Takte und zwei Schläge Nachklang.

Der Film beginnt mit einer Frage, und die Musik auch: drei Töne (A, D, E), die offen enden.
Am Schluss kommen dieselben drei Töne wieder und landen mit dem orangen Punkt auf dem Grundton.

Aufruf: python3 ton/musik.py    ->  out/ton/musik.wav
Braucht FluidSynth und eine Klangbibliothek für das Klavier (MuseScore General, MIT-Lizenz).
Alles andere (Fläche, Zupfer, Bass, Schlagzeug, Raum) wird hier berechnet.
"""
import os
import subprocess

import mido
import numpy as np

from werkbank import AUS, LAENGE, SCHLAG, SR, TAKT, db, filtern, glocke, hall, huelle, hz, lautheit, lege, leer, raum, speichern, verdichten

KLAENGE = os.environ.get("KLAVIER", "/usr/share/sounds/sf3/MuseScore_General.sf3")
rng = np.random.default_rng(11)

# Ein Akkord je Takt: Grundton des Basses, Töne der Fläche. Zwei Akkorde in einem Takt teilen ihn sich.
D9, H7, G7, A4, A, ACIS, E9, DFIS = (
    (38, (57, 62, 64, 66)),
    (35, (57, 59, 62, 66)),
    (43, (55, 59, 62, 66)),
    (45, (57, 62, 64, 67)),
    (45, (57, 59, 61, 64)),
    (37, (57, 59, 61, 64)),
    (40, (55, 59, 62, 66)),
    (42, (57, 62, 64, 69)),
)
FOLGE = [
    [D9], [H7], [G7], [A4],                    # Frage: offen, wartet
    [D9], [G7], [DFIS, A],                     # Radar: die Auflösung, ab hier Dur
    [D9], [G7], [DFIS], [A], [G7], [A4, A],    # vier Schritte
    [H7], [G7], [DFIS], [E9], [A4],            # das Beispiel: ruhiger, ernster
    [G7], [A], [DFIS], [G7], [A, D9],          # entscheiden, D-Dur genau beim Tippen
    [D9], [G7], [DFIS, A],                     # Nutzen
    [G7], [A4], [D9],                          # Schluss
]


def abschnitte():
    """Alle Akkorde mit Beginn und Dauer in Sekunden. In Takt 23 wechselt der Akkord schon auf dem zweiten Schlag."""
    for i, takt in enumerate(FOLGE):
        if i == 22:
            yield i * TAKT, SCHLAG, takt[0]
            yield i * TAKT + SCHLAG, 3 * SCHLAG, takt[1]
            continue
        for k, akkord in enumerate(takt):
            d = TAKT / len(takt)
            yield i * TAKT + k * d, d, akkord


def verlauf(punkte):
    """Lautstärke über die Takte, zwischen den Stützpunkten weich verbunden."""
    t = np.arange(LAENGE) / SR / TAKT
    x, y = zip(*punkte)
    return np.interp(t, x, y).astype(np.float32)[:, None]


# ---------------------------------------------------------------- Klangbibliothek


def aus_bibliothek(noten, programm, name, pedal=False):
    """noten: (Beginn in Schlägen, Ton, Dauer in Schlägen, Anschlag, Seite von -1 bis 1). Gibt eine Stereospur zurück."""
    import soundfile as sf

    mid = mido.MidiFile(ticks_per_beat=960)
    spur = mido.MidiTrack()
    mid.tracks.append(spur)
    spur.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(90)))
    seiten = sorted({round(n[4], 2) for n in noten})
    kanal = {s: (k if k < 9 else k + 1) for k, s in enumerate(seiten)}
    for s, k in kanal.items():
        spur.append(mido.Message("program_change", program=programm, channel=k))
        spur.append(mido.Message("control_change", control=10, value=int(64 + s * 63), channel=k))
    ereignisse = []
    for ab, ton, dauer, stark, seite in noten:
        k = kanal[round(seite, 2)]
        ereignisse += [(max(0, ab), 1, ton, int(np.clip(stark, 1, 120)), k), (max(0, ab) + dauer, 0, ton, 0, k)]
    if pedal:  # je Takt neu treten
        for k in kanal.values():
            ereignisse += [(max(0, i * 4 - 0.04), 2, 64, 0, k) for i in range(1, 29)] + [(i * 4 + 0.06, 2, 64, 90, k) for i in range(29)] + [(30.2 * 4, 2, 64, 0, k)]
    letzte = 0
    for zeit, art, x, y, k in sorted(ereignisse, key=lambda e: (e[0], e[1])):
        tick = int(round(zeit * 960))
        d = tick - letzte
        spur.append(mido.Message("control_change", control=x, value=y, channel=k, time=d) if art == 2 else mido.Message("note_on" if art else "note_off", note=x, velocity=y, channel=k, time=d))
        letzte = tick
    os.makedirs(AUS, exist_ok=True)
    pfad, wav = os.path.join(AUS, f"{name}-{os.getpid()}.mid"), os.path.join(AUS, f"{name}-{os.getpid()}.wav")
    mid.save(pfad)
    subprocess.run(["fluidsynth", "-ni", "-q", "-R", "0", "-C", "0", "-r", str(SR), "-g", "0.9", "-O", "float", "-T", "wav", "-F", wav, KLAENGE, pfad], check=True, capture_output=True)
    x, _ = sf.read(wav, dtype="float32", always_2d=True)
    os.remove(pfad)
    os.remove(wav)
    y = leer()
    y[: min(len(x), LAENGE)] = x[:LAENGE]
    return y


# ---------------------------------------------------------------- Fläche


def flaeche():
    """Warme Fläche aus drei leicht verstimmten Stimmen je Ton, dunkel gefiltert."""
    spur = leer()
    for ab, dauer, (_, toene) in abschnitte():
        an, aus = 0.55, 1.5
        n = int((dauer + aus) * SR)
        t = np.arange(n) / SR
        h = huelle(n, an, aus)
        for j, m in enumerate(toene):
            ton = np.zeros((n, 2))
            for v, (cent, seite) in enumerate(((-5, -0.8), (0.5, 0.0), (5.5, 0.8))):
                f = hz(m) * 2 ** (cent / 1200)
                x = np.zeros(n)
                for k in range(1, 15):
                    if f * k > 7500:
                        break
                    daempfung = 1 / (1 + (f * k / 1250) ** 1.8)
                    x += np.sin(2 * np.pi * f * k * t + rng.uniform(0, 2 * np.pi)) * daempfung / k
                w = (seite + 1) * np.pi / 4
                atem = 1 + 0.16 * np.sin(2 * np.pi * (0.13 + 0.05 * v) * (t + ab) + j)
                ton += np.stack([x * np.cos(w), x * np.sin(w)], 1) * atem[:, None]
            lege(spur, ton * h[:, None], ab - 0.06, 0.16)
    return spur * verlauf([(0, 0.5), (3, 0.62), (4, 0.95), (7, 0.8), (12, 0.95), (13, 0.62), (17, 0.7), (18, 0.72), (22, 0.85), (23, 1.0), (26, 0.95), (28, 1.0), (29.5, 0.8)])


# ---------------------------------------------------------------- Zupfer

_zupf = {}
HARFE, GITARRE = 46, 28  # Nummern in der Klangbibliothek: Harfe, gedämpfte E-Gitarre
MISCHUNG = 0.35  # Anteil des berechneten Zupftons unter dem echten Instrument


def zupfton(m, hell):
    """Kurzer, runder Ton. „hell“ bestimmt, wie lange die Obertöne stehen."""
    s = (m, round(hell, 1))
    if s not in _zupf:
        n = int(1.5 * SR)
        t = np.arange(n) / SR
        f = hz(m)
        x = np.zeros(n)
        for k in range(1, 13):
            if f * k > 9000:
                break
            x += np.sin(2 * np.pi * f * k * (1 + 0.00012 * k * k) * t) * np.exp(-t * (3.2 + 2.6 * k / s[1])) / k**1.15
        x += 0.25 * np.sin(2 * np.pi * f * 0.5 * t) * np.exp(-t * 6)
        x[: int(0.003 * SR)] *= np.linspace(0, 1, int(0.003 * SR))
        _zupf[s] = x * huelle(n, 0, 0.3)
    return _zupf[s]


def zupfer():
    """Achtel, die durch die Akkordtöne wandern. Ruhige Teile spielt die Harfe, bewegte die gedämpfte Gitarre."""
    spur, noten = leer(), {HARFE: [], GITARRE: []}
    muster = (0, 2, 1, 3, 2, 1, 3, 2)
    #        Takt ab, bis, hell, laut, nur jedes n-te
    teile = [(4, 7, 0.9, 0.55, 1), (7, 11, 1.2, 0.8, 1), (11, 13, 1.8, 0.95, 1), (18, 22.25, 0.9, 0.55, 2), (22.25, 23, 1.3, 0.7, 1), (23, 26, 1.7, 1.0, 1), (26, 27, 1.0, 0.5, 2)]
    for ab, dauer, (_, toene) in abschnitte():
        for a in range(int(round(dauer / (SCHLAG / 2)))):
            zeit = ab + a * SCHLAG / 2
            takt = zeit / TAKT + 1e-6
            teil = next((x for x in teile if x[0] <= takt < x[1]), None)
            if not teil or a % teil[4]:
                continue
            stelle = int(round((takt % 1) * 8)) % 8
            betont = 1.0 if stelle in (0, 3, 6) else 0.68
            m, laut, seite = toene[muster[stelle]] + 12, teil[3] * betont * rng.uniform(0.92, 1.04), -0.35 if stelle % 2 else 0.35
            wann = zeit + rng.normal(0, 0.003)
            noten[GITARRE if 7 <= takt < 13 or 22.25 <= takt < 26 else HARFE].append((wann / SCHLAG, m, 0.9, 34 + 58 * laut, seite * 1.4))
            lege(spur, zupfton(m, teil[2]), wann, 0.2 * laut, seite)
    pegel = lambda x: np.sqrt((x[np.abs(x).max(1) > 1e-4] ** 2).mean())
    echt = sum(e * (pegel(spur) / pegel(e)) for e in (aus_bibliothek(n, i, f"zupfer{i}") for i, n in noten.items()))
    spur = echt * (1 - MISCHUNG) + spur * MISCHUNG
    spur = verdichten(spur, -24, 3.5, 0.003, 0.09).astype(np.float32)
    # Echo auf punktierten Achteln, links und rechts im Wechsel
    echo = np.zeros_like(spur)
    d = int(0.75 * SCHLAG * SR)
    quelle = filtern(filtern(spur, "lowpass", 2600), "highpass", 350).astype(np.float32)
    for k, g in enumerate((0.36, 0.2, 0.1), 1):
        echo[k * d :] += quelle[: -k * d][:, ::-1 if k % 2 else 1] * g
    return spur + echo


# ---------------------------------------------------------------- Bass


def basston(m, dauer):
    n = int((dauer + 0.18) * SR)
    t = np.arange(n) / SR
    f = hz(m)
    x = np.sin(2 * np.pi * f * t) + 0.42 * np.sin(4 * np.pi * f * t) * np.exp(-t * 1.6) + 0.2 * np.sin(6 * np.pi * f * t) * np.exp(-t * 3.5) + 0.08 * np.sin(8 * np.pi * f * t) * np.exp(-t * 6)
    return x * huelle(n, 0.012, 0.2) * (0.62 + 0.38 * np.exp(-t * 2.2))


def bass():
    spur = leer()
    for ab, dauer, (grund, _) in abschnitte():
        takt = ab / TAKT
        if takt < 3.99:
            continue
        ruhig = 4 <= takt + 1e-6 < 7 or 13 <= takt + 1e-6 < 18 or takt + 1e-6 >= 26
        if ruhig or dauer < TAKT * 0.6:
            laut = 0.24 if 13 <= takt + 1e-6 < 18 else 0.36
            lege(spur, basston(grund, dauer * 0.96), ab, laut)
        else:
            for s, d, l in ((0, 1.35, 0.42), (1.5, 0.42, 0.3), (2, 1.3, 0.38), (3.5, 0.42, 0.28)):
                lege(spur, basston(grund, d * SCHLAG), ab + s * SCHLAG, l)
    return spur


# ---------------------------------------------------------------- Schlagzeug


def trommel():
    n = int(0.34 * SR)
    t = np.arange(n) / SR
    f = 47 + 62 * np.exp(-t * 38)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 13)
    x += 0.12 * filtern(rng.standard_normal(n), "lowpass", 2400) * np.exp(-t * 260)
    return x * huelle(n, 0.0012, 0.05)


def schnipp():
    n = int(0.22 * SR)
    t = np.arange(n) / SR
    r = filtern(rng.standard_normal(n), "bandpass", (1300, 5200))
    h = np.exp(-t * 46) + 0.6 * np.exp(-np.maximum(t - 0.011, 0) * 60) * (t > 0.011)
    return r * h * huelle(n, 0.0008, 0.05) + 0.22 * np.sin(2 * np.pi * 1180 * t) * np.exp(-t * 90)


def rassel(laenge=0.075):
    n = int(laenge * SR)
    t = np.arange(n) / SR
    return filtern(rng.standard_normal(n), "bandpass", (5200, 12500)) * np.sin(np.pi * np.minimum(t / laenge, 1)) ** 1.6


def schlagzeug():
    spur = leer()
    kick = trommel()
    schnipps = [schnipp() for _ in range(4)]
    for takt in range(29):
        voll, leicht = 7 <= takt < 13 or 23 <= takt < 26, 18 <= takt < 23
        if takt in (4, 5, 6):  # Herzschlag unter dem Radar
            lege(spur, kick, takt * TAKT, 0.34)
            continue
        if takt == 28:
            lege(spur, kick, takt * TAKT, 0.4)
        if not (voll or leicht):
            continue
        ab = takt * TAKT
        steigt = 1.0 if takt not in (7, 23) else 0.85
        for s, l in ((0, 0.52), (2, 0.46), (2.75, 0.2 if voll else 0)):
            if l:
                lege(spur, kick, ab + s * SCHLAG, l * (1 if voll else 0.72))
        if voll:
            for k, s in enumerate((1, 3)):
                lege(spur, schnipps[(takt + k) % 4], ab + s * SCHLAG + 0.004, 0.13 * steigt, 0.12)
        for s in range(16):
            if leicht and s % 2:
                continue
            l = (0.075, 0.03, 0.055, 0.03)[s % 4] * (1 if voll else 0.62) * steigt
            lege(spur, rassel(0.07 if s % 4 else 0.09), ab + s * SCHLAG / 4 + (0.012 if s % 2 else 0) + rng.normal(0, 0.002), l * rng.uniform(0.85, 1.1), 0.45)
    return spur


# ---------------------------------------------------------------- Klavier


def klavier():
    """Takt, Schlag, Ton, Dauer in Schlägen, Anschlag (0 bis 60, leise bis deutlich)."""
    n = []
    a = lambda takt, schlag, toene, dauer, stark: n.extend((takt, schlag, t, dauer, stark) for t in (toene if isinstance(toene, tuple) else (toene,)))
    # Die Frage: A, D, E und dann nichts
    a(0, 0, (50, 57), 4, 42); a(0, 0, 69, 1, 58); a(0, 1, 74, 1.5, 54); a(0, 2.5, 76, 2.6, 60)
    a(1, 0, (47, 54), 4, 40); a(1, 1.5, 78, 1, 50); a(1, 2.5, 76, 1, 46); a(1, 3.5, 74, 1.5, 44)
    # Wochen vergehen
    a(2, 0, (43, 50), 4, 40)
    for k, t in enumerate((59, 62, 66, 69, 71, 74, 78, 81)):
        a(2, k / 2, t, 1.6, 40 + k)
    a(3, 0, (45, 52), 4, 42); a(3, 0, (74, 79), 2.4, 48); a(3, 2, 76, 2, 42)
    # Radar: Ankunft
    a(4, 0, (38, 50, 57), 4, 58); a(4, 0, (66, 69, 76), 4, 60); a(4, 2.5, 74, 1.5, 44)
    a(5, 0, (43, 55), 4, 48); a(5, 0, (66, 71, 74), 4, 50); a(5, 2.5, 78, 1.5, 44)
    a(6, 0, (42, 54), 2, 48); a(6, 0, (69, 74), 2, 50); a(6, 2, (45, 57), 2, 50); a(6, 2, (64, 69, 73), 2, 52)
    # Vier Schritte: weiche Akkorde auf der Eins und dazwischen
    for takt, lh, rh, oben in ((7, (38, 50), (66, 69, 74), 76), (8, (43, 55), (66, 71, 74), 78), (9, (42, 54), (66, 69, 74), 81), (10, (45, 57), (64, 69, 73), 76), (11, (43, 55), (66, 71, 74), 78)):
        a(takt, 0, lh, 2.4, 46); a(takt, 0, rh, 1.4, 48); a(takt, 1.5, rh[1:], 0.9, 38); a(takt, 2.5, oben, 1.4, 42)
    # Treffer: aufwärts zur Fünf
    a(12, 0, (45, 52), 2, 50); a(12, 0, (62, 67, 69), 1.6, 50); a(12, 2, (45, 57), 2, 50); a(12, 2, (61, 64, 69), 2, 52); a(12, 3, 73, 1, 46)
    # Das Beispiel: allein und mit Luft
    a(13, 0, (47, 54), 4, 46); a(13, 0, (62, 66), 4, 46); a(13, 1, 74, 1, 48); a(13, 2, 73, 2, 46)
    a(14, 0, (43, 50), 4, 44); a(14, 0, (62, 66), 4, 44); a(14, 1, 71, 1, 46); a(14, 2, 69, 2, 44)
    a(15, 0, (42, 50), 4, 44); a(15, 0, (57, 62), 4, 44); a(15, 1, 69, 1, 46); a(15, 2, 74, 2, 48)
    a(16, 0, (40, 52), 4, 44); a(16, 0, (62, 67), 4, 44); a(16, 1, 71, 1, 44); a(16, 2, 66, 2, 42)
    a(17, 0, (45, 52), 4, 42); a(17, 0, (62, 64), 3.2, 42)
    # Entscheiden: wieder Bewegung, beim Tippen löst es sich auf
    for takt, lh, rh in ((18, (43, 50), (62, 66, 71)), (19, (45, 52), (61, 64, 71)), (20, (42, 50), (62, 66, 69)), (21, (43, 50), (62, 66, 71))):
        a(takt, 0, lh, 3.6, 46); a(takt, 0, rh, 3.2, 46)
    a(18, 3, 74, 1, 40); a(19, 3, 76, 1, 40); a(20, 3, 74, 1, 40); a(21, 3, 78, 1, 42)
    a(22, 0, (45, 52), 1, 48); a(22, 0, (61, 64, 69), 1, 48); a(22, 1, (38, 50, 57), 3, 56); a(22, 1, (66, 69, 74), 3, 56)
    # Nutzen: voll und hell
    for takt, lh, rh, o1, o2 in ((23, (38, 50), (66, 69, 74), 81, 78), (24, (43, 55), (66, 71, 74), 79, 78)):
        a(takt, 0, lh, 2.6, 54); a(takt, 0, rh, 1.6, 54); a(takt, 1.5, rh[1:], 0.9, 42); a(takt, 2.5, o1, 1, 46); a(takt, 3.5, o2, 0.9, 42)
    a(25, 0, (42, 54), 2, 52); a(25, 0, (69, 74, 78), 1.6, 52); a(25, 2, (45, 57), 2, 52); a(25, 2, (64, 69, 73), 1.8, 54); a(25, 3, 76, 1, 48)
    # Schluss: die drei Töne vom Anfang, diesmal mit Antwort
    a(26, 0, (43, 50, 55), 4, 54); a(26, 0, (66, 71, 74), 4, 54); a(26, 2.5, 78, 1.5, 44)
    a(27, 0, (45, 52, 57), 4, 48); a(27, 0, 69, 1, 56); a(27, 1, 74, 1.5, 52); a(27, 2.5, 76, 1.5, 58)
    a(28, 0, (38, 45, 50, 57), 4, 60); a(28, 0, (66, 69, 74), 4, 62); a(28, 1.5, 81, 2.5, 38)

    noten = []
    for takt, schlag, ton, dauer, stark in n:
        versatz = 0 if (takt, schlag) == (0, 0) else rng.normal(0, 0.006)
        noten.append((takt * 4 + schlag + versatz + (ton % 12) * 0.0011, ton, dauer * 0.98, np.clip(stark * 0.6 + 50 + rng.normal(0, 2), 40, 104), 0.0))
    y = aus_bibliothek(noten, 0, "klavier", pedal=True)
    # Weicher Anschlag, etwas weniger Bauch, etwas mehr Luft
    y = filtern(filtern(y, "lowpass", 9000, 1), "highpass", 65)
    y = glocke(glocke(glocke(y, 380, -3.5, 0.7), 2400, 3.5, 0.6), 700, -1.0, 0.8)
    return verdichten(y * (0.12 / np.sqrt((y**2).mean())), -20, 2.6, 0.018, 0.22).astype(np.float32)


# ---------------------------------------------------------------- Zusammen


def main():
    spuren = {"klavier": klavier(), "flaeche": flaeche(), "zupfer": zupfer(), "bass": bass(), "schlagzeug": schlagzeug()}
    # Pegel der einzelnen Spuren angleichen: jede wird auf ihre Durchschnittslautstärke gebracht, dann gemischt
    ziel = {"klavier": -21.5, "flaeche": -26.0, "zupfer": -27.0, "bass": -25.5, "schlagzeug": -26.5}
    senden = {"klavier": 0.3, "flaeche": 0.34, "zupfer": 0.42, "bass": 0.0, "schlagzeug": 0.1}
    trocken, nass = leer(), leer()
    for name, x in spuren.items():
        laut = np.sqrt((x[np.abs(x).max(1) > 1e-4] ** 2).mean())
        x = x * (db(ziel[name]) / laut)
        spuren[name] = x
        trocken += x
        nass += x * senden[name]
        print(f"{name:11s} Spitze {20 * np.log10(np.abs(x).max()):6.1f} dB")
    bogen = verlauf([(0, db(-3)), (3.6, db(-3)), (4, db(-1)), (6.8, db(-1)), (7, 1), (12.8, 1), (13, db(-3)), (17.8, db(-3.5)), (18, db(-2)), (22.2, db(-1)), (22.3, 1), (25.9, db(0.5)), (26.2, db(-1)), (29.5, db(-0.5))])
    mix = (trocken + hall(nass, raum())) * bogen
    mix = filtern(mix, "highpass", 32)
    ende = int(29.5 * TAKT * SR)
    ausblenden = np.ones(LAENGE)
    b = int(2.2 * SR)
    ausblenden[ende - b : ende] = np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    ausblenden[ende:] = 0
    mix = mix * ausblenden[:, None]
    pfad = speichern(os.environ.get("MUSIK", "musik.wav"), mix)
    if not os.environ.get("MUSIK"):
        for name, x in spuren.items():
            speichern(f"spur-{name}.wav", x)
    print("Musik: %.1f LUFS, Schwankung %.1f LU, Spitze %.1f dB" % lautheit(pfad))


if __name__ == "__main__":
    main()
