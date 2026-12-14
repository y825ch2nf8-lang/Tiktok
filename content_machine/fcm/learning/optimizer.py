"""Lernprozess: echte Performance-Daten -> Playbook für die nächsten Videos.

1. Performance-Score pro Video (0-100): Perzentil-Rang innerhalb des Kanals für Zuschauerbindung,
   Share-Rate, Follow-Rate und Views, gewichtet laut config.learning.weights.
2. Merkmals-Effekte: Durchschnittsscore je Merkmalswert (Hook-Stil, Kategorie, Länge, Tempo,
   Musik, Stimme, Theme) mit Bayes-Shrinkage zum Gesamtmittel -> robust bei wenigen Videos.
3. Empfehlungen: bestes Merkmal mit genug Daten und spürbarem Vorsprung.
4. Experimente: Thompson Sampling – mit Wahrscheinlichkeit `exploration` wird gezielt eine
   unsichere Variante getestet, statt immer das bisher Beste zu wiederholen.
5. Kalibrierung: Korrelation zwischen vorhergesagtem Viralitäts-Score und echtem Ergebnis.

Ergebnis: data/playbook.json – wird von Trend-Ranking, Skript-Agent, Schnitt und SEO gelesen.
"""
from __future__ import annotations

import datetime as dt
import math
import random
from collections import defaultdict
from typing import Any, Dict, List, Optional

from ..config import Cfg, resolve
from ..analytics.store import Store
from ..util import read_json, write_json

FEATURES = ["hook_style", "category", "duration_bucket", "pacing", "music_mood", "voice", "theme"]
ARMS = {  # Optionen, zwischen denen experimentiert wird
    "hook_style": ["question", "shock", "number", "myth", "you", "story"],
    "duration_bucket": ["<25s", "25-35s", "35-45s", "45s+"],
    "pacing": ["ruhig", "mittel", "schnell"],
    "music_mood": ["curious", "dark", "upbeat"],
    "theme": ["midnight", "sunset", "neon", "paper"],
}
BUCKET_SECONDS = {"<25s": 22, "25-35s": 30, "35-45s": 40, "45s+": 50}
LABELS = {"hook_style": "Hook-Stil", "category": "Kategorie", "duration_bucket": "Länge", "pacing": "Tempo",
          "music_mood": "Musik", "voice": "Stimme", "theme": "Farbwelt"}


def duration_bucket(sec: float) -> str:
    return "<25s" if sec < 25 else "25-35s" if sec < 35 else "35-45s" if sec < 45 else "45s+"


def pacing(scene_count: int, sec: float) -> str:
    per = sec / max(1, scene_count)
    return "schnell" if per < 3.0 else "mittel" if per < 4.5 else "ruhig"


def _pct_rank(values: List[Optional[float]]) -> List[Optional[float]]:
    known = sorted(v for v in values if v is not None)
    if not known:
        return [None] * len(values)
    out = []
    for v in values:
        if v is None:
            out.append(None)
            continue
        below = sum(1 for k in known if k < v)
        equal = sum(1 for k in known if k == v)
        out.append((below + 0.5 * equal) / len(known))
    return out


def playbook_path(account: Optional[str] = None):
    return resolve(f"data/accounts/{account}/playbook.json") if account else resolve("data/playbook.json")


