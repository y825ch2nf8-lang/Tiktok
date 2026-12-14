"""Viralitäts-Check für POV-Storys (story.json) – Heuristik 0–100 mit konkreten Hinweisen.

    python -m fcm story-check examples/story_kasse.json [--json]

Bewertet, was beim Format POV-Storytime zählt: Hook (Titel + erste Zeile), wie schnell der erste
Wow-Moment kommt, Tempo/Zeilenlänge, Emotions-Wechsel, Mimik/Sound pro Shot, Dilemma + Umfrage
(Kommentar-Köder), Länge und Serien-Haken. Der Agent story-virality-analyst ergänzt das mit Urteil.
"""
from __future__ import annotations

import re
from typing import Dict, List, Tuple

WPS = 2.7            # gesprochene Wörter pro Sekunde (lebendige Figuren-Stimmen)
FLAT = {"neutral", "calm", None, ""}
WOW_SFX = ("win/", "sting/", "crowd/", "explosion", "glass/", "alarm", "scream", "gasp/")


def _words(text: str) -> int:
    return len(re.findall(r"[\wÄÖÜäöüß€]+", text or ""))


def timeline(story: Dict) -> Tuple[List[Dict], float]:
    """Grobe Zeitschätzung pro Zeile (ohne TTS): Start, Ende, Wörter."""
    t, rows = 0.35, []
    for si, sh in enumerate(story.get("shots", [])):
        s0 = t
        starts = []
        for ln in sh.get("lines", []):
            st = t + float(ln.get("pause", 0.12))
            dur = max(0.8, _words(ln.get("text", "")) / WPS + 0.25)
            rows.append({"shot": si, "who": ln.get("who"), "text": ln.get("text", ""), "emotion": ln.get("emotion"),
                         "start": st, "end": st + dur, "punch": bool(ln.get("punch"))})
            starts.append(st)
            t = st + dur + float(ln.get("gap", 0.18))
        t = max(t + float(sh.get("hold", 0.25)), s0 + float(sh.get("min", 0)))
        for e in sh.get("sfx", []):
            base = starts[e["line"]] if "line" in e and e["line"] < len(starts) else s0
            if e.get("confetti") or e.get("shake") or any(k in e.get("id", "") for k in WOW_SFX):
                rows.append({"shot": si, "wow": e.get("id"), "start": base + float(e.get("at", 0))})
    if story.get("poll"):
        t += max(4.8, _words(story["poll"].get("say", "")) / WPS + 2.0)
    return rows, t


