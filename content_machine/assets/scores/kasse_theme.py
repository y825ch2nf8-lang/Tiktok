#!/usr/bin/env python3
"""„Kassen-Schleicher“: eigene Titelmusik für die POV-Serie „Die Oma an der Kasse“ (Skill `real-music`).

Eigene Melodie, kein Zitat. Stimmung: schelmisch-spannend wie ein kleiner Supermarkt-Krimi –
Bett UNTER Dialog (produce.py legt es ~20 dB unter die Stimme und lässt es vor Pointen aussetzen).
- g-Moll, 116 BPM, 24 Takte (≈ 49,7 s): Intro – A (Marimba) – B (Flöte staccato) – A' (beide) – Schluss.
- immer nur EINE Melodielinie im Vordergrund; Pizzicato-Bass schleicht, Holzblock tickt wie eine Uhr.

Instrumente (alle CC0, VSCO-2-CE / VCSL): Marimba, Flöte staccato, Violinen/Celli pizzicato,
Kontrabass, Streicher lang, Holzblock, Shaker, große Trommel, Becken.

Aufruf:
    REAL_MUSIC_SAMPLES=content_machine/models/real_music \
    python3 content_machine/assets/scores/kasse_theme.py content_machine/assets/scores/kasse_theme
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / ".claude" / "skills" / "real-music" / "tools"))

from mixdown import finish  # noqa: E402
from patterns import Song, string_pad  # noqa: E402
from sampler import Mix, configure_stdio  # noqa: E402

BPM = 116.0
BARS = 24

# Gm – Cm – Eb – D (i – iv – VI – V): schleichender Moll-Kreis mit Leitton-Spannung am Taktende
CHORDS = [
    ((55, 58, 62), 43),  # Gm
    ((55, 60, 63), 36),  # Cm
    ((55, 58, 63), 39),  # Eb
    ((54, 57, 62), 38),  # D
]

# Schleich-Motiv (Achtel-Position, MIDI, Länge in Achteln) – kurze Töne, Pausen, Leitton fis
THEME_A = [
    [(0, 67, 1), (2, 70, 1), (3, 69, 1), (4, 67, 2), (7, 66, 1)],
    [(0, 67, 1), (2, 72, 1), (3, 70, 1), (4, 67, 2), (6, 63, 1), (7, 65, 1)],
    [(0, 67, 1), (1, 70, 1), (2, 75, 2), (4, 74, 1), (5, 72, 1), (6, 70, 2)],
    [(0, 69, 2), (2, 66, 1), (3, 69, 1), (4, 74, 3)],
]
# Flöten-Antwort (B-Teil): höher, „neugierig“, endet offen auf der Dominante
THEME_B = [
    [(0, 74, 1), (1, 74, 1), (2, 79, 1), (4, 77, 1), (5, 75, 1), (6, 74, 2)],
    [(0, 72, 1), (1, 75, 1), (2, 79, 2), (4, 75, 1), (6, 72, 2)],
    [(0, 70, 1), (1, 74, 1), (2, 79, 1), (3, 77, 1), (4, 75, 2), (6, 74, 1), (7, 72, 1)],
    [(0, 74, 3), (3, 69, 1), (4, 66, 1), (5, 69, 1), (6, 74, 2)],
]


def lead(song: Song, b: int, notes, inst: str, vel: float, oct: int = 0, legato: float = 0.7, pan: float = -0.05):
    """Melodie ohne Zufalls-Jitter (checks.py timing); kurze Töne = Staccato-Schleichen."""
    for s, m, ln in notes:
        t = song.bar(b) + s * song.e8
        song.play(inst, t, m + oct, vel + (0.06 if s in (0, 4) else -0.04), dur=ln * song.e8 * legato,
                  pan=pan, human=0.0)
        song.notes.append((round(t, 4), m + oct))


def sneak_bass(song: Song, b: int, root: int, vel: float):
    """Pizzicato-Bass auf 1 und 3, chromatischer Vorhalt auf 4+ zum nächsten Grundton."""
    nxt = {43: 36, 36: 39, 39: 38, 38: 43}[root]
    for s, m, v in ((0, root, 1.0), (2, root + 7, 0.7), (4, root + 12, 0.85), (6, root + 7, 0.7)):
        song.play("大提琴拨奏", song.bar(b) + s * song.e8, m + 12, vel * v, human=0.003, pan=-0.1)
    song.play("大提琴拨奏", song.bar(b) + 7 * song.e8, nxt + 12 + (1 if nxt < root else -1), vel * 0.6,
              human=0.003, pan=-0.1)
    song.play("低音提琴", song.bar(b), root, vel * 0.9, human=0.003)


def tick(song: Song, b: int, vel: float, shaker: float = 0.0):
    """Holzblock auf den Offbeats (Uhr tickt), optional Shaker-Achtel."""
    for s in (1, 3, 5, 7):
        song.play("梆子", song.bar(b) + s * song.e8, 60, vel * (1.0 if s in (3, 7) else 0.75), human=0.002, pan=0.12)
    if shaker:
        for s in range(8):
            song.play("沙锤↓" if s % 2 == 0 else "沙锤↑", song.bar(b) + s * song.e8, 60,
                      shaker * (1.0 if s % 2 else 0.7), human=0.002, pan=0.12)


def build(out_prefix: str, stems: bool = False) -> dict:
    song_len = BARS * 4 * 60.0 / BPM
    mix = Mix(song_len + 3.0, seed=23)
    song = Song(mix, bpm=BPM, start=0.1)

    # Intro (Takt 0–1): nur Pizzicato-Bass + Holzblock
    for b in range(2):
        sneak_bass(song, b, CHORDS[b % 4][1], 0.55)
        tick(song, b, 0.4)

    # A (Takt 2–9): Marimba-Motiv
    for k in range(8):
        b = 2 + k
        triad, root = CHORDS[k % 4]
        lead(song, b, THEME_A[k % 4], "马林巴", 0.66)
        sneak_bass(song, b, root, 0.58)
        tick(song, b, 0.42, shaker=0.22 if k >= 4 else 0.0)
        if k % 4 == 0:
            song.play("大鼓", song.bar(b), 60, 0.42)

    # B (Takt 10–17): Flöte staccato übernimmt, Streicher-Fläche leise darunter
    for k in range(8):
        b = 10 + k
        triad, root = CHORDS[k % 4]
        lead(song, b, THEME_B[k % 4], "长笛断奏", 0.6, legato=0.6, pan=0.05)
        sneak_bass(song, b, root, 0.6)
        string_pad(song, b, triad, vel=0.2)
        tick(song, b, 0.45, shaker=0.26)
        if k % 2 == 0:
            song.play("大鼓", song.bar(b), 60, 0.45)
    song.play("对镲", song.bar(10), 60, 0.35, pan=0.1)

    # A' (Takt 18–21): Marimba-Motiv, Flöte eine Oktave höher gedoppelt (leise)
    for k in range(4):
        b = 18 + k
        triad, root = CHORDS[k % 4]
        lead(song, b, THEME_A[k % 4], "马林巴", 0.68)
        lead(song, b, THEME_A[k % 4], "长笛断奏", 0.38, oct=12, legato=0.55, pan=0.08)
        song.notes = song.notes[:-len(THEME_A[k % 4])]       # nur die Marimba gilt als Hauptmelodie
        sneak_bass(song, b, root, 0.62)
        string_pad(song, b, triad, vel=0.22)
        tick(song, b, 0.46, shaker=0.28)
        song.play("大鼓", song.bar(b), 60, 0.48)

    # Schluss (Takt 22–23): g-Moll-Tupfer, dann Stille – „und jetzt?“
    for m in (55, 58, 62):
        song.play("小提琴拨奏", song.bar(22), m + 12, 0.6, pan=0.1)
    song.play("马林巴", song.bar(22), 67, 0.7)
    song.notes.append((round(song.bar(22), 4), 67))
    song.play("大提琴拨奏", song.bar(22), 43 + 12, 0.7, pan=-0.1)
    song.play("低音提琴", song.bar(22), 43, 0.7)
    song.play("大鼓", song.bar(22), 60, 0.55)
    song.play("梆子", song.bar(22) + 2 * song.e8, 60, 0.5, pan=0.12)

    return finish(
        mix,
        out_prefix,
        lufs=-16.0,
        wet=0.10,
        stems=stems,
        notes=song.notes,
        # Unter Dialog: Melodie zurückhaltend, Bass + Holzblock tragen
        targets={"马林巴": -3.0, "长笛断奏": -5.0, "大提琴拨奏": -8.0, "小提琴拨奏": -10.0, "低音提琴": -12.0,
                 "弦乐长音": -18.0, "梆子": -13.0, "沙锤↓": -20.0, "沙锤↑": -20.0, "大鼓": -12.0, "对镲": -18.0},
    )


def main() -> int:
    configure_stdio()
    ap = argparse.ArgumentParser(description="Kassen-Schleicher rendern (WAV + MP3).")
    ap.add_argument("out", nargs="?", default=str(Path(__file__).with_suffix("")))
    ap.add_argument("--stems", action="store_true")
    args = ap.parse_args()
    info = build(args.out, stems=args.stems)
    info["bpm"], info["bars"], info["bar_s"] = BPM, BARS, 4 * 60.0 / BPM
    Path(args.out + ".json").write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(info, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
