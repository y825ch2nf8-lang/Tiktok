#!/usr/bin/env python3
"""Lädt eine deutsche Piper-Stimme nach models/voices/.

    python tools/download_voice.py            # Thorsten "high" (beste Qualität, Hugging Face, ~110 MB)
    python tools/download_voice.py --low      # Thorsten "low" (GitHub-Release, 16 kHz, ~60 MB)
    python tools/download_voice.py --story    # + Figuren-Stimmen für POV-Storys: Kerstin (CC0), Ramona, Eva K,
                                              #   Karlsson (M-AILABS) – je ~60 MB, GitHub-Release

Danach in config/local.yaml:  voice: { piper_model: "models/voices/<datei>.onnx" }
Stimme: Thorsten-Voice (CC0) – https://github.com/thorstenMueller/Thorsten-Voice
"""
import sys
import tarfile
import urllib.request
from pathlib import Path

DEST = Path(__file__).resolve().parent.parent / "models" / "voices"
HF = "https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/high/"
LOW = "https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-de-thorsten-low.tar.gz"


def get(url: str, out: Path) -> None:
    print(f"lade {url}")
    urllib.request.urlretrieve(url, out)


def main() -> int:
    DEST.mkdir(parents=True, exist_ok=True)
    if "--story" in sys.argv:
        for v in ("thorsten-low", "kerstin-low", "ramona-low", "eva_k-x-low", "karlsson-low"):
            if (DEST / f"de-{v}.onnx").exists():
                continue
            tgz = DEST / f"{v}.tar.gz"
            get(LOW.replace("thorsten-low", v), tgz)
            with tarfile.open(tgz) as t:
                for m in t.getmembers():
                    if m.name.endswith("MODEL_CARD"):
                        m.name = f"MODEL_CARD_{v}"
                    t.extract(m, DEST, filter="data")
            tgz.unlink()
        print("fertig: Figuren-Stimmen in models/voices/ (Lizenzen: MODEL_CARD_*)")
        return 0
    if "--low" in sys.argv:
        tgz = DEST / "thorsten-low.tar.gz"
        get(LOW, tgz)
        with tarfile.open(tgz) as t:
            t.extractall(DEST, filter="data")
        tgz.unlink()
        print("fertig: models/voices/de-thorsten-low.onnx")
    else:
        for f in ("de_DE-thorsten-high.onnx", "de_DE-thorsten-high.onnx.json"):
            get(HF + f, DEST / f)
        print('fertig – in config/local.yaml setzen:  voice: {piper_model: "models/voices/de_DE-thorsten-high.onnx"}')
    return 0


if __name__ == "__main__":
    sys.exit(main())
