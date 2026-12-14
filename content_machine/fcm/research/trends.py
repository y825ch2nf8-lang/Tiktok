"""Trend-Research-Agent (Werkzeugseite).

Sammelt aktuelle Themen aus mehreren freien Quellen, normalisiert sie und bewertet sie für
kurze Erklärvideos. Jede Quelle ist unabhängig: fällt eine aus (Netz, Quota, Key fehlt), laufen
die anderen weiter.

Quellen
  google_trends          Google Trends "Trending now" RSS (kein Key)
  youtube_trending       YouTube Data API v3 mostPopular (kostenloser API-Key: YOUTUBE_API_KEY)
  youtube_shorts_search  YouTube-Suche nach Shorts der letzten 7 Tage, sortiert nach Views (Key)
  wikipedia_top          Meistgelesene Wikipedia-Artikel von gestern (kein Key)
  reddit                 Top-Posts des Tages aus Subreddits (kein Key)
  hackernews             Hacker-News-Frontpage über Algolia (kein Key)
  tiktok_manual          data/trends/tiktok_manual.txt – Hashtags/Themen aus dem TikTok Creative Center
                         (TikTok hat keine freie offizielle Trend-API, Scraping ist instabil und gegen die AGB)
  seeds                  Evergreen-Ideen aus config/seeds.yaml (immer verfügbar)
"""
from __future__ import annotations

import datetime as dt
import math
import re
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Optional

import requests
import yaml

from ..config import Cfg, resolve, secret
from ..models import TrendItem
from ..util import log, read_json, write_json

UA = {"User-Agent": "faceless-content-machine/1.0 (trend research)"}

# Schlüsselwörter für die Kategorie-Erkennung (deutsch + englisch)
CATEGORY_WORDS: Dict[str, List[str]] = {
    "Psychologie": ["psych", "gehirn", "brain", "angst", "verhalten", "behavior", "emotion", "dopamin", "schlaf",
                    "sleep", "gewohnheit", "habit", "manipulation", "bias", "trauma", "motivation"],
    "Wissenschaft": ["wissenschaft", "science", "physik", "physics", "chemie", "forscher", "studie", "study",
                     "nasa", "weltall", "space", "planet", "atom", "quanten", "quantum", "evolution", "dna"],
    "Geld": ["geld", "money", "euro", "dollar", "aktie", "stock", "inflation", "zins", "bitcoin", "crypto",
             "steuer", "gehalt", "reich", "rich", "invest", "börse", "preis", "price", "bank"],
    "Technik": ["tech", "apple", "iphone", "google", "software", "chip", "akku", "battery", "auto", "tesla",
                "internet", "app", "gadget", "computer", "robot"],
    "KI": ["ki ", "künstliche intelligenz", " ai ", "ai-", "chatgpt", "openai", "claude", "llm", "gemini",
           "neural", "deepfake", "machine learning"],
    "Geschichte": ["geschichte", "history", "krieg", "war", "römer", "roman", "mittelalter", "medieval",
                   "pharao", "egypt", "jahrhundert", "century", "kaiser", "könig", "king", "ancient"],
    "Natur": ["tier", "tiere", "animal", "flamingo", "algen", "krake", "kraken", "qualle", "wal ", "affe", "ozean", "ocean", "hai", "shark", "krake", "octopus", "vulkan", "volcano",
              "wetter", "weather", "klima", "climate", "pflanze", "plant", "insekt", "insect", "vogel", "bird"],
    "Körper": ["körper", "body", "herz", "heart", "blut", "blood", "gesund", "health", "muskel", "haut",
               "krebs", "cancer", "ernährung", "diet", "zucker", "sugar", "kaffee", "coffee", "vitamin"],
}

# Themen, die sich für unterhaltsame Erklärvideos nicht eignen (Tragödien, Tod, Politik-Streit)
SENSITIVE = ["tot ", "tote", "getötet", "gestorben", "stirbt", "dies", "killed", "death", "mord", "murder",
             "anschlag", "attack", "shooting", "unfall", "crash", "missbrauch", "abuse", "suicide", "suizid",
             "nachruf", "obituary", "krieg", "war "]


# ======================================================================= Parser (testbar ohne Netz)
def parse_google_trends_rss(xml_text: str) -> List[TrendItem]:
    root = ET.fromstring(xml_text)
    ns = {"ht": "https://trends.google.com/trending/rss"}
    items = []
    for i, it in enumerate(root.iter("item")):
        title = (it.findtext("title") or "").strip()
        traffic = it.findtext("ht:approx_traffic", default="", namespaces=ns) or ""
        news = [n.findtext("ht:news_item_title", default="", namespaces=ns) for n in it.findall("ht:news_item", ns)]
        num = int(re.sub(r"[^0-9]", "", traffic) or 0)
        items.append(TrendItem(title=title, source="google_trends", score=min(1.0, math.log10(num + 10) / 6),
                               url=it.findtext("link") or "", meta={"traffic": traffic, "news": news[:3]}))
    return items


