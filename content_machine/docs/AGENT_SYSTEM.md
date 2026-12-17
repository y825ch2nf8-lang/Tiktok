# Agenten-System – Aufbau, Kommunikation, Workflow

Zwei Ebenen arbeiten zusammen:

| Ebene | Wo | Stärke |
|---|---|---|
| **Python-Agenten** | `fcm/orchestra/agents.py`, gesteuert vom Master `fcm/orchestra/master.py` | laufen autonom, täglich, ohne KI-Kosten: Recherche, Bewertung, Produktion, QA, Posting, Lernen |
| **Claude-Code-Agenten** | `.claude/agents/*.md` | kreative Arbeit mit Urteilsvermögen: Skripte, Storys, Figuren, Viralitäts-Urteil, Analyse |

Beide sprechen über denselben **Nachrichten-Bus** (SQLite-Tabelle `messages`, pro Lauf zusätzlich
`data/accounts/<acc>/runs/<run>/messages.jsonl`) und dieselben **Dateien** (Warteschlange, Pakete, Berichte).

## Die Agenten

| # | Agent (Bus-Name = Claude-Agent) | Rolle | Werkzeug |
|---|---|---|---|
| – | `master-agent` | koordiniert, verteilt, prüft, korrigiert, stellt Vollständigkeit sicher | `fcm run` |
| 1 | `trend-researcher` | Trends, Sounds, Hashtags, Formate, Nischen | `fcm trends`, TikTok Research API |
| 2 | `virality-analyst` | Ideen + Skripte 1–100, lehnt Schwaches ab | `score_idea`, `fcm analyze`, `fcm story-check` |
| 3 | `script-writer` / `story-writer` | Skripte/Storys, Hooks, A/B-Varianten | Warteschlange `data/accounts/<acc>/queue/` |
| 4 | `video-editor` (+ `animator`) | Schnitt, Pausen, Zooms, Übergänge, SFX, Musik, Untertitel, 9:16 | Pipeline-Schritte, Story-Renderer |
| 5 | `voiceover-producer` | Stimme, Tempo, Emotion, Synchronität | edge/piper/ElevenLabs-Takes |
| 6 | `image-generator` | Bildmaterial, Cover, visuelle Identität (+ `story-character-designer`) | Visuals, `fcm story-sheet` |
| 7 | `seo-optimizer` | Caption, Hashtags, Keywords, Titel | `upload_package.json` |
| 8 | `qa-controller` | Bild, Ton, Untertitel, Schnitt, Rechtschreibung, Richtlinien → Freigabe | `fcm qa` |
| 9 | `posting-agent` | Termine, Duplikat-Schutz, Veröffentlichung nur mit Berechtigung | `fcm post` |
| 10 | `performance-analyst` | echte Kennzahlen importieren | CSV-Export, TikTok Display API |
| 11 | `optimization-agent` | aus Daten lernen → Strategie an alle | `fcm learn`, `strategy.json` |

## Workflow (Master)

```
 1 trends → 2 ideen_bewerten → 3 auswahl
    └─ pro Video: 4 skript ⇄ viralität → 5 voiceover → 6 material → 7 schnitt → 8 finish
                  → 9 qa ⇄ (Auto-Fix / Neu-Rendern) → 10 seo (+ Text-Gate) → 11 posting
 12 performance → 13 lernen → Strategie-Nachrichten an alle Agenten
```

Korrekturschleifen:
- **Idee** unter `production.min_idea_score` → `reject` an trend-researcher, nächste Idee.
- **Skript** unter `production.min_virality_score` → `reject` an script-writer mit Gründen → Überarbeitung
  (max. `max_script_rounds`) → Hook-Varianten (A/B) → sonst Idee verworfen und nächste versucht.
- **Inhalt passt nicht zum Thema** → Skript verworfen (nichts wird zusammengewürfelt).
- **Kein Skript verfügbar** (kein LLM, keine belegten Fakten) → `task` an script-writer/story-writer, Status
  `waiting_for_agent`. Der Claude-Agent legt die Datei in die Warteschlange, der nächste Lauf produziert sie.
