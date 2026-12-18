#!/usr/bin/env python3
"""„Brötchen-Hüpfer“: eigene Titelmusik für die POV-Serie „Bäckerei Kurt“ (Skill `real-music`).

Eigene Melodie, kein Zitat. Stimmung: frech, gut gelaunt, morgens um sieben in der Backstube –
Bett UNTER Dialog. F-Dur, 128 BPM, 18 Takte (≈ 33,8 s): Intro – A (Xylophon) – B (Marimba + Glockenspiel) – Schluss.
Oom-pah-Pizzicato-Bass, Holzblock auf den Offbeats, Shaker. Immer nur EINE Melodielinie vorn.

Instrumente (alle CC0, VSCO-2-CE / VCSL): Xylophon, Marimba, Glockenspiel, Celli/Violinen pizzicato,
Kontrabass, Holzblock, Shaker, große Trommel, Becken.

Aufruf:
    REAL_MUSIC_SAMPLES=content_machine/models/real_music \
    python3 content_machine/assets/scores/baeckerei_theme.py content_machine/assets/scores/baeckerei_theme
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / ".claude" / "skills" / "real-music" / "tools"))

from mixdown import finish  # noqa: E402
from patterns import Song  # noqa: E402
from sampler import Mix, configure_stdio  # noqa: E402

BPM = 128.0
BARS = 18

# F – Dm – Bb – C (I – vi – IV – V): heller Dur-Kreis
CHORDS = [((65, 69, 72), 41), ((62, 65, 69), 38), ((58, 62, 65), 34), ((60, 64, 67), 36)]

# Hüpf-Motiv (Achtel-Position, MIDI, Länge in Achteln): Sprünge nach oben, kurze Töne
THEME_A = [
    [(0, 72, 1), (1, 77, 1), (2, 76, 1), (3, 77, 1), (4, 81, 2), (6, 79, 1), (7, 77, 1)],
    [(0, 74, 1), (2, 77, 1), (3, 74, 1), (4, 69, 2), (6, 72, 1), (7, 74, 1)],
    [(0, 70, 1), (1, 74, 1), (2, 77, 1), (3, 82, 1), (4, 81, 1), (5, 79, 1), (6, 77, 2)],
    [(0, 76, 1), (1, 77, 1), (2, 79, 2), (4, 72, 1), (5, 74, 1), (6, 76, 2)],
]
THEME_B = [
    [(0, 81, 2), (2, 77, 1), (3, 81, 1), (4, 84, 2), (6, 81, 2)],
    [(0, 81, 1), (1, 77, 1), (2, 74, 2), (4, 77, 1), (5, 81, 1), (6, 77, 2)],
    [(0, 82, 2), (2, 77, 1), (3, 74, 1), (4, 82, 1), (5, 81, 1), (6, 79, 2)],
    [(0, 79, 1), (1, 77, 1), (2, 76, 1), (3, 74, 1), (4, 72, 4)],
]


def lead(song: Song, b: int, notes, inst: str, vel: float, oct: int = 0, legato: float = 0.7, pan: float = -0.05, main: bool = True):
    for s, m, ln in notes:
        t = song.bar(b) + s * song.e8
        song.play(inst, t, m + oct, vel + (0.06 if s in (0, 4) else -0.04), dur=ln * song.e8 * legato, pan=pan, human=0.0)
        if main:
            song.notes.append((round(t, 4), m + oct))


def oompah(song: Song, b: int, triad, root: int, vel: float):
    """Bass auf 1 und 3, Pizzicato-Akkord auf 2 und 4 (Polka-Hüpfer)."""
    for s, m in ((0, root), (4, root + 7)):
        song.play("大提琴拨奏", song.bar(b) + s * song.e8, m + 12, vel, human=0.003, pan=-0.1)
        song.play("低音提琴", song.bar(b) + s * song.e8, m, vel * 0.7, human=0.003)
    for s in (2, 6):
        for m in triad:
            song.play("小提琴拨奏", song.bar(b) + s * song.e8, m, vel * 0.55, human=0.003, pan=0.15)


def tick(song: Song, b: int, vel: float, shaker: float = 0.0):
    for s in (1, 3, 5, 7):
        song.play("梆子", song.bar(b) + s * song.e8, 60, vel * (1.0 if s in (3, 7) else 0.75), human=0.002, pan=0.12)
    if shaker:
        for s in range(8):
            song.play("沙锤↓" if s % 2 == 0 else "沙锤↑", song.bar(b) + s * song.e8, 60, shaker * (1.0 if s % 2 else 0.7), human=0.002, pan=0.12)


def build(out_prefix: str, stems: bool = False) -> dict:
    song_len = BARS * 4 * 60.0 / BPM
    mix = Mix(song_len + 3.0, seed=31)
    song = Song(mix, bpm=BPM, start=0.05)
    for b in range(1):  # Intro: nur Hüpf-Bass + Holzblock
        oompah(song, b, CHORDS[0][0], CHORDS[0][1], 0.55)
        tick(song, b, 0.4)
    for k in range(8):  # A: Xylophon
        b = 1 + k
        triad, root = CHORDS[k % 4]
        lead(song, b, THEME_A[k % 4], "木琴", 0.62)
        oompah(song, b, triad, root, 0.58)
        tick(song, b, 0.42, shaker=0.22 if k >= 2 else 0.0)
        if k % 2 == 0:
            song.play("大鼓", song.bar(b), 60, 0.42)
    song.play("对镲", song.bar(9), 60, 0.32, pan=0.1)
    for k in range(8):  # B: Marimba, Glockenspiel tupft eine Oktave höher (leise)
        b = 9 + k
        triad, root = CHORDS[k % 4]
        lead(song, b, THEME_B[k % 4], "马林巴", 0.64)
        if k % 2 == 1:
            lead(song, b, THEME_B[k % 4][:2], "钟琴", 0.3, oct=0, legato=0.5, pan=0.12, main=False)
        oompah(song, b, triad, root, 0.6)
        tick(song, b, 0.45, shaker=0.26)
        song.play("大鼓", song.bar(b), 60, 0.45)
    # Schluss: F-Dur-Tupfer
    b = 17
    for m in (65, 69, 72):
        song.play("小提琴拨奏", song.bar(b), m + 12, 0.6, pan=0.1)
    song.play("木琴", song.bar(b), 77, 0.7)
    song.notes.append((round(song.bar(b), 4), 77))
    song.play("大提琴拨奏", song.bar(b), 41 + 12, 0.7, pan=-0.1)
    song.play("低音提琴", song.bar(b), 41, 0.7)
    song.play("大鼓", song.bar(b), 60, 0.55)
    return finish(
        mix, out_prefix, lufs=-16.0, wet=0.10, stems=stems, notes=song.notes,
        targets={"木琴": -3.0, "马林巴": -3.0, "钟琴": -14.0, "大提琴拨奏": -8.0, "小提琴拨奏": -12.0, "低音提琴": -12.0,
                 "梆子": -13.0, "沙锤↓": -20.0, "沙锤↑": -20.0, "大鼓": -12.0, "对镲": -18.0},
    )


def main() -> int:
    configure_stdio()
    ap = argparse.ArgumentParser(description="Brötchen-Hüpfer rendern (WAV + MP3).")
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
