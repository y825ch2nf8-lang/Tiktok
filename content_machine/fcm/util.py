"""Kleine Helfer: Logging, FFmpeg, JSON, Slugs."""
from __future__ import annotations

import json
import logging
import re
import shutil
import subprocess
import unicodedata
from dataclasses import asdict, is_dataclass
from pathlib import Path
from typing import Any, List

log = logging.getLogger("fcm")


def setup_logging(verbose: bool = False) -> None:
    logging.basicConfig(level=logging.DEBUG if verbose else logging.INFO,
                        format="%(asctime)s %(levelname)-7s %(message)s", datefmt="%H:%M:%S")


class FcmError(RuntimeError):
    pass


def require(binary: str) -> str:
    path = shutil.which(binary)
    if not path:
        raise FcmError(f"'{binary}' nicht gefunden – bitte installieren (siehe README)")
    return path


def run(cmd: List[str], **kw: Any) -> subprocess.CompletedProcess:
    log.debug("$ %s", " ".join(map(str, cmd)))
    res = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)
    if res.returncode != 0:
        raise FcmError(f"{Path(str(cmd[0])).name} fehlgeschlagen:\n{res.stderr[-1500:]}")
    return res


def probe_duration(path: Path) -> float:
    res = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path])
    return float(res.stdout.strip())


def slugify(text: str, maxlen: int = 50) -> str:
    text = text.replace("ß", "ss").replace("ä", "ae").replace("ö", "oe").replace("ü", "ue")
    text = text.replace("Ä", "Ae").replace("Ö", "Oe").replace("Ü", "Ue")
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    text = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return text[:maxlen].strip("-") or "video"


def _default(o: Any) -> Any:
    if is_dataclass(o):
        return asdict(o)
    if isinstance(o, Path):
        return str(o)
    raise TypeError(type(o))


def write_json(path: Path, data: Any) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, default=_default), encoding="utf-8")
    return path


def read_json(path: Path) -> Any:
    return json.loads(Path(path).read_text(encoding="utf-8"))