def performance_table(store: Store, cfg: Cfg, account: Optional[str] = None) -> List[Dict[str, Any]]:
    """Fasst Plattform-Snapshots pro Video zusammen und berechnet den Score (nur echte, importierte Daten)."""
    vids = {v["id"]: v for v in store.videos(account)}
    agg: Dict[str, Dict[str, Any]] = {}
    for m in store.latest_metrics(account):
        if m["video_id"] not in vids:
            continue
        a = agg.setdefault(m["video_id"], defaultdict(float, posted_at=m.get("posted_at") or "", _ret=[]))
        for f in ("views", "likes", "comments", "shares", "saves", "follows"):
            a[f] += m.get(f) or 0
        ret = m.get("avg_watch_pct")
        if ret is None and m.get("avg_watch_seconds") and vids[m["video_id"]]["duration"]:
            ret = 100 * m["avg_watch_seconds"] / vids[m["video_id"]]["duration"]
        if ret is not None:
            a["_ret"].append((ret, m.get("views") or 0))
        a["posted_at"] = a["posted_at"] or (m.get("posted_at") or "")
    rows = []
    for vid, a in agg.items():
        w = sum(v for _, v in a["_ret"]) or 1
        ret = sum(r * v for r, v in a["_ret"]) / w if a["_ret"] else None
        views = a["views"]
        rows.append({"id": vid, "title": vids[vid]["title"], "category": vids[vid]["category"],
                     "views": int(views), "likes": int(a["likes"]), "comments": int(a["comments"]),
                     "shares": int(a["shares"]), "follows": int(a["follows"]), "retention": ret,
                     "share_rate": a["shares"] / views if views else None,
                     "follow_rate": a["follows"] / views if views else None,
                     "posted_at": a["posted_at"], "virality": vids[vid]["virality"],
                     "features": vids[vid]["features"], "demo": vids[vid].get("demo", 0),
                     "created": vids[vid]["created"], "duration": vids[vid]["duration"]})
    W = cfg.learning.weights
    ranks = {k: _pct_rank([r[k] if k != "views" else math.log10(r["views"] + 1) for r in rows])
             for k in ("retention", "share_rate", "follow_rate", "views")}
    for i, r in enumerate(rows):
        num = den = 0.0
        for k in ranks:
            if ranks[k][i] is not None:
                num += float(W[k]) * ranks[k][i]
                den += float(W[k])
        r["score"] = round(100 * num / den, 1) if den else None
    return rows


def _beta_sample(rnd: random.Random, scores: List[float]) -> float:
    s = sum(x / 100 for x in scores)
    return rnd.betavariate(1 + s, 1 + len(scores) - s)


def learn(store: Store, cfg: Cfg, seed: Optional[int] = None, account: Optional[str] = None) -> Dict[str, Any]:
    rows = [r for r in performance_table(store, cfg, account) if r["score"] is not None]
    n = len(rows)
    mu = sum(r["score"] for r in rows) / n if n else 50.0
    K = 3.0                                                     # Shrinkage-Stärke
    effects: Dict[str, Dict[str, Dict[str, float]]] = {}
    by_val: Dict[str, Dict[str, List[float]]] = {f: defaultdict(list) for f in FEATURES}
    for r in rows:
        for f in FEATURES:
            v = r["features"].get(f)
            if v not in (None, ""):
                by_val[f][str(v)].append(r["score"])
    for f, vals in by_val.items():
        effects[f] = {v: {"n": len(s), "mean": round(sum(s) / len(s), 1),
                          "shrunk": round((sum(s) + K * mu) / (len(s) + K), 1),
                          "lift": round((sum(s) + K * mu) / (len(s) + K) - mu, 1)} for v, s in vals.items()}

    enough = n >= int(cfg.learning.min_videos_for_learning)
    recs: Dict[str, Any] = {}
    insights: List[str] = []
    if enough:
        for f, vals in effects.items():
            cand = [(v, e) for v, e in vals.items() if e["n"] >= 2]
            if not cand:
                continue
            best_v, best = max(cand, key=lambda x: x[1]["shrunk"])
            if best["lift"] >= 2.0:
                recs[f] = best_v
                insights.append(f"{LABELS[f]} '{best_v}' liegt {best['lift']:+.1f} Punkte über dem Schnitt "
                                f"({best['n']} Videos).")
            worst_v, worst = min(cand, key=lambda x: x[1]["shrunk"])
            if worst["lift"] <= -4.0 and worst_v != best_v:
                insights.append(f"{LABELS[f]} '{worst_v}' schneidet schwach ab ({worst['lift']:+.1f}).")
    else:
        insights.append(f"Erst {n} Videos mit Daten – ab {cfg.learning.min_videos_for_learning} beginnt das Lernen. "
                        "Bis dahin wird breit getestet.")

    # Kategorie-Gewichte für das Trend-Ranking (0..1, 0.5 = neutral)
    cat_w = {c: round(min(1.0, max(0.0, 0.5 + e["lift"] / 40)), 3) for c, e in effects.get("category", {}).items()}

    # beste Posting-Stunden
    hours: Dict[int, List[float]] = defaultdict(list)
    for r in rows:
        try:
            hours[dt.datetime.fromisoformat(r["posted_at"]).hour].append(r["score"])
        except (ValueError, TypeError):
            pass
    best_hours = [h for h, _ in sorted(hours.items(), key=lambda x: -(sum(x[1]) + K * mu) / (len(x[1]) + K))[:3]]

    # Kalibrierung Viralitäts-Score <-> echter Score (Pearson r)
    pairs = [(r["virality"], r["score"]) for r in rows if r.get("virality") is not None]
    corr = None
    if len(pairs) >= 4:
        xs, ys = zip(*pairs)
        mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
        sx = math.sqrt(sum((x - mx) ** 2 for x in xs))
        sy = math.sqrt(sum((y - my) ** 2 for y in ys))
        corr = round(sum((x - mx) * (y - my) for x, y in pairs) / (sx * sy), 2) if sx and sy else None
        if corr is not None:
            insights.append(f"Viralitäts-Vorhersage korreliert mit echtem Erfolg: r = {corr} "
                            + ("(brauchbar)" if corr > 0.3 else "(schwach – Heuristik anpassen)"))

    playbook = {
        "updated": dt.datetime.now().isoformat(timespec="seconds"),
        "videos_with_data": n, "mean_score": round(mu, 1), "learning_active": enough,
        "recommendations": recs, "effects": effects, "insights": insights,
        "category_weights": cat_w, "best_post_hours": best_hours, "virality_correlation": corr,
        "account": account or "", "demo_rows": sum(1 for r in rows if r.get("demo")),
        "leaderboard": sorted(({"title": r["title"], "score": r["score"], "views": r["views"]} for r in rows),
                              key=lambda x: -x["score"])[:10],
    }
    playbook["next_experiment"] = next_variant(playbook, cfg, seed)
    write_json(playbook_path(account), playbook)
    return playbook


