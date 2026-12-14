"""TikTok-Daten über offizielle Schnittstellen – nichts wird geschätzt oder erfunden.

1. Trends: TikTok Research API (`/v2/research/video/query/`, braucht genehmigten Research-Zugang,
   Token in TIKTOK_RESEARCH_TOKEN). Liefert echte Videos einer Region/Zeitspanne mit Views, Likes,
   Shares, Kommentaren, Hashtags und Sound-ID → analyze_trends() erkennt Hashtags, Sounds, Formate
   und warum Videos überdurchschnittlich laufen (Engagement-Raten, Ausreißer).
   Ohne Zugang: TikTok Creative Center im Browser ansehen und Trends in
   data/trends/tiktok_manual.txt eintragen (Quelle tiktok_manual).
2. Kennzahlen eigener Videos: Display API (`/v2/video/query/`, Scope video.list, Token des Kontos).
   Liefert Views/Likes/Kommentare/Shares – Watchtime gibt die API NICHT her (dafür den
   TikTok-Studio-Export als CSV importieren).
"""
from __future__ import annotations

import datetime as dt
import re
import statistics
from collections import Counter, defaultdict
from typing import Dict, List, Optional

import requests

from ..models import TrendItem
from ..util import FcmError

API = "https://open.tiktokapis.com/v2"
RESEARCH_FIELDS = "id,video_description,create_time,region_code,share_count,view_count,like_count,comment_count,music_id,hashtag_names,voice_to_text"
FORMATS = {
    "pov": r"\bpov\b", "storytime": r"story ?time|geschichte", "fakten": r"fakt|wusstest du|wissen",
    "tutorial": r"tutorial|anleitung|so geht|how to", "quiz": r"quiz|rätsel|errätst", "life hack": r"hack|trick",
    "reaktion": r"reaction|reaktion", "vorher/nachher": r"vorher|nachher|before|after", "ranking": r"top ?\d|ranking",
}


