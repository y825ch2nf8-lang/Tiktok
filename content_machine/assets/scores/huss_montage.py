#!/usr/bin/env python3
"""„Huss-Montage“: eigene Trainings-Montage-Musik mit echten CC0-Instrumenten (Skill `real-music`).

Für die Serie „In dieser Stadt“ (Format „In this town … huss huss huss“). Eigene Melodie, kein Zitat.
Stimmung: heroisch-komisch, treibend – Bett UNTER Dialog (produce.py legt es ~20 dB unter die Stimme).
- c-Moll, 120 BPM, 32 Takte (64 s): Intro – A (Horn) – B (Trompete) – A' (voll) – Dur-Schluss.
- immer nur EINE Melodielinie, Spiccato-Ostinato und große Trommel tragen.

Instrumente (alle CC0, VSCO-2-CE / VCSL): Cello spiccato, Kontrabass, Horn, Trompete,
Posaune staccato, Streicher lang, große Trommel, kleine Trommel, Becken.

Aufruf:
    REAL_MUSIC_SAMPLES=content_machine/models/real_music \
    python3 content_machine/assets/scores/huss_montage.py content_machine/assets/scores/huss_montage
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

BPM = 120.0
BARS = 32

# Cm – Ab – Eb – Bb (i – VI – III – VII): klassischer „Aufbruch“-Kreis
CHORDS = [
    ((48, 51, 55), 36),  # Cm
    ((44, 48, 51), 32),  # Ab
    ((51, 55, 58), 39),  # Eb
    ((46, 50, 53), 34),  # Bb
]

# Horn-Thema (Achtel-Position, MIDI, Länge in Achteln) – steigt Takt für Takt an
THEME_A = [
    [(0, 60, 2), (3, 63, 1), (4, 67, 3), (7, 65, 1)],
    [(0, 63, 2), (2, 60, 1), (3, 63, 1), (4, 68, 3)],
    [(0, 67, 2), (3, 70, 1), (4, 67, 2), (6, 63, 2)],
    [(0, 65, 3), (3, 62, 1), (4, 65, 1), (5, 67, 1), (6, 70, 2)],
]
# Trompeten-Antwort (B-Teil), eine Lage höher, rhythmischer
THEME_B = [
    [(0, 72, 1), (1, 72, 1), (2, 75, 2), (4, 74, 1), (5, 72, 1), (6, 70, 2)],
    [(0, 72, 3), (3, 68, 1), (4, 72, 2), (6, 75, 2)],
    [(0, 79, 3), (3, 77, 1), (4, 75, 2), (6, 74, 2)],
    [(0, 74, 1), (1, 75, 1), (2, 77, 2), (4, 74, 4)],
]


def lead(song: Song, b: int, notes, inst: str, vel: float, oct: int = 0, early: float = 0.0, legato: float = 0.95):
    """Melodie ohne Zufalls-Jitter, mit Versatz-Korrektur (checks.py timing)."""
    for s, m, ln in notes:
        t = song.bar(b) + s * song.e8 - early
        song.play(inst, t, m + oct, vel + (0.06 if s in (0, 4) else -0.04), dur=ln * song.e8 * legato,
                  pan=-0.05, human=0.0)
        song.notes.append((round(t + early, 4), m + oct))


def ostinato(song: Song, b: int, root: int, vel: float, inst: str = "大提琴跳弓", up: int = 12):
    """Spiccato-Achtel unterhalb der Melodie-Lage: Grundton/Quinte im Wechsel (bleibt unter MIDI 60)."""
    r = root + up
    for s, m in enumerate((r, r, r + 7, r, r + 7, r, r + 7, r)):
        song.play(inst, song.bar(b) + s * song.e8, m, vel * (1.0 if s % 2 == 0 else 0.78), human=0.003,
                  pan=-0.2 if inst == "大提琴跳弓" else 0.25)


def kit(song: Song, b: int, kick: float, snare: float, fill: bool = False):
    for s in (0, 4):
        song.play("大鼓", song.bar(b) + s * song.e8, 60, kick, human=0.002)
    for s in (2, 6):
        if snare:
            song.play("军鼓", song.bar(b) + s * song.e8, 60, snare, human=0.003, pan=0.05)
    if fill:                                   # Sechzehntel-Auftakt in den nächsten Teil
        for i in range(4):
            song.play("军鼓", song.bar(b) + (12 + i) * song.s16, 60, 0.35 + i * 0.08, human=0.002, pan=0.05)


def crash(song: Song, b: int, vel: float):
    song.play("对镲", song.bar(b), 60, vel, pan=0.2)


def stabs(song: Song, b: int, triad, vel: float):
    r, t3, f5 = triad
    for s in (0, 3):
        for j, m in enumerate((r, t3, f5)):
            song.play("长号断奏", song.bar(b) + s * song.e8 + j * 0.004, m, vel - j * 0.04, pan=-0.12)


def build(out_prefix: str, stems: bool = False) -> dict:
    song_len = BARS * 4 * 60.0 / BPM
    mix = Mix(song_len + 3.0, seed=41)
    song = Song(mix, bpm=BPM, start=0.1)

    # Intro (Takt 0–1): nur Cello-Ostinato + große Trommel, Auftakt-Wirbel
    for b in range(2):
        ostinato(song, b, 36, 0.55)
        song.play("大鼓", song.bar(b), 60, 0.5)
    kit(song, 1, 0.0, 0.0, fill=True)

    # A (Takt 2–9): Horn-Thema
    for k in range(8):
        b = 2 + k
        triad, root = CHORDS[k % 4]
        lead(song, b, THEME_A[k % 4], "圆号", 0.62)
        ostinato(song, b, root, 0.58)
        song.play("低音提琴", song.bar(b), root, 0.6, human=0.003)
        song.play("低音提琴", song.bar(b) + 4 * song.e8, root, 0.5, human=0.003)
        kit(song, b, 0.5, 0.28 if k >= 4 else 0.0, fill=(k == 7))
    crash(song, 2, 0.45)

    # B (Takt 10–17): Trompete übernimmt, Violine verdoppelt das Ostinato, Streicher-Fläche
    for k in range(8):
        b = 10 + k
        triad, root = CHORDS[k % 4]
        lead(song, b, THEME_B[k % 4], "小号", 0.58)
        ostinato(song, b, root, 0.58)
        song.play("低音提琴", song.bar(b), root, 0.62, human=0.003)
        song.play("低音提琴", song.bar(b) + 4 * song.e8, root, 0.52, human=0.003)
        string_pad(song, b, triad, vel=0.24)
        kit(song, b, 0.55, 0.34, fill=(k == 7))
    crash(song, 10, 0.5)

    # A' (Takt 18–29): Horn-Thema mit Posaunen-Stößen, alles voll
    for k in range(12):
        b = 18 + k
        triad, root = CHORDS[k % 4]
        lead(song, b, THEME_A[k % 4], "圆号", 0.66)
        ostinato(song, b, root, 0.6)
        song.play("低音提琴", song.bar(b), root, 0.64, human=0.003)
        song.play("低音提琴", song.bar(b) + 4 * song.e8, root, 0.54, human=0.003)
        if k % 2 == 1:
            stabs(song, b, triad, 0.46)
        string_pad(song, b, triad, vel=0.26)
        kit(song, b, 0.58, 0.36, fill=(k == 11))
    crash(song, 18, 0.5)
    crash(song, 26, 0.45)

    # Schluss (Takt 30–31): C-Dur-Akkord (picardische Terz) – „geschafft“, dann Ausklang
    for m in (48, 52, 55):
        song.play("弦乐长音", song.bar(30), m + 12, 0.4, dur=4.0)
        song.play("长号断奏", song.bar(30), m, 0.55)
    song.play("圆号", song.bar(30), 67, 0.62, dur=3.0)
    song.play("小号", song.bar(30), 72, 0.55, dur=2.0)
    song.notes.append((round(song.bar(30), 4), 72))
    song.play("低音提琴", song.bar(30), 36, 0.7)
    song.play("大鼓", song.bar(30), 60, 0.7)
    crash(song, 30, 0.55)

    return finish(
        mix,
        out_prefix,
        lufs=-16.0,
        wet=0.16,
        stems=stems,
        notes=song.notes,
        # Unter Dialog: Melodie zurückhaltend, Ostinato + Trommel tragen
        targets={"圆号": -3.0, "小号": -3.0, "大提琴跳弓": -10.0, "低音提琴": -12.0,
                 "弦乐长音": -17.0, "长号断奏": -10.0, "大鼓": -10.0, "军鼓": -14.0, "对镲": -16.0},
    )


def main() -> int:
    configure_stdio()
    ap = argparse.ArgumentParser(description="Huss-Montage rendern (WAV + MP3).")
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