def load_playbook(account: Optional[str] = None) -> Dict[str, Any]:
    p = playbook_path(account)
    return read_json(p) if p.exists() else {}


def next_variant(playbook: Dict[str, Any], cfg: Cfg, seed: Optional[int] = None) -> Dict[str, Any]:
    """Wählt die Varianten für das nächste Video: Ausnutzen (bestes Merkmal) oder gezielt Testen."""
    rnd = random.Random(seed)
    effects = playbook.get("effects", {})
    explore = rnd.random() < float(cfg.learning.exploration) or not playbook.get("learning_active")
    choice: Dict[str, Any] = {"mode": "explore" if explore else "exploit"}
    for f, options in ARMS.items():
        stats = effects.get(f, {})
        if explore:
            # Thompson Sampling: unbekannte Varianten bekommen einen breiten Prior -> werden getestet
            draws = {o: _beta_sample(rnd, [stats[o]["mean"]] * stats[o]["n"] if o in stats else []) for o in options}
        else:
            draws = {o: stats[o]["shrunk"] if o in stats else -1 for o in options}
        choice[f] = max(draws, key=draws.get)
    choice["target_seconds"] = BUCKET_SECONDS[choice["duration_bucket"]]
    return choice


def apply_variant(cfg: Cfg, variant: Dict[str, Any]) -> None:
    """Überträgt eine Variante auf die Laufzeit-Konfiguration."""
    if not variant:
        return
    if variant.get("theme"):
        cfg["visuals"]["theme"] = variant["theme"]
    if variant.get("music_mood") and cfg["audio"]["music_mood"] == "auto":
        cfg["audio"]["music_mood"] = variant["music_mood"]
    if variant.get("target_seconds"):
        cfg["script"]["target_seconds"] = variant["target_seconds"]
    if variant.get("pacing"):
        cfg["render"]["transition"] = {"ruhig": 0.4, "mittel": 0.3, "schnell": 0.22}[variant["pacing"]]