def _post(session: requests.Session, token: str, path: str, params: Dict, body: Dict) -> Dict:
    r = session.post(f"{API}{path}", params=params, json=body, timeout=30,
                     headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    data = r.json() if r.content else {}
    err = data.get("error", {})
    if r.status_code >= 400 or err.get("code") not in (None, "ok"):
        raise FcmError(f"TikTok API {path}: {r.status_code} {err.get('code')} {err.get('message', '')}")
    return data.get("data", {})


def research_videos(token: str, region: str = "DE", days: int = 7, hashtags: Optional[List[str]] = None,
                    keywords: Optional[List[str]] = None, max_count: int = 100,
                    session: Optional[requests.Session] = None) -> List[Dict]:
    """Echte Videos der letzten `days` Tage (max. 30 Tage pro Abfrage laut API)."""
    s = session or requests.Session()
    end = dt.date.today()
    start = end - dt.timedelta(days=min(days, 30))
    cond = [{"operation": "IN", "field_name": "region_code", "field_values": [region]}]
    if hashtags:
        cond.append({"operation": "IN", "field_name": "hashtag_name", "field_values": hashtags})
    if keywords:
        cond.append({"operation": "IN", "field_name": "keyword", "field_values": keywords})
    body = {"query": {"and": cond}, "start_date": f"{start:%Y%m%d}", "end_date": f"{end:%Y%m%d}",
            "max_count": min(100, max_count), "is_random": False}
    out: List[Dict] = []
    while len(out) < max_count:
        data = _post(s, token, "/research/video/query/", {"fields": RESEARCH_FIELDS}, body)
        out += data.get("videos", [])
        if not data.get("has_more"):
            break
        body.update(cursor=data.get("cursor"), search_id=data.get("search_id"))
    return out[:max_count]


def analyze_trends(videos: List[Dict], top: int = 15) -> Dict:
    """Was läuft gerade und warum – nur aus den übergebenen echten Videos berechnet."""
    if not videos:
        return {"videos": 0, "hashtags": [], "sounds": [], "formats": [], "viral": [], "notes": ["keine Daten"]}
    views = [max(1, int(v.get("view_count") or 0)) for v in videos]
    med = statistics.median(views)
    tag_views: Dict[str, List[int]] = defaultdict(list)
    music: Counter = Counter()
    fmt: Dict[str, List[int]] = defaultdict(list)
    viral = []
    for v, vw in zip(videos, views):
        for t in v.get("hashtag_names") or []:
            tag_views[t.lower()].append(vw)
        if v.get("music_id"):
            music[str(v["music_id"])] += 1
        text = f"{v.get('video_description', '')} {v.get('voice_to_text', '')}".lower()
        for name, rx in FORMATS.items():
            if re.search(rx, text):
                fmt[name].append(vw)
        share = (v.get("share_count") or 0) / vw
        comment = (v.get("comment_count") or 0) / vw
        like = (v.get("like_count") or 0) / vw
        if vw >= 3 * med:
            why = []
            if share > 0.01:
                why.append(f"hohe Share-Rate {share:.1%}")
            if comment > 0.005:
                why.append(f"viele Kommentare {comment:.1%}")
            if like > 0.08:
                why.append(f"Like-Rate {like:.1%}")
            first = (v.get("video_description") or "")[:80]
            if re.search(r"\?|!|pov|du ", first.lower()):
                why.append("direkter Hook im Text")
            viral.append({"id": v.get("id"), "views": vw, "x_median": round(vw / med, 1), "description": first,
                          "why": why or ["Reichweite über Median (Gründe nicht aus Daten ablesbar)"]})
    tags = sorted(({"tag": t, "videos": len(vs), "median_views": int(statistics.median(vs))}
                   for t, vs in tag_views.items() if len(vs) >= 2), key=lambda x: (-x["videos"], -x["median_views"]))
    formats = sorted(({"format": f, "videos": len(vs), "median_views": int(statistics.median(vs)),
                       "lift_vs_all": round(statistics.median(vs) / med, 2)} for f, vs in fmt.items()),
                     key=lambda x: -x["lift_vs_all"])
    return {"videos": len(videos), "median_views": int(med), "hashtags": tags[:top],
            "sounds": [{"music_id": m, "videos": n} for m, n in music.most_common(top)],
            "formats": formats, "viral": sorted(viral, key=lambda x: -x["views"])[:top],
            "notes": ["Watchtime ist über die Research API nicht verfügbar – Retention-Aussagen nur aus eigenen Exporten."]}


def trend_items(analysis: Dict) -> List[TrendItem]:
    """Hashtags/Formate als Ideen-Futter für das Trend-Ranking."""
    out = []
    top = max([h["median_views"] for h in analysis.get("hashtags", [])] or [1])
    for h in analysis.get("hashtags", []):
        out.append(TrendItem(title=h["tag"], source="tiktok_research", score=min(1.0, 0.4 + 0.6 * h["median_views"] / top),
                             meta={"videos": h["videos"], "median_views": h["median_views"]}))
    for v in analysis.get("viral", [])[:10]:
        if v["description"]:
            out.append(TrendItem(title=re.sub(r"#\w+", "", v["description"]).strip()[:90] or v["id"],
                                 source="tiktok_research", score=min(1.0, 0.3 + v["x_median"] / 20), meta=v))
    return [t for t in out if len(t.title) >= 4]


def own_video_metrics(token: str, video_ids: List[str], session: Optional[requests.Session] = None) -> List[Dict]:
    """Echte Kennzahlen eigener Videos (Display API). Max. 20 IDs pro Abfrage."""
    s = session or requests.Session()
    out = []
    for i in range(0, len(video_ids), 20):
        data = _post(s, token, "/video/query/",
                     {"fields": "id,title,create_time,view_count,like_count,comment_count,share_count"},
                     {"filters": {"video_ids": video_ids[i:i + 20]}})
        out += data.get("videos", [])
    return out
