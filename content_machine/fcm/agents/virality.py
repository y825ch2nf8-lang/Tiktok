"""Viralitäts-Agent (Werkzeugseite): bewertet ein Skript VOR der Produktion.

Heuristik aus bekannten Short-Form-Prinzipien (Hook in 1-2 s, Tempo, Open Loops, Payoff,
Verständlichkeit, Loop/CTA, visuelle Abwechslung). 0-100 Punkte. Der Lernprozess kann die
Gewichte später mit echten Performance-Daten abgleichen (siehe learning/optimizer.py).
"""
from __future__ import annotations

import re
from typing import Dict, List

from ..config import Cfg
from ..models import Script, ViralityReport

POWER = ["niemand", "nie ", "geheim", "verboten", "krass", "eigentlich", "fehler", "lüge", "wirklich", "sofort",
         "warum", "trick", "falsch", "unmöglich", "gefährlich", "seltsam", "verrückt", "überraschend", "kein mensch",
         "fast alle", "jeden tag", "nur ", "plötzlich", "nicht", "stoppt", "aufhören", "nie wieder", "tödlich",
         "unglaublich", "stirbt", "explodiert"]
NUMBER_WORDS = ["zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "zwölf", "hundert",
                "tausend", "million", "millionen", "milliarde", "milliarden", "doppelt", "halb"]
LOOP_WORDS = ["aber", "doch", "der grund", "spoiler", "gleich", "am ende", "krasseste", "das beste", "warte",
              "jetzt kommt", "erst", "der haken"]
TWIST_WORDS = ["eigentlich", "in wahrheit", "tatsächlich", "stattdessen", "das heißt", "deshalb", "darum",
               "die lösung", "der grund"]
CTA_WORDS = ["folg", "follow", "abonnier", "teil", "schick", "kommentier", "speicher", "teil 2", "nochmal"]


def _sentences(text: str) -> List[str]:
    return [s for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s]


def analyze(script: Script, cfg: Cfg) -> ViralityReport:
    issues: List[str] = []
    tips: List[str] = []
    b: Dict[str, float] = {}
    hook = script.scenes[0].text if script.scenes else ""
    hook_l = f" {hook.lower()} "
    hook_words = len(hook.split())
    text = script.full_text
    low = f" {text.lower()} "

    # 1) Hook (25)
    h = 0.0
    h += 8 if hook_words <= 12 else (4 if hook_words <= 18 else 0)
    h += 5 if ("?" in hook or " du " in hook_l or " dein" in hook_l) else 0
    h += 4 if (re.search(r"\d", hook) or any(f" {w} " in hook_l for w in NUMBER_WORDS)) else 0
    h += min(8, 4 * sum(1 for w in POWER if w in hook_l))
    if hook_l.strip().startswith(("hallo", "hi ", "heute", "in diesem video", "willkommen")):
        h -= 10
        issues.append("Hook startet mit Begrüßung/Einleitung – Zuschauer wischen in den ersten 1,5 s weg")
    b["hook"] = max(0.0, min(25.0, h))
    if hook_words > 12:
        issues.append(f"Hook hat {hook_words} Wörter (Ziel: ≤ 12)")
        tips.append("Hook kürzen: eine Frage oder eine überraschende Behauptung, max. 12 Wörter")
    if b["hook"] < 15:
        tips.append("Hook stärker machen: 'du' direkt ansprechen, Zahl oder Widerspruch einbauen")

    # 2) Tempo / Länge (20)
    words = len(text.split())
    est = words / float(cfg.script.words_per_second)
    target = float(cfg.script.target_seconds)
    p = 12 - min(12, abs(est - target) / target * 24)
    per_scene = words / max(1, len(script.scenes))
    p += 8 if 6 <= per_scene <= 20 else (4 if per_scene <= 28 else 0)
    b["pacing"] = round(max(0.0, p), 1)
    if est > float(cfg.script.max_seconds):
        issues.append(f"Gesprochene Länge ~{est:.0f}s ist über dem Maximum ({cfg.script.max_seconds}s)")
    elif est < float(cfg.script.min_seconds):
        issues.append(f"Gesprochene Länge ~{est:.0f}s ist sehr kurz")
    if per_scene > 20:
        tips.append("Szenen aufteilen: alle 2-4 Sekunden ein neues Bild hält die Aufmerksamkeit")

    # 3) Open Loops (15)
    body = " ".join(s.text.lower() for s in script.scenes[1:-1])
    loops = sum(1 for w in LOOP_WORDS if w in body)
    b["open_loops"] = min(15.0, loops * 5.0)
    if loops == 0:
        tips.append("Einen Open Loop einbauen ('Aber das Krasseste kommt noch …') – erhöht die Zuschauerbindung")

    # 4) Verständlichkeit (15)
    sents = _sentences(text)
    avg = sum(len(s.split()) for s in sents) / max(1, len(sents))
    long_words = sum(1 for w in text.split() if len(w.strip(".,!?")) > 15) / max(1, words)
    c = 15 - max(0, avg - 12) * 1.2 - long_words * 60
    b["clarity"] = round(max(0.0, min(15.0, c)), 1)
    if avg > 14:
        issues.append(f"Sätze im Schnitt {avg:.0f} Wörter lang (Ziel ≤ 12)")

    # 5) Payoff / Twist (10)
    b["payoff"] = 10.0 if any(w in low for w in TWIST_WORDS) else 4.0
    if b["payoff"] < 10:
        tips.append("Klaren Payoff formulieren ('Der eigentliche Grund ist …')")

    # 6) CTA / Loop-Ende (10)
    last = script.scenes[-1].text.lower() if script.scenes else ""
    first_words = set(re.findall(r"\w{5,}", hook.lower()))
    loops_back = len(first_words & set(re.findall(r"\w{5,}", last))) >= 1
    b["ending"] = 10.0 if (any(w in last for w in CTA_WORDS) or loops_back) else 3.0
    if b["ending"] < 10:
        tips.append("Ende mit CTA ('Folg für Teil 2') oder Satz, der nahtlos in den Hook zurückführt (Loop)")

    # 7) Visuelle Abwechslung (5)
    layouts = {s.layout for s in script.scenes}
    b["visual_variety"] = min(5.0, len(layouts) * 1.25)
    if len(layouts) < 3:
        tips.append("Mehr Layout-Abwechslung (number, list, compare, chart) für visuelle Pattern-Interrupts")

    score = round(sum(b.values()), 1)
    return ViralityReport(score=score, breakdown=b, issues=issues, suggestions=tips)


