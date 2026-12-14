"""Skript-Agent (Werkzeugseite).

Drei Wege zu einem Skript – in dieser Priorität:
  1. script.json, geschrieben vom Claude-Code-Subagenten `script-writer` (kostenlos im Abo, beste Qualität)
  2. Anthropic-API – NUR wenn safety.allow_paid_services: true und ANTHROPIC_API_KEY gesetzt ist
  3. Offline-Vorlage aus einer Faktenliste (--facts) – solide Struktur, weniger Wortwitz

Das JSON-Format ist in docs/SCRIPT_FORMAT.md beschrieben.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import List, Optional

import requests

from ..config import Cfg, secret
from ..models import LAYOUTS, Scene, Script
from ..util import FcmError, log

SYSTEM_PROMPT = """Du bist Head-Writer eines deutschsprachigen Faceless-Erklärkanals (TikTok/YouTube Shorts).
Regeln:
- Hook in den ersten 1,5 Sekunden (max. 12 Wörter): Frage, Widerspruch, Zahl oder direkte Ansprache ("du").
- Kurze Sätze (max. 14 Wörter), gesprochene Sprache, keine Füllwörter, kein "In diesem Video".
- Nach ca. 40 % ein Open Loop ("Aber das Krasseste kommt noch"), danach Payoff/Twist.
- Nur belegbare Fakten. Keine erfundenen Zahlen. Quellen in "sources".
- Letzte Szene: kurzer CTA oder ein Satz, der in den Anfang zurückloopt.
- Jede Szene braucht ein Layout: hook|fact|number|list|compare|chart|quote|cta und eine kurze headline (max. 4 Wörter).
Antworte NUR mit JSON im vorgegebenen Format."""

JSON_SHAPE = """{"topic": str, "title": str, "hook_style": "question|shock|number|myth|story|you", "category": str,
 "music_mood": "curious|dark|upbeat", "hook_variants": [str, str, str], "sources": [str],
 "scenes": [{"text": str, "layout": str, "headline": str, "sub": str, "number": str, "items": [str],
             "values": [number], "icon": str, "visual_prompt": str, "emphasis": [str]}]}"""


def validate(script: Script, cfg: Cfg) -> List[str]:
    """Prüft ein Skript formal. Liefert eine Fehlerliste (leer = gültig)."""
    errs = []
    if not script.scenes:
        errs.append("keine Szenen")
    for i, s in enumerate(script.scenes):
        if not s.text.strip():
            errs.append(f"Szene {i + 1}: leerer Text")
        if s.layout not in LAYOUTS:
            errs.append(f"Szene {i + 1}: unbekanntes Layout '{s.layout}' (erlaubt: {', '.join(LAYOUTS)})")
        if s.layout in ("list", "compare", "chart") and len(s.items) < 2:
            errs.append(f"Szene {i + 1}: Layout {s.layout} braucht mind. 2 items")
        if s.layout == "chart" and len(s.values) != len(s.items):
            errs.append(f"Szene {i + 1}: chart braucht gleich viele values wie items")
    words = len(script.full_text.split())
    est = words / float(cfg.script.words_per_second)
    if est > float(cfg.script.max_seconds) * 1.15:
        errs.append(f"zu lang: ~{est:.0f}s gesprochen (max. {cfg.script.max_seconds}s)")
    return errs


def load_script(path: Path) -> Script:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return Script.from_dict(data)


# ---------------------------------------------------------------- Anthropic (kostenpflichtig, opt-in)
def _anthropic(cfg: Cfg, prompt: str) -> str:
    key = secret("ANTHROPIC_API_KEY") or secret("LLM_API_KEY")
    base = secret("LLM_BASE_URL") or "https://api.anthropic.com"
    r = requests.post(f"{base}/v1/messages", timeout=120, headers={
        "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
        json={"model": cfg.llm.model, "max_tokens": int(cfg.llm.max_tokens), "system": SYSTEM_PROMPT,
              "temperature": float(cfg.llm.temperature), "messages": [{"role": "user", "content": prompt}]})
    r.raise_for_status()
    return "".join(b.get("text", "") for b in r.json()["content"])


def llm_available(cfg: Cfg) -> bool:
    return bool(cfg.safety.allow_paid_services) and bool(secret("ANTHROPIC_API_KEY") or secret("LLM_API_KEY")) \
        and cfg.llm.provider in ("auto", "anthropic")


def _extract_json(text: str) -> dict:
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise FcmError("LLM-Antwort enthält kein JSON")
    return json.loads(m.group(0))


def write_with_llm(cfg: Cfg, idea: str, facts: List[str], playbook: dict, feedback: str = "") -> Script:
    hints = playbook.get("recommendations", {})
    prompt = (f"Kanal: {cfg.channel.name} – {cfg.channel.niche}\nTon: {cfg.channel.tone}\n"
              f"Zielgruppe: {cfg.channel.audience}\nIdee: {idea}\n"
              f"Ziel-Länge: {cfg.script.target_seconds} Sekunden (~{int(cfg.script.target_seconds * cfg.script.words_per_second)} Wörter)\n"
              + (f"Fakten:\n- " + "\n- ".join(facts) + "\n" if facts else "")
              + (f"Gelernt aus echten Daten (bitte befolgen): {json.dumps(hints, ensure_ascii=False)}\n" if hints else "")
              + (f"Feedback zur letzten Version: {feedback}\n" if feedback else "")
              + f"Format:\n{JSON_SHAPE}")
    for attempt in range(3):
        try:
            script = Script.from_dict(_extract_json(_anthropic(cfg, prompt)))
            errs = validate(script, cfg)
            if not errs:
                return script
            prompt += f"\nFehler in deiner Antwort: {errs}. Bitte korrigieren."
        except (ValueError, KeyError, TypeError, FcmError) as exc:
            log.warning("LLM-Skript ungültig (%s), Versuch %d", exc, attempt + 1)
    raise FcmError("LLM konnte kein gültiges Skript liefern")


# ---------------------------------------------------------------- Offline-Vorlage
HOOKS = {
    "question": "{q}",
    "shock": "Das hier glaubt dir keiner: {short}.",
    "you": "Du machst es wahrscheinlich jeden Tag – und weißt es nicht: {short}.",
    "myth": "Fast alle glauben das Falsche über {topic}.",
    "number": "{first_number} – diese Zahl erklärt alles über {topic}.",
}
ICONS = {"Psychologie": "brain", "Geld": "money", "Wissenschaft": "bolt", "Natur": "globe", "Körper": "heart",
         "Technik": "rocket", "KI": "brain", "Geschichte": "clock"}


def _sentences(text: str) -> List[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]


def _headline(text: str, n: int = 3) -> str:
    words = [w.strip(",.!?:;–\"'") for w in text.split()]
    stop = {"der", "die", "das", "und", "ist", "ein", "eine", "du", "es", "in", "zu", "den", "dem", "mit",
            "nicht", "auf", "für", "sich", "von", "dass", "wie", "sie", "er", "wir", "ich", "auch", "so", "aber"}
    keep = [w for w in words if w and w.lower() not in stop and len(w) > 2]
    if not keep:
        return " ".join(words[:n])
    noun = lambda i: i > 0 and (keep[i][:1].isupper() or keep[i][:1].isdigit())   # dt. Nomen/Zahlen
    cut = keep[:n]
    if not noun(len(cut) - 1) and len(cut) > 1:
        # nicht mitten in der Phrase enden („Unerledigtes hält dein“): auf ein Nomen kürzen oder bis dahin verlängern
        last = max((i for i in range(len(cut)) if noun(i)), default=-1)
        nxt = next((i for i in range(len(cut), min(len(keep), n + 1)) if noun(i)), -1)
        if last >= 1:
            cut = keep[:last + 1]
        elif nxt >= 0:
            cut = keep[:nxt + 1]
    return " ".join(cut)


QUESTION_WORDS = ("warum", "wieso", "weshalb", "wie ", "was ", "wer ", "wo ", "wann ")
_ART = {"der": "dem", "die": "der", "das": "dem", "ein": "einem", "eine": "einer"}


def topic_question(topic: str) -> str:
    """Thema → natürliche Frage: „Der Zeigarnik-Effekt – warum offene Aufgaben dich verfolgen“
    → „Warum verfolgen …“ nicht nötig: der Fragen-Teil wird genommen („Warum offene Aufgaben dich verfolgen?“)."""
    t = topic.strip().rstrip("?.!")
    parts = [x.strip() for x in re.split(r"\s[–-]\s|:\s", t) if x.strip()]
    for part in parts:
        if (part.lower() + " ").startswith(QUESTION_WORDS):
            return part[0].upper() + part[1:] + "?"
    head = parts[0] if parts else t
    w = head.split(" ", 1)
    if w[0].lower() in _ART and len(w) > 1 and w[1][:1].isupper():      # „Der Zeigarnik-Effekt“ → „dem …“
        return f"Was steckt hinter {_ART[w[0].lower()]} {w[1]}?"
    return f"{head} – was steckt dahinter?"


def write_offline(cfg: Cfg, idea: str, facts: List[str], playbook: dict) -> Script:
    if not facts:
        raise FcmError(
            "Offline-Modus braucht Fakten (--facts datei.txt, ein Fakt pro Zeile) – oder lass den "
            "Claude-Code-Agenten 'script-writer' ein script.json schreiben (siehe README).")
    from ..research.trends import categorize
    topic = idea.strip().rstrip("?.!")
    category = categorize(idea + " " + " ".join(facts)) or "Wissen"
    style = playbook.get("recommendations", {}).get("hook_style") or ("question" if "?" in idea or topic.lower().startswith(("warum", "wie", "was")) else "shock")
    number = next((m.group(0) for f in facts for m in [re.search(r"\d[\d.,]*\s?\w*", f)] if m), "")
    if style == "number" and not number:
        style = "question"
    q = topic_question(topic)
    if (topic.lower() + " ").startswith(QUESTION_WORDS) or " – " in topic or ": " in topic:
        hook = {"myth": f"Fast alle liegen hier falsch: {q}", "you": f"Hast du dich das auch schon gefragt? {q}",
                "story": q, "question": q}.get(style)
    else:
        hook = None
    hook = hook or HOOKS.get(style, HOOKS["question"]).format(q=q, short=facts[0].rstrip("."), topic=topic,
                                                    first_number=number)
    scenes = [Scene(text=hook, layout="hook", headline=_headline(topic, 4), icon=ICONS.get(category, "question"),
                    sfx="impact")]
    layouts = ["fact", "number", "fact", "list", "fact", "compare"]
    for i, fact in enumerate(facts):
        lay = layouts[i % len(layouts)]
        num = re.search(r"\d[\d.,]*\s?(%|Prozent|Mio\.?|Mrd\.?|Jahre|Sekunden|Minuten|km|kg)?", fact)
        if lay == "number" and not num:
            lay = "fact"
        if lay in ("list", "compare"):
            lay = "fact"   # ohne strukturierte Daten keine Liste erzwingen
        sc = Scene(text=fact, layout=lay, headline=_headline(fact), icon=ICONS.get(category, ""),
                   number=num.group(0).strip() if (lay == "number" and num) else "")
        scenes.append(sc)
        if i == max(0, len(facts) // 2 - 1) and len(facts) >= 3:
            scenes.append(Scene(text="Aber jetzt kommt der eigentliche Grund.", layout="fact",
                                headline="Der eigentliche Grund", icon="question", sfx="riser"))
    scenes.append(Scene(text="Folge für mehr Wissen in unter einer Minute.", layout="cta", headline="Folgen",
                        icon="star", sfx="ding"))
    return Script(topic=topic, hook=hook, scenes=scenes, title=topic, hook_style=style, category=category,
                  cta=scenes[-1].text, music_mood="curious")


def write_script(cfg: Cfg, idea: str, facts: Optional[List[str]] = None, playbook: Optional[dict] = None,
                 feedback: str = "") -> Script:
    facts, playbook = facts or [], playbook or {}
    if cfg.llm.provider in ("auto", "anthropic") and llm_available(cfg):
        log.info("Skript: Anthropic-API (%s)", cfg.llm.model)
        return write_with_llm(cfg, idea, facts, playbook, feedback)
    if cfg.llm.provider == "anthropic":
        raise FcmError("llm.provider=anthropic, aber safety.allow_paid_services ist false oder kein Key gesetzt")
    log.info("Skript: Offline-Vorlage aus %d Fakten", len(facts))
    return write_offline(cfg, idea, facts, playbook)


# ====================================================================== Hook-Varianten (A/B) & Offline-Überarbeitung
VARIANT_TEMPLATES = {
    "question": "{q}",
    "shock": "Das glaubt dir niemand: {short}.",
    "you": "Du hast dich garantiert schon gefragt: {q}",
    "myth": "Fast alle liegen hier falsch: {q}",
    "number": "{first_number} – und niemand redet darüber.",
    "story": "Stell dir vor: {short}.",
}


def hook_variants(script: Script, n: int = 3) -> List[Dict[str, str]]:
    """Alternative Hooks (ohne den aktuellen) für Viralitäts-Vergleich und A/B-Tests: zuerst alle vom
    Skript-Agenten mitgelieferten `hook_variants`, dann Vorlagen in anderen Stilen – zusammen mind. n."""
    topic = script.topic.strip().rstrip("?.!")
    q = topic_question(topic)
    facts = [s.text for s in script.scenes[1:] if s.layout not in ("cta",)]
    short = (facts[0] if facts else topic).rstrip(".!?")
    short = short[0].lower() + short[1:] if short[:2].isalpha() and not short[:2].isupper() else short
    num = next((m.group(0) for f in facts for m in [re.search(r"\d[\d.,]*\s?\w*", f)] if m), "")
    current = script.scenes[0].text.strip() if script.scenes else ""
    out: List[Dict[str, str]] = []
    for v in script.hook_variants:
        if v.strip() and v.strip() != current and all(v != o["hook"] for o in out):
            out.append({"style": "agent", "hook": v.strip()})
    for style, tpl in VARIANT_TEMPLATES.items():
        if len(out) >= max(n, 1):
            break
        if (style == "number" and not num) or style == script.hook_style:
            continue
        h = tpl.format(q=q, short=short, first_number=num)
        if len(h.split()) <= 16 and h != current and all(h != o["hook"] for o in out):
            out.append({"style": style, "hook": h})
    return out


def with_hook(script: Script, hook: str, style: str) -> Script:
    s = Script.from_dict(script.to_dict())
    s.scenes[0].text = hook
    s.hook = hook
    if style in VARIANT_TEMPLATES:
        s.hook_style = style
    return s


def revise_offline(script: Script, feedback_issues: List[str]) -> Script:
    """Regelbasierte Überarbeitung ohne LLM: Open Loop einfügen, Payoff markieren, CTA/Loop-Ende sichern."""
    s = Script.from_dict(script.to_dict())
    body = " ".join(x.text.lower() for x in s.scenes[1:-1])
    if not any(w in body for w in ("aber", "doch", "der grund", "jetzt kommt", "krasseste")) and len(s.scenes) >= 4:
        s.scenes.insert(max(2, len(s.scenes) // 2), Scene(text="Aber jetzt kommt der eigentliche Grund.", layout="fact",
                                                          headline="Der eigentliche Grund", icon="question", sfx="riser"))
    last = s.scenes[-1]
    if not any(w in last.text.lower() for w in ("folg", "teil", "kommentier", "speicher")):
        s.scenes.append(Scene(text="Folg für mehr, das dein Gehirn kurz neu startet.", layout="cta", headline="Folgen",
                              icon="star", sfx="ding"))
    return s
