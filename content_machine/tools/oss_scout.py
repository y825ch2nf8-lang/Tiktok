#!/usr/bin/env python3
"""OSS-Scout: durchsucht GitHub nach Open-Source-Projekten für die Content Machine und bewertet sie
nach Aktualität, Lizenz, Popularität und Installierbarkeit (PyPI-Paket vorhanden?).

    python tools/oss_scout.py                     # Standard-Suchbegriffe -> docs/OSS_SCOUT_LATEST.md
    python tools/oss_scout.py "german tts" "video captions whisper"

Optional GITHUB_TOKEN setzen (höheres Rate-Limit). Bewertung:
  Aktualität  letzter Push < 90 Tage = 3, < 365 = 2, sonst 0; archiviert = ausgeschlossen
  Lizenz      MIT/Apache/BSD/ISC/Unlicense/CC0 = 3 (frei nutzbar), MPL/LGPL = 2, GPL/AGPL = 1 (Copyleft), keine = 0
  Popularität log10(Sterne)
"""
from __future__ import annotations

import datetime as dt
import math
import os
import sys
import time
from pathlib import Path

import requests

QUERIES = [
    "youtube shorts automation", "faceless video generator", "text to speech stars:>2000", "german tts",
    "word level timestamps whisper", "programmatic video stars:>1000", "video editing python stars:>1000",
    "ai video generation stars:>3000", "music generation stars:>2000", "n8n video workflow",
]
PERMISSIVE = {"MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "Unlicense", "CC0-1.0", "0BSD"}
WEAK = {"MPL-2.0", "LGPL-2.1", "LGPL-3.0"}
COPYLEFT = {"GPL-2.0", "GPL-3.0", "AGPL-3.0"}


def search(q: str, session: requests.Session, n: int = 10) -> list:
    r = session.get("https://api.github.com/search/repositories", params={"q": q, "sort": "stars", "per_page": n}, timeout=20)
    if r.status_code == 403:
        time.sleep(30)
        r = session.get("https://api.github.com/search/repositories", params={"q": q, "sort": "stars", "per_page": n}, timeout=20)
    r.raise_for_status()
    return r.json().get("items", [])


def on_pypi(name: str, session: requests.Session) -> bool:
    try:
        return session.get(f"https://pypi.org/pypi/{name}/json", timeout=10).ok
    except requests.RequestException:
        return False


def score(item: dict) -> dict:
    pushed = dt.datetime.fromisoformat(item["pushed_at"].replace("Z", "+00:00"))
    age = (dt.datetime.now(dt.timezone.utc) - pushed).days
    lic = (item.get("license") or {}).get("spdx_id") or "NONE"
    fresh = 3 if age < 90 else 2 if age < 365 else 0
    lic_s = 3 if lic in PERMISSIVE else 2 if lic in WEAK else 1 if lic in COPYLEFT else 0
    stars = item["stargazers_count"]
    total = fresh + lic_s + math.log10(stars + 1)
    return {"name": item["full_name"], "stars": stars, "license": lic, "age_days": age, "archived": item["archived"],
            "score": round(total, 2), "desc": (item.get("description") or "")[:90], "url": item["html_url"]}


def main(argv: list) -> int:
    s = requests.Session()
    s.headers["Accept"] = "application/vnd.github+json"
    if os.environ.get("GITHUB_TOKEN"):
        s.headers["Authorization"] = f"Bearer {os.environ['GITHUB_TOKEN']}"
    queries = argv or QUERIES
    lines = [f"# OSS-Scout – {dt.date.today()}", "",
             "Automatisch erzeugt mit `tools/oss_scout.py`. Sternzahlen sind ein Signal, kein Qualitätsbeweis – "
             "vor dem Einsatz README, Issues und Lizenz lesen.", ""]
    for q in queries:
        try:
            items = [score(i) for i in search(q, s) if not i["archived"]]
        except requests.RequestException as exc:
            lines += [f"## {q}", "", f"Fehler: {exc}", ""]
            continue
        items.sort(key=lambda x: -x["score"])
        lines += [f"## {q}", "", "| Repo | ★ | Lizenz | letzter Push | PyPI | Score | Beschreibung |", "|---|---|---|---|---|---|---|"]
        for it in items[:6]:
            pypi = "ja" if on_pypi(it["name"].split("/")[1].lower(), s) else "–"
            lines.append(f"| [{it['name']}]({it['url']}) | {it['stars']:,} | {it['license']} | vor {it['age_days']} T | "
                         f"{pypi} | {it['score']} | {it['desc'].replace('|', '/')} |")
        lines.append("")
        time.sleep(2)
    out = Path(__file__).resolve().parent.parent / "docs" / "OSS_SCOUT_LATEST.md"
    out.write_text("\n".join(lines), encoding="utf-8")
    print(f"geschrieben: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