def feedback_text(rep: ViralityReport) -> str:
    return "; ".join(rep.issues + rep.suggestions)


# ====================================================================== Ideen-Bewertung (vor dem Skript)
CURIOSITY = ["warum", "wieso", "wie ", "was passiert", "geheim", "niemand", "wirklich", "eigentlich", "trick",
             "effekt", "lüge", "falsch", "verrückt", "überleb", "nie ", "jeden tag", "du ", "dein"]
SHARE = ["du ", "dein", "jeder", "alle", "geld", "beziehung", "schlaf", "handy", "essen", "supermarkt", "arbeit"]


def score_idea(idea: Dict, playbook: Dict, produced_titles: List[str], cfg: Cfg) -> Dict:
    """1–100: Trendstärke, Neugier-Lücke, Teil-Potenzial (Alltagsbezug), Nischen-Passung,
    gelernte Kategorie-Stärke (nur aus echten Daten), Neuheit. Sensible Themen → 0."""
    title = idea.get("angle") or idea.get("title", "")
    t = f" {title.lower()} "
    reasons, p = [], {}
    p["trend"] = min(30.0, max(0.0, float(idea.get("score", 0))) * 0.3)
    cur = sum(1 for w in CURIOSITY if w in t)
    p["neugier"] = min(20.0, 7.0 * cur)
    if cur == 0:
        reasons.append("keine Neugier-Lücke (Warum/Wie/Geheimnis/du)")
    p["teilen"] = min(15.0, 5.0 * sum(1 for w in SHARE if w in t))
    p["nische"] = 15.0 if idea.get("category") in list(cfg.channel.categories) else 5.0
    cw = (playbook.get("category_weights") or {}).get(idea.get("category"), 0.5)
    p["gelernt"] = round(10.0 * cw, 1) if playbook.get("learning_active") else 5.0
    words = set(re.findall(r"\w{4,}", t))
    dup = max((len(words & set(re.findall(r"\w{4,}", x.lower()))) / max(1, len(words)) for x in produced_titles),
              default=0.0)
    p["neuheit"] = round(10.0 * (1 - dup), 1)
    if dup >= 0.6:
        reasons.append("Thema wurde schon produziert")
    n = len(title.split())
    if n > 14:
        p["neugier"] = max(0.0, p["neugier"] - 5)
        reasons.append("Winkel zu lang für einen Hook")
    score = round(min(100.0, sum(p.values())), 1)
    if idea.get("sensitive"):
        score, reasons = 0.0, reasons + ["sensibles Thema (Community-Richtlinien)"]
    return {"title": idea.get("title", ""), "angle": title, "category": idea.get("category"), "score": score,
            "points": p, "reasons": reasons}