def parse_youtube_videos(data: dict, source: str) -> List[TrendItem]:
    items = []
    now = dt.datetime.now(dt.timezone.utc)
    for v in data.get("items", []):
        sn, st = v.get("snippet", {}), v.get("statistics", {})
        views = int(st.get("viewCount", 0) or 0)
        published = sn.get("publishedAt")
        hours = 24.0
        if published:
            try:
                pub = dt.datetime.fromisoformat(published.replace("Z", "+00:00"))
                hours = max(1.0, (now - pub).total_seconds() / 3600)
            except ValueError:
                pass
        velocity = views / hours                       # Views pro Stunde = Trend-Geschwindigkeit
        vid = v["id"] if isinstance(v.get("id"), str) else v.get("id", {}).get("videoId", "")
        items.append(TrendItem(
            title=sn.get("title", ""), source=source, score=min(1.0, math.log10(velocity + 1) / 6),
            url=f"https://www.youtube.com/watch?v={vid}" if vid else "",
            meta={"views": views, "views_per_hour": round(velocity, 1), "channel": sn.get("channelTitle", ""),
                  "tags": sn.get("tags", [])[:8], "likes": int(st.get("likeCount", 0) or 0),
                  "comments": int(st.get("commentCount", 0) or 0)}))
    return items


def parse_wikipedia_top(data: dict, limit: int) -> List[TrendItem]:
    skip = ("Hauptseite", "Main_Page", "Spezial:", "Special:", "Wikipedia:", "Datei:", "Portal:")
    arts = [a for a in data["items"][0]["articles"] if not a["article"].startswith(skip)][:limit]
    top = max((a["views"] for a in arts), default=1)
    return [TrendItem(title=a["article"].replace("_", " "), source="wikipedia_top",
                      score=a["views"] / top, url=f"https://de.wikipedia.org/wiki/{a['article']}",
                      meta={"views": a["views"]}) for a in arts]


def parse_reddit(data: dict, sub: str) -> List[TrendItem]:
    posts = [c["data"] for c in data.get("data", {}).get("children", []) if not c["data"].get("stickied")]
    top = max((p.get("score", 0) for p in posts), default=1) or 1
    out = []
    for p in posts:
        title = re.sub(r"^(TIL|ELI5)[:\s-]*(that\s)?", "", p.get("title", ""), flags=re.I).strip()
        out.append(TrendItem(title=title, source=f"reddit/{sub}", score=p.get("score", 0) / top,
                             url="https://www.reddit.com" + p.get("permalink", ""),
                             meta={"upvotes": p.get("score", 0), "comments": p.get("num_comments", 0)}))
    return out


def parse_hackernews(data: dict) -> List[TrendItem]:
    hits = data.get("hits", [])
    top = max((h.get("points", 0) or 0 for h in hits), default=1) or 1
    return [TrendItem(title=h.get("title", ""), source="hackernews", score=(h.get("points") or 0) / top,
                      url=h.get("url") or "", meta={"points": h.get("points"), "comments": h.get("num_comments")})
            for h in hits if h.get("title")]


def parse_lines(text: str, source: str) -> List[TrendItem]:
    lines = [l.strip(" -#\t") for l in text.splitlines() if l.strip() and not l.strip().startswith("//")]
    n = len(lines) or 1
    return [TrendItem(title=l, source=source, score=1 - i / (n + 1)) for i, l in enumerate(lines)]


