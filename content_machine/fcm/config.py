"""Konfiguration: config/default.yaml + optional config/local.yaml + .env."""
from __future__ import annotations

import copy
import os
from pathlib import Path
from typing import Any, Dict, Optional

import yaml

ROOT = Path(__file__).resolve().parent.parent


class Cfg(dict):
    """Dict mit Attributzugriff: cfg.render.fps"""

    def __getattr__(self, key: str) -> Any:
        try:
            val = self[key]
        except KeyError:
            raise AttributeError(key) from None
        return Cfg(val) if isinstance(val, dict) and not isinstance(val, Cfg) else val

    def __setattr__(self, key: str, value: Any) -> None:
        self[key] = value


def _merge(base: Dict, over: Dict) -> Dict:
    out = copy.deepcopy(base)
    for k, v in (over or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


def _load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        os.environ.setdefault(key.strip(), val.strip().strip('"').strip("'"))


def load_config(path: Optional[Path] = None) -> Cfg:
    _load_dotenv(ROOT / ".env")
    data = yaml.safe_load((ROOT / "config" / "default.yaml").read_text(encoding="utf-8"))
    local = ROOT / "config" / "local.yaml"
    if local.exists():
        data = _merge(data, yaml.safe_load(local.read_text(encoding="utf-8")) or {})
    if path:
        data = _merge(data, yaml.safe_load(Path(path).read_text(encoding="utf-8")) or {})
    cfg = Cfg(data)
    return cfg


def resolve(rel: str | Path) -> Path:
    p = Path(rel)
    return p if p.is_absolute() else ROOT / p


def secret(name: str) -> str:
    return os.environ.get(name, "").strip()
