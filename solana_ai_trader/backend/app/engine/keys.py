"""Wallet-Schlüssel laden – nur aus einer Datei (Pfad über SOLANA_KEYPAIR_PATH), nie loggen, nie speichern."""
from __future__ import annotations

import json
import os
from pathlib import Path


class KeyLoadError(Exception):
    """Fehlermeldungen enthalten nie den Dateiinhalt."""


class SecretKeypair:
    """Hülle um solders.Keypair: repr/str zeigen nur die öffentliche Adresse (solders' str() zeigt den Schlüssel!)."""

    __slots__ = ("_kp",)

    def __init__(self, kp):
        self._kp = kp

    @property
    def pubkey(self):
        return self._kp.pubkey()

    def signer(self):
        """Nur zum Signieren übergeben – nicht ausgeben."""
        return self._kp

    def __repr__(self) -> str:
        pk = str(self.pubkey)
        return f"SecretKeypair(pubkey={pk[:4]}…{pk[-4:]}, secret=***)"

    __str__ = __repr__

    def __format__(self, spec: str) -> str:
        return repr(self)

    def __reduce__(self):
        raise TypeError("Schlüssel dürfen nicht serialisiert werden")


def load_keypair(path: str | os.PathLike) -> SecretKeypair:
    p = Path(path)
    if not p.is_file():
        raise KeyLoadError(f"Schlüsseldatei nicht gefunden: {p}")
    try:
        data = json.loads(p.read_text())
    except (OSError, ValueError):
        raise KeyLoadError("Schlüsseldatei ist kein gültiges JSON (erwartet: JSON-Array mit 64 Zahlen)") from None
    if not (isinstance(data, list) and len(data) == 64 and all(isinstance(x, int) and 0 <= x <= 255 for x in data)):
        raise KeyLoadError("Schlüsseldatei hat nicht das erwartete Format (JSON-Array mit 64 Zahlen, Solana-CLI-Format)")
    try:
        from solders.keypair import Keypair
        kp = Keypair.from_bytes(bytes(data))
    except Exception:
        raise KeyLoadError("Schlüssel ist ungültig (64 Bytes, aber kein gültiges Ed25519-Schlüsselpaar)") from None
    finally:
        del data
    return SecretKeypair(kp)


def file_is_private(path: str | os.PathLike) -> bool:
    try:
        return (os.stat(path).st_mode & 0o077) == 0
    except OSError:
        return False