# ======================================================================= Collector
class TrendResearcher:
    def __init__(self, cfg: Cfg, session: Optional[requests.Session] = None) -> None:
        self.cfg = cfg
        self.rc = cfg.research
        self.http = session or requests.Session()
        self.http.headers.update(UA)
        self.errors: Dict[str, str] = {}

    def _get(self, url: str, **params) -> requests.Response:
        r = self.http.get(url, params=params or None, timeout=float(self.rc.timeout))
        r.raise_for_status()
        return r

    # ---- einzelne Quellen
    def google_trends(self) -> List[TrendItem]:
        r = self._get("https://trends.google.com/trending/rss", geo=self.rc.geo)
        return parse_google_trends_rss(r.text)

    def youtube_trending(self) -> List[TrendItem]:
        key = secret("YOUTUBE_API_KEY")
        if not key:
            raise RuntimeError("YOUTUBE_API_KEY fehlt (kostenlos in der Google Cloud Console)")
        r = self._get("https://www.googleapis.com/youtube/v3/videos", part="snippet,statistics",
                      chart="mostPopular", regionCode=self.rc.geo, maxResults=self.rc.max_items_per_source, key=key)
        return parse_youtube_videos(r.json(), "youtube_trending")

    def youtube_shorts_search(self) -> List[TrendItem]:
        key = secret("YOUTUBE_API_KEY")
        if not key:
            raise RuntimeError("YOUTUBE_API_KEY fehlt")
        since = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%SZ")
        ids: List[str] = []
        for term in self.rc.youtube_search_terms:
            r = self._get("https://www.googleapis.com/youtube/v3/search", part="id", q=term, type="video",
                          videoDuration="short", order="viewCount", publishedAfter=since,
                          regionCode=self.rc.geo, relevanceLanguage=self.cfg.channel.language, maxResults=10, key=key)
            ids += [i["id"]["videoId"] for i in r.json().get("items", [])]
        if not ids:
            return []
        r = self._get("https://www.googleapis.com/youtube/v3/videos", part="snippet,statistics",
                      id=",".join(dict.fromkeys(ids))[:2000], key=key)
        return parse_youtube_videos(r.json(), "youtube_shorts")

    def wikipedia_top(self) -> List[TrendItem]:
        day = dt.date.today() - dt.timedelta(days=1)
        lang = self.cfg.channel.language
        url = (f"https://wikimedia.org/api/rest_v1/metrics/pageviews/top/{lang}.wikipedia/all-access/"
               f"{day:%Y/%m/%d}")
        return parse_wikipedia_top(self._get(url).json(), self.rc.max_items_per_source)

    def reddit(self) -> List[TrendItem]:
        out: List[TrendItem] = []
        for sub in self.rc.reddit_subs:
            try:
                r = self._get(f"https://www.reddit.com/r/{sub}/top.json", t="day", limit=15)
                out += parse_reddit(r.json(), sub)
            except Exception as exc:  # einzelnes Subreddit darf scheitern
                log.debug("reddit/%s: %s", sub, exc)
        if not out:
            raise RuntimeError("keine Reddit-Daten")
        return out

    def hackernews(self) -> List[TrendItem]:
        return parse_hackernews(self._get("https://hn.algolia.com/api/v1/search", tags="front_page").json())

    def tiktok_manual(self) -> List[TrendItem]:
        path = resolve("data/trends/tiktok_manual.txt")
        if not path.exists():
            raise RuntimeError(f"{path.name} fehlt – Trends aus dem TikTok Creative Center dort eintragen")
        return parse_lines(path.read_text(encoding="utf-8"), "tiktok_manual")

    def tiktok_research(self) -> List[TrendItem]:
        """Echte TikTok-Videos der Region über die Research API (nur mit genehmigtem Zugang)."""
        from .tiktok import analyze_trends, research_videos, trend_items
        tok = secret("TIKTOK_RESEARCH_TOKEN")
        if not tok:
            raise RuntimeError("TIKTOK_RESEARCH_TOKEN fehlt (TikTok Research API) – alternativ tiktok_manual nutzen")
        vids = research_videos(tok, region=self.rc.geo, days=7, keywords=list(self.rc.get("tiktok_keywords", [])) or None,
                               max_count=200, session=self.http)
        self.tiktok_analysis = analyze_trends(vids)
        return trend_items(self.tiktok_analysis)

    def seeds(self) -> List[TrendItem]:
        data = yaml.safe_load(resolve(self.rc.get("seeds", "config/seeds.yaml")).read_text(encoding="utf-8"))
        out = []
        for cat, ideas in data.items():
            for i, idea in enumerate(ideas):
                out.append(TrendItem(title=idea, source="seeds", score=0.35 - i * 0.005, category=cat))
        return out

    # ---- Gesamtlauf
    def collect(self, sources: Optional[Iterable[str]] = None) -> List[TrendItem]:
        items: List[TrendItem] = []
        for name in sources or self.rc.sources:
            fn: Optional[Callable[[], List[TrendItem]]] = getattr(self, name, None)
            if fn is None:
                log.warning("Unbekannte Quelle: %s", name)
                continue
            try:
                got = fn()[: int(self.rc.max_items_per_source) * 3]
                log.info("Trends: %-22s %3d Einträge", name, len(got))
                items += got
            except Exception as exc:
                self.errors[name] = str(exc)[:200]
                log.warning("Trends: %-22s übersprungen (%s)", name, str(exc)[:120])
        return items


# ======================================================================= Bewertung
def _tokens(text: str) -> set:
    return {w for w in re.findall(r"[a-zäöüß0-9]{4,}", text.lower())}


def _hit(word: str, text: str) -> bool:
    """Kurze Wörter nur als ganzes Wort, lange auch als Wortanfang ("gehirn" -> "gehirnzellen")."""
    w = re.escape(word.strip())
    return bool(re.search(rf"\b{w}\b" if len(word.strip()) <= 5 else rf"\b{w}", text))


