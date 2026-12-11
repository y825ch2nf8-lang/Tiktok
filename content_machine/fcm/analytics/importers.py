"""Import echter Kennzahlen.

1. CSV (TikTok Studio / YouTube Studio Export oder eigene Tabelle) – Spaltennamen werden über
   Synonyme erkannt (deutsch/englisch). Vorlage: data/metrics_import/TEMPLATE.csv
2. YouTube Analytics API (optional): braucht ein OAuth-Access-Token in YT_ANALYTICS_TOKEN
   (z. B. über den OAuth Playground mit Scope yt-analytics.readonly). Kostenlos.

TikTok bietet Kennzahlen nur über den Export in TikTok Studio bzw. die Business-/Display-API an –
der CSV-Weg funktioniert ohne zusätzliche Freigaben.
"""
from __future__ import annotations

import csv
import datetime as dt
import re
from pathlib import Path
from typing import Dict, List, Optional

import requests

from ..config import secret
from ..util import log
from .store import Store

SYNONYMS: Dict[str, List[str]] = {
    "video": ["fcm_id", "video_id", "video", "video title", "videotitel", "titel", "title", "content", "inhalt"],
    "platform": ["platform", "plattform"],
    "posted_at": ["posted_at", "post time", "veröffentlicht", "date", "datum", "video publish time", "publish time"],
    "views": ["views", "video views", "aufrufe", "videoaufrufe", "wiedergaben"],
    "likes": ["likes", "mag ich", "gefällt mir"],
    "comments": ["comments", "kommentare"],
    "shares": ["shares", "geteilt", "teilen", "mal geteilt"],
    "saves": ["saves", "favorites", "gespeichert", "favoriten"],
    "follows": ["follows", "new followers", "neue follower", "subscribers gained", "abonnenten", "abonnenten gewonnen",
                "subscribers"],
    "avg_watch_seconds": ["avg_watch_seconds", "average watch time", "durchschnittliche wiedergabezeit",
                          "average view duration", "durchschnittliche wiedergabedauer"],
    "avg_watch_pct": ["avg_watch_pct", "average percentage viewed", "durchschnittlich angesehen (%)",
                      "durchschnittlicher angesehener anteil", "retention"],
    "completion_rate": ["completion_rate", "watched full video", "vollständig angesehen", "full video watched (%)"],
}


def _num(v: str) -> Optional[float]:
    if v is None:
        return None
    s = str(v).strip().replace("%", "").replace(" ", "").replace(" ", "")
    if not s or s in ("-", "--"):
        return None
    m = re.match(r"^(\d+):(\d{2})(?::(\d{2}))?$", s)            # 0:23 oder 1:02:03
    if m:
        parts = [int(p) for p in m.groups() if p is not None]
        return float(sum(p * 60 ** (len(parts) - 1 - i) for i, p in enumerate(parts)))
    mult = 1
    if s[-1:].upper() == "K":
        mult, s = 1000, s[:-1]
    elif s[-1:].upper() == "M":
        mult, s = 1_000_000, s[:-1]
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".") if s.rfind(",") > s.rfind(".") else s.replace(",", "")
    elif "," in s:
        s = s.replace(",", ".") if len(s.split(",")[-1]) != 3 else s.replace(",", "")
    elif s.count(".") == 1 and len(s.split(".")[-1]) == 3 and mult == 1:
        s = s.replace(".", "")                                    # 12.345 (deutsch)
    try:
        return float(s) * mult
    except ValueError:
        return None


def _map_header(header: List[str]) -> Dict[str, str]:
    out = {}
    low = {h: h.strip().lower() for h in header}
    for field, syns in SYNONYMS.items():
        for h, l in low.items():
            if l in syns and field not in out:
                out[field] = h
    return out


def import_csv(store: Store, path: Path, platform: str = "tiktok") -> Dict[str, int]:
    text = Path(path).read_text(encoding="utf-8-sig")
    dialect = csv.Sniffer().sniff(text.splitlines()[0], delimiters=",;\t")
    rows = list(csv.DictReader(text.splitlines(), dialect=dialect))
    if not rows:
        return {"imported": 0, "unmatched": 0}
    cols = _map_header(list(rows[0].keys()))
    if "video" not in cols:
        raise ValueError(f"Keine Video-Spalte erkannt. Spalten: {list(rows[0].keys())}")
    now = dt.datetime.now().isoformat(timespec="seconds")
    ok, miss = 0, 0
    for r in rows:
        vid = store.find_video(r[cols["video"]])
        if not vid:
            miss += 1
            log.warning("Kein passendes Video für '%s'", r[cols["video"]][:60])
            continue
        m = {f: _num(r.get(cols[f])) for f in SYNONYMS if f in cols and f not in ("video", "platform", "posted_at")}
        for pct in ("avg_watch_pct", "completion_rate"):
            if m.get(pct) is not None and m[pct] <= 1.0:
                m[pct] *= 100                                    # 0.42 -> 42 %
        plat = (r.get(cols["platform"]) or platform).strip().lower() if "platform" in cols else platform
        store.add_metrics(vid, plat, now, source=f"csv:{Path(path).name}",
                          posted_at=(r.get(cols["posted_at"], "") if "posted_at" in cols else ""), **m)
        ok += 1
    return {"imported": ok, "unmatched": miss}


def import_youtube_analytics(store: Store, days: int = 28) -> Dict[str, int]:
    token = secret("YT_ANALYTICS_TOKEN")
    if not token:
        raise RuntimeError("YT_ANALYTICS_TOKEN fehlt (OAuth-Token mit Scope yt-analytics.readonly)")
    vids = {v["platform_ids"].get("youtube"): v["id"] for v in store.videos() if v["platform_ids"].get("youtube")}
    if not vids:
        return {"imported": 0, "unmatched": 0}
    end = dt.date.today()
    r = requests.get("https://youtubeanalytics.googleapis.com/v2/reports", timeout=30,
                     headers={"Authorization": f"Bearer {token}"},
                     params={"ids": "channel==MINE", "startDate": str(end - dt.timedelta(days=days)), "endDate": str(end),
                             "metrics": "views,likes,comments,shares,subscribersGained,averageViewDuration,averageViewPercentage",
                             "dimensions": "video", "filters": "video==" + ",".join(vids)})
    r.raise_for_status()
    now = dt.datetime.now().isoformat(timespec="seconds")
    n = 0
    for row in r.json().get("rows", []):
        yid, views, likes, comments, shares, subs, avd, avp = row
        store.add_metrics(vids[yid], "youtube", now, source="youtube_analytics", views=views, likes=likes,
                          comments=comments, shares=shares, follows=subs, avg_watch_seconds=avd, avg_watch_pct=avp)
        n += 1
    return {"imported": n, "unmatched": len(vids) - n}
