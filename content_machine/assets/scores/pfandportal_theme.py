#!/usr/bin/env python3
"""Pfandportal-Thema: eigene Komposition mit echten CC0-Instrumenten (Skill `real-music`).

Stimmung: schleichend, schräg, ein bisschen Sci-Fi. Gebaut als Bett UNTER Dialog:
- d-Moll, 104 BPM, 24 Takte (~55 s). produce.py kürzt auf Videolänge oder schleift taktgenau.
- immer nur EINE bewegte Linie gleichzeitig (Marimba ODER Flöte), Bass trägt.
- Melodie sparsam; produce.py legt das Bett ~20 dB unter die Stimme und duckt es beim Sprechen.

Instrumente (alle CC0): Kontrabass pizzicato, Marimba, Tempelblöcke, Vibraphon,
Glockenspiel, Flöte staccato, Streicher lang, Posaune staccato (VCSL, VSCO-2-CE).

Aufruf (Samples via REAL_MUSIC_SAMPLES, siehe .claude/skills/real-music):
    REAL_MUSIC_SAMPLES=content_machine/models/real_music \
    python3 content_machine/assets/scores/pfandportal_theme.py content_machine/assets/scores/pfandportal_theme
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

BPM = 104.0
BARS = 24

# Dm – Bb – Gm – A (i – VI – iv – V)
CHORDS = [
    ((50, 53, 57), 38),  # Dm
    ((46, 50, 53), 34),  # Bb
    ((43, 46, 50), 43),  # Gm
    ((45, 49, 52), 45),  # A
]

# Schleich-Thema (Achtel-Position, MIDI, Länge in Achteln)
THEME = [
    [(0, 62, 1), (2, 65, 1), (3, 64, 1), (4, 62, 1), (6, 69, 2)],
    [(0, 70, 1), (2, 69, 1), (3, 67, 1), (4, 65, 2), (7, 62, 1)],
    [(0, 67, 1), (2, 70, 1), (3, 69, 1), (4, 67, 1), (6, 62, 2)],
    [(0, 61, 1), (1, 64, 1), (2, 67, 1), (3, 70, 1), (4, 69, 3)],
]
# Antwort-Variante für den B-Teil (Flöte, eine Oktave höher, luftiger)
THEME_B = [
    [(0, 74, 2), (3, 72, 1), (4, 74, 1), (6, 77, 2)],
    [(0, 74, 1), (2, 72, 1), (4, 70, 3)],
    [(0, 70, 2), (3, 69, 1), (4, 70, 1), (6, 74, 2)],
    [(0, 73, 1), (2, 76, 1), (4, 73, 3)],
]

# Gehender Pizzicato-Bass (Viertel), leicht chromatisch = „schleichen“
WALK = [
    (38, 41, 45, 44),
    (34, 38, 41, 40),
    (43, 46, 50, 49),
    (45, 44, 43, 37),
]


def lead(song: Song, b: int, notes, inst: str, vel: float, oct: int = 0, early: float = 0.0):
    """Melodie wie patterns.melody, aber mit Versatz-Korrektur (checks.py timing) und ohne Zufalls-Jitter."""
    for s, m, ln in notes:
        t = song.bar(b) + s * song.e8 - early
        song.play(inst, t, m + oct, vel + (0.08 if s in (0, 2) else -0.06 if s in (1, 4) else 0.0), pan=-0.05, human=0.0)
        song.notes.append((round(t + early, 4), m + oct))


def triangle(song: Song, b: int, vel: float):
    song.play("三角铁", song.bar(b), 60, vel, pan=0.15)


def walk(song: Song, b: int, i: int, vel: float):
    for k, m in enumerate(WALK[i % 4]):
        song.play("低音提琴", song.bar(b) + k * song.q, m, vel * (1.0 if k % 2 == 0 else 0.82), human=0.004)


def ticktock(song: Song, b: int, vel: float):
    for s, inst in ((2, "木鱼高"), (6, "木鱼低")):
        song.play(inst, song.bar(b) + s * song.e8, 60, vel, human=0.003, pan=0.1 if inst == "木鱼高" else -0.1)


def vibes(song: Song, b: int, triad, vel: float):
    r, t3, f5 = triad
    for j, m in enumerate((r + 12, t3 + 12, f5 + 12)):
        song.play("颤音琴", song.bar(b) + j * 0.03, m, vel, dur=song.beats * song.q * 0.9, pan=0.05)


def sparkle(song: Song, b: int, vel: float):
    for j, m in enumerate((86, 89, 93)):
        song.play("钟琴", song.bar(b) + j * song.s16, m, vel - j * 0.05, pan=0.12)


def build(out_prefix: str, stems: bool = False) -> dict:
    song_len = BARS * 4 * 60.0 / BPM
    mix = Mix(song_len + 3.0, seed=23)
    song = Song(mix, bpm=BPM, start=0.1)

    # Intro (Takt 0–1): nur Bass + Vibraphon-Schimmer
    for b in range(2):
        triad, _ = CHORDS[b % 4]
        walk(song, b, b, 0.55)
        vibes(song, b, triad, 0.30)
    sparkle(song, 1, 0.38)

    # A (Takt 2–9): Marimba-Thema + Bass + Tick-Tack
    for k in range(8):
        b = 2 + k
        triad, _ = CHORDS[k % 4]
        lead(song, b, THEME[k % 4], "马林巴", 0.62, oct=12, early=0.012)
        if k % 2 == 0:
            triangle(song, b, 0.30)
        walk(song, b, k, 0.62)
        ticktock(song, b, 0.42)
        if k >= 4:
            vibes(song, b, triad, 0.22)

    # B (Takt 10–17): Flöte übernimmt (Marimba pausiert), Streicher-Fläche, Glockenspiel-Funken
    for k in range(8):
        b = 10 + k
        triad, _ = CHORDS[k % 4]
        lead(song, b, THEME_B[k % 4], "长笛断奏", 0.55)
        walk(song, b, k, 0.66)
        ticktock(song, b, 0.36)
        string_pad(song, b, triad, vel=0.26)
        if k % 4 == 0:
            sparkle(song, b, 0.40)
    # Posaunen-Knopf am Ende von B (komischer Absacker)
    for j, m in enumerate((46, 45, 44)):
        song.play("长号断奏", song.bar(17) + (4 + j) * song.e8, m, 0.55 - j * 0.04, pan=-0.1)

    # A' (Takt 18–23): Thema zurück, Bass etwas fetter, Schluss-Kadenz
    for k in range(6):
        b = 18 + k
        triad, _ = CHORDS[k % 4]
        if k < 5:
            lead(song, b, THEME[k % 4], "马林巴", 0.66, oct=12, early=0.012)
            if k % 2 == 0:
                triangle(song, b, 0.30)
            walk(song, b, k, 0.66)
            ticktock(song, b, 0.42)
            vibes(song, b, triad, 0.22)
    song.play("低音提琴", song.bar(23), 38, 0.75)
    song.play("马林巴", song.bar(23), 74, 0.6)
    song.play("颤音琴", song.bar(23) + 0.05, 74, 0.35, dur=1.5)
    sparkle(song, 23, 0.34)

    return finish(
        mix,
        out_prefix,
        lufs=-16.0,
        wet=0.18,
        stems=stems,
        notes=song.notes,
        # Unter Dialog: Bass/Fundament etwas lauter (+2 dB laut arranging-rules), Melodie zurückhaltend
        targets={"马林巴": -3.0, "长笛断奏": -4.0, "低音提琴": -12.0, "木鱼": -13.0, "三角铁": -15.0,
                 "颤音琴": -17.0, "钟琴": -10.0, "弦乐长音": -17.0, "长号断奏": -9.0},
    )


def main() -> int:
    configure_stdio()
    ap = argparse.ArgumentParser(description="Pfandportal-Thema rendern (WAV + MP3).")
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