def categorize(text: str) -> str:
    t = f" {text.lower()} "
    best, hits = "", 0
    for cat, words in CATEGORY_WORDS.items():
        h = sum(1 for w in words if _hit(w, t))
        if h > hits:
            best, hits = cat, h
    return best


def is_sensitive(text: str) -> bool:
    t = f" {text.lower()} "
    return any(w in t for w in SENSITIVE)


def rank(items: List[TrendItem], cfg: Cfg, playbook: Optional[dict] = None) -> List[dict]:
    """Bewertet Themen: Quellen-Score + Mehrfachnennung + Nischen-Passung + gelernte Kategorie-Stärke."""
    playbook = playbook or {}
    cat_weights: Dict[str, float] = playbook.get("category_weights", {})
    niche = set(cfg.channel.categories)

    groups: Dict[str, List[TrendItem]] = defaultdict(list)
    keys: List[tuple] = []
    for it in items:
        if not it.title or len(it.title) < 4:
            continue
        tok = _tokens(it.title)
        # gleiche Themen über Quellen hinweg zusammenführen (Jaccard-Ähnlichkeit)
        for key, ktok in keys:
            if tok and ktok and len(tok & ktok) / len(tok | ktok) >= 0.5:
                groups[key].append(it)
                break
        else:
            key = it.title.lower()
            keys.append((key, tok))
            groups[key].append(it)

    ranked = []
    for key, grp in groups.items():
        lead = max(grp, key=lambda x: x.score)
        text = " ".join([lead.title] + [str(n) for n in lead.meta.get("news", [])])
        cat = lead.category or categorize(text)
        sources = sorted({g.source.split("/")[0] for g in grp})
        base = max(g.score for g in grp)
        cross = min(0.3, 0.15 * (len(sources) - 1))                 # in mehreren Quellen = echter Trend
        fit = 0.25 if cat in niche else 0.0
        learned = 0.2 * (cat_weights.get(cat, 0.5) - 0.5) * 2         # -0.2 .. +0.2 aus echten Daten
        fresh = 0.1 if any(g.source != "seeds" for g in grp) else 0.0
        sensitive = is_sensitive(text)
        total = base * 0.45 + cross + fit + learned + fresh - (0.6 if sensitive else 0)
        ranked.append({
            "title": lead.title, "category": cat or "Sonstiges", "score": round(total * 100, 1),
            "sources": sources, "url": lead.url, "sensitive": sensitive,
            "angle": suggest_angle(lead.title, cat), "meta": lead.meta,
        })
    ranked.sort(key=lambda r: r["score"], reverse=True)
    return ranked


def suggest_angle(title: str, category: str) -> str:
    t = title.rstrip("?.! ")
    if t.lower().startswith(("warum", "wie ", "was ", "wieso", "weshalb", "der ", "die ", "das ", "wer ")) or len(t.split()) > 6:
        return t if t.lower().startswith(("warum", "wie ", "was ", "wieso", "weshalb", "wer ")) else f"{t} – erklärt"
    templates = {
        "Psychologie": f"Warum '{t}' dein Gehirn austrickst",
        "Geld": f"Was '{t}' wirklich für dein Geld bedeutet",
        "Wissenschaft": f"Die verrückte Wissenschaft hinter '{t}'",
        "Geschichte": f"Die Geschichte hinter '{t}', die fast niemand kennt",
        "KI": f"'{t}' – was die KI dahinter wirklich kann",
        "Natur": f"Das ist das Seltsamste an '{t}'",
        "Körper": f"Was '{t}' mit deinem Körper macht",
        "Technik": f"So funktioniert '{t}' wirklich",
    }
    return templates.get(category, f"'{t}' in 40 Sekunden erklärt")


def run_research(cfg: Cfg, sources: Optional[List[str]] = None, playbook: Optional[dict] = None,
                 out_dir: Optional[Path] = None) -> Path:
    researcher = TrendResearcher(cfg)
    items = researcher.collect(sources)
    ranked = rank(items, cfg, playbook)
    out_dir = out_dir or resolve("data/trends")
    out = out_dir / f"{dt.date.today():%Y-%m-%d}.json"
    data = {"generated": dt.datetime.now().isoformat(timespec="seconds"), "errors": researcher.errors,
            "count_raw": len(items), "sources_ok": sorted({i.source.split("/")[0] for i in items}),
            "ideas": ranked[: max(50, int(cfg.research.top_n))]}
    if getattr(researcher, "tiktok_analysis", None):
        data["tiktok"] = researcher.tiktok_analysis
    write_json(out, data)
    write_json(out_dir / "latest.json", data)
    return out
