"""Nachbearbeitung der Blender-Kulissen: entrauschen (der Blender-Build hat kein OIDN), auf 1210×2150 hochskalieren,
leicht schärfen, Vignette + feines Filmkorn, als JPG nach assets/plates/<ordner>/.

    python3 -m fcm.story.plates_post <png-ordner> [ordner=heist]
"""
from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
W, H = 1210, 2150


def finish(src: np.ndarray, seed: int = 0) -> np.ndarray:
    img = cv2.fastNlMeansDenoisingColored(src, None, 7, 7, 7, 21)
    img = cv2.bilateralFilter(img, 5, 18, 5)
    img = cv2.resize(img, (W, H), interpolation=cv2.INTER_LANCZOS4)
    blur = cv2.GaussianBlur(img, (0, 0), 2.2)
    img = cv2.addWeighted(img, 1.35, blur, -0.35, 0)                       # Unscharf-Maske
    f = img.astype(np.float32) / 255.0
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.sqrt(((xx - W / 2) / (W * 0.62)) ** 2 + ((yy - H / 2) / (H * 0.62)) ** 2)
    f *= (1.0 - 0.38 * np.clip(r - 0.35, 0, 1) ** 1.6)[..., None]          # Vignette
    f = np.clip((f - 0.5) * 1.06 + 0.5, 0, 1)                              # etwas Kontrast
    rng = np.random.default_rng(seed)
    f += rng.normal(0, 0.012, (H, W, 1)).astype(np.float32)                # feines Korn (kein Plastik-Look)
    return (np.clip(f, 0, 1) * 255).astype(np.uint8)


def main(argv):
    src = Path(argv[1])
    out = ROOT / "assets" / "plates" / (argv[2] if len(argv) > 2 else "heist")
    out.mkdir(parents=True, exist_ok=True)
    for i, p in enumerate(sorted(src.glob("*.png"))):
        im = cv2.imread(str(p))
        cv2.imwrite(str(out / (p.stem + ".jpg")), finish(im, i), [cv2.IMWRITE_JPEG_QUALITY, 92])
        print(out / (p.stem + ".jpg"))


if __name__ == "__main__":
    main(sys.argv)