def analyze_story(story: Dict) -> Dict:
    issues: List[str] = []
    good: List[str] = []
    pts: Dict[str, float] = {}
    rows, dur = timeline(story)
    lines = [r for r in rows if "text" in r]
    chars = story.get("characters", {})
    narr = story.get("format") == "narrator"           # „Stell dir vor …“: eine Erzählstimme, viele kurze Einstellungen

    # 1 Titel-Hook (15)
    title = story.get("title", "")
    p = 0
    if title.lower().startswith("pov") or (narr and re.search(r"\b(du|dir|dein|deinen|deine)\b|stell dir vor", title.lower())):
        p += 6
    else:
        issues.append("Titel beginnt nicht mit „POV:“ – das Format lebt davon, dass man sich selbst in der Szene sieht.")
    if 20 <= len(title) <= 60:
        p += 5
    else:
        issues.append(f"Titel ist {len(title)} Zeichen lang – ideal 20–60, sonst wird er im Feed abgeschnitten oder ist zu dünn.")
    if re.search(r"\b(du|dich|dir|dein)\b", title.lower()):
        p += 4
    else:
        issues.append("Titel spricht den Zuschauer nicht an („du/dich/dir“) – POV wirkt stärker in der 2. Person.")
    pts["titel"] = p

    # 2 Erste Zeile (15)
    p = 0
    if lines:
        first = lines[0]
        n = _words(first["text"])
        if n <= 14:
            p += 6
        else:
            issues.append(f"Erste Zeile hat {n} Wörter – in den ersten 3 s max. 14, sonst wird weggewischt.")
        if first["start"] < 0.8:
            p += 3
        if re.search(r"[!?…]|\b(nur|plötzlich|eigentlich|gerade|niemand|nie)\b", first["text"].lower()):
            p += 6
        else:
            issues.append("Erste Zeile hat keine Spannung (kein „nur/plötzlich/eigentlich“, kein ?!/…) – sie soll eine Erwartung setzen, die gleich kippt.")
    pts["erste_zeile"] = p

    # 3 Erster Wow-Moment (15)
    wows = sorted([r["start"] for r in rows if r.get("wow")] + [r["start"] for r in lines if r.get("punch")])
    p = 0
    if wows:
        w = wows[0]
        p = 15 if w <= 8 else 10 if w <= 12 else 4
        (good if w <= 8 else issues).append(f"Erster Wow-Moment bei ca. {w:.1f} s" + ("" if w <= 8 else " – sollte vor 8 s kommen."))
    else:
        issues.append("Kein Wow-Moment (Sound mit shake/confetti oder punch) – mindestens einer vor 8 s.")
    pts["wow"] = p

    # 4 Tempo & Zeilenlänge (10)
    p = 10
    long_lines = [r for r in lines if _words(r["text"]) > 14]
    if long_lines:
        p -= min(6, 2 * len(long_lines))
        issues.append(f"{len(long_lines)} Zeile(n) über 14 Wörter, z. B. „{long_lines[0]['text'][:50]}…“ – kürzen oder teilen.")
    avg = sum(_words(r["text"]) for r in lines) / max(1, len(lines))
    if avg > 11:
        p -= 3
        issues.append(f"Ø {avg:.1f} Wörter pro Zeile – lebendiger wird es mit 5–10.")
    pts["tempo"] = max(0, p)

    # 5 Emotionen (15)
    emos = [r["emotion"] for r in lines]
    distinct = {e for e in emos if e not in FLAT}
    p = min(9, len(distinct) * 2)
    flat = sum(1 for e in emos if e in FLAT)
    if flat > len(emos) / 3:
        issues.append(f"{flat} von {len(emos)} Zeilen ohne starke Emotion – mehr shocked/angry/whisper/nervous.")
    else:
        p += 3
    rep = [(a["who"], a["emotion"]) for a, b in zip(lines, lines[1:]) if a["who"] == b["who"] and a["emotion"] == b["emotion"]]
    if rep:
        issues.append(f"{rep[0][0]} hat zweimal hintereinander „{rep[0][1]}“ – Emotion wechseln, sonst klingt es monoton.")
    else:
        p += 3
    missing = sum(1 for e in emos if not e)
    if missing:
        issues.append(f"{missing} Zeile(n) ohne „emotion“ – jede Zeile braucht eine.")
    pts["emotionen"] = p

    # 6 Bewegung pro Shot (10)
    shots = story.get("shots", [])
    dead = [i + 1 for i, sh in enumerate(shots)
            if not sh.get("sfx") and not any(ln.get("expr") or ln.get("punch") for ln in sh.get("lines", []))
            and sh.get("camera") in (None, "static")]
    p = 10 - min(10, 4 * len(dead))
    if dead:
        issues.append(f"Shot {', '.join(map(str, dead))}: keine Mimik-Änderung, kein Sound, statische Kamera – hier wird weggewischt.")
    lo, hi = (8, 18) if narr else (4, 8)
    if not lo <= len(shots) <= hi:
        p = max(0, p - 3)
        issues.append(f"{len(shots)} Shots – ideal {lo}–{hi - 1}.")
    pts["bewegung"] = p

    # 7 Dilemma & Umfrage (15)
    poll = story.get("poll") or {}
    p = 0
    if poll:
        a, b = poll.get("a", ""), poll.get("b", "")
        if a and b and a != b:
            p += 4
        if max(_words(a), _words(b)) <= 3:
            p += 3
        else:
            issues.append("Umfrage-Optionen zu lang – max. 3 Wörter, damit man sie in 1 s erfasst.")
        if poll.get("question", "").endswith("?"):
            p += 2
        if re.search(r"komment", poll.get("say", "").lower()):
            p += 3
        else:
            issues.append("Umfrage-Ansage fordert nicht zum Kommentieren auf („Schreib's in die Kommentare!“).")
        if lines and lines[-1]["emotion"] not in FLAT:
            p += 3
        else:
            issues.append("Letzte Zeile vor der Umfrage ist flach – das Dilemma braucht Druck (nervous/angry/whisper).")
    elif story.get("loop"):
        # Schleifen-Format: kein Umfrage-Bild, das Ende führt zurück in den Anfang (zweites Anschauen),
        # die Kommentar-Frage steht in der Caption / im angepinnten Kommentar.
        first = lines[0]["text"] if lines else ""
        last = lines[-1]["text"].rstrip(" –-…") if lines else ""
        if first and last and first.startswith(last):
            p += 10
            good.append("Schleife: die letzte Zeile ist die erste – das Video läuft nahtlos wieder an.")
        else:
            issues.append("loop gesetzt, aber die letzte Zeile ist nicht der Anfang der ersten – die Schleife greift nicht.")
        if "?" in story.get("comment_prompt", ""):
            p += 5
        else:
            issues.append("Ohne Umfrage braucht es eine Kommentar-Frage (comment_prompt) für Caption und angepinnten Kommentar.")
    else:
        issues.append("Keine Umfrage – ohne Dilemma am Ende fehlen Kommentare und der Grund für Teil 2.")
    pts["dilemma"] = p

    # 8 Länge & Serie (5)
    p = 0
    lo, hi = (60, 78) if narr else (25, 55)              # Erzähl-Format: ≥ 1 min (Creator Rewards)
    if lo <= dur <= hi:
        p += 3
    else:
        issues.append(f"Geschätzte Länge {dur:.0f} s – ideal {lo}–{hi} s.")
    if story.get("part"):
        p += 2
    else:
        issues.append("Kein „part“ – als Serie („TEIL 1“) holt das Video Follows für Teil 2.")
    pts["laenge_serie"] = p

    # Figuren
    speakers = {r["who"] for r in lines}
    for cid, c in chars.items():
        if cid not in speakers and not c.get("pov"):
            seen = any(cid == m.get("id") for sh in shots for m in sh.get("cast", []))
            if not seen:
                issues.append(f"Figur „{cid}“ kommt nie vor – streichen.")
    if len(chars) > (8 if narr else 5):
        issues.append(f"{len(chars)} Figuren – mehr als 4–5 kann man in 40 s nicht auseinanderhalten.")

    score = round(sum(pts.values()))
    return {"score": score, "points": pts, "est_duration": round(dur, 1), "lines": len(lines), "shots": len(shots),
            "issues": issues, "good": good}


def format_report(r: Dict) -> str:
    out = [f"STORY-VIRALITÄT: {r['score']}/100   (≈{r['est_duration']} s, {r['shots']} Shots, {r['lines']} Zeilen)"]
    maxp = {"titel": 15, "erste_zeile": 15, "wow": 15, "tempo": 10, "emotionen": 15, "bewegung": 10, "dilemma": 15,
            "laenge_serie": 5}
    out += [f"  {k:<13} {v:>4.0f}/{maxp[k]}" for k, v in r["points"].items()]
    if r["good"]:
        out += ["", "Gut:"] + [f"  + {g}" for g in r["good"]]
    if r["issues"]:
        out += ["", "Verbessern:"] + [f"  - {i}" for i in r["issues"]]
    return "\n".join(out)
