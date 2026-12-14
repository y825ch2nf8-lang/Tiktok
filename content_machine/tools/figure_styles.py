#!/usr/bin/env python3
"""Figuren-Vorlagen als Vorschau-Sheets – dünner Aufruf von fcm.story.figstyle (dort liegt der Zeichencode).

    python3 tools/figure_styles.py [--out output/figuren_vorlagen] [--only ABCDE]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fcm.story.figstyle import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