- **QA** fail → Auto-Fix (Lautheit, Cover) → Neu-Rendern (max. `max_qa_rounds`) → sonst `blocked` (wird nicht gepostet).
  Pausen-Hinweis → Editor strafft Satzpausen und schneidet neu.
- **Schritt-Fehler** → automatische Wiederholung, danach `error` an den Master, Video `failed`, nächste Idee.
- **Vollständigkeit**: `verify()` prüft am Ende, dass jeder Schritt einen Endstatus hat; sonst Lauf `incomplete`.

## Nachrichten-Format

```json
{"sender": "virality-analyst", "recipient": "script-writer", "kind": "reject",
 "subject": "Score 58 < 70", "payload": {"issues": ["Hook hat 17 Wörter"], "suggestions": ["…"]},
 "run_id": "20261211_164905", "account": "kurz_erklaert"}
```

`kind`: task · result · reject · fix · insight · error

Claude-Agenten nutzen den Bus so:

```bash
python -m fcm bus inbox --agent script-writer -p          # offene Aufträge lesen
python -m fcm bus send --sender script-writer --to master-agent --kind result \
       --subject "Skript fertig" --payload '{"file": "data/accounts/kurz_erklaert/queue/x.json"}' --acc kurz_erklaert
python -m fcm bus ack --id 42                             # Auftrag erledigt
python -m fcm bus list --run <run_id> -p                  # ganze Unterhaltung eines Laufs
```

## Übergabe-Artefakte

| von → an | Datei |
|---|---|
| Trend → Viralität | `data/accounts/<acc>/trends/latest.json` (Ideen, Quellen, TikTok-Analyse) |
| Skript-Agent → Produktion | `data/accounts/<acc>/queue/*.json` (script.json oder story.json) |
| Produktion → QA/SEO | `output/<acc>/<datum>_<slug>/` (MP4, cover.jpg, captions.srt, upload_package.json) |
| QA → alle | `qa_report.json` |
| Posting | `output/<acc>/to_post/<termin>_<id>/` (Video, Cover, caption.txt, post.json, termin.ics) + Tabelle `posts` |
| Optimierung → alle | `data/accounts/<acc>/playbook.json`, `strategy.json` + `insight`-Nachrichten |
| Master | `data/accounts/<acc>/runs/<run>/state.json`, `report.md`, `messages.jsonl` |

## Mehrere Accounts

`config/accounts/<id>.yaml` – eigenes Format, Nische, Stimme, Farbwelt, Posting-Plan, Schwellen.
`python -m fcm run --account all` arbeitet alle nacheinander ab; jeder Account hat eigene Warteschlange,
Ausgabe, Playbook und Posting-Register. Täglich automatisch: siehe README („Täglicher Betrieb“).

## Grenzen (ehrlich)

- **Veröffentlichen** nur über die offizielle TikTok Content Posting API mit eigener Developer-App,
  Konto-Token und Freigabe (`--approve-posting`). Nicht geprüfte Apps dürfen nur privat posten.
- **TikTok-Trends**: Die Research API ist nur mit genehmigtem Forschungszugang verfügbar; sonst Creative
  Center manuell → `data/trends/tiktok_manual.txt`.
- **Watchtime/Retention** liefert die Display API nicht – dafür den TikTok-Studio-Export importieren.
- Es werden keine Kennzahlen erfunden: ohne echte Daten lernt die Optimierung nichts und sagt das.

## Trend-Gedächtnis (gemeinsames Lernen)

`data/trends/wissen.json` → `docs/TREND_WISSEN.md` (Werkzeug `tools/trend_wissen.py`). Jeder Agent liest es vor der
Arbeit und schreibt belegte Erkenntnisse hinein. Einträge haben Art, Stärke (stark/mittel/schwach), Quelle, Belege
und ein Ablaufdatum: ohne neuen Beleg laufen sie ab und `check` meldet sie zur Prüfung; drei Belege machen „mittel“
zu „stark“; Widerlegtes wandert ins Archiv. Quellen: eigene Kennzahlen, vom Nutzer geschickte Vorbilder,
Creative-Center-Liste des Nutzers, TikTok Research API (mit Token), Websuche nur als Gegencheck. Kein Scraping.
