# Faceless Content Machine

Eine autonome, lernende Videoagentur für **faceless Erklärvideos** auf TikTok und YouTube Shorts.
Aus einer Idee wird ein fertig vertontes, animiertes 1080×1920-Video mit Untertiteln, Musik,
Soundeffekten, Cover und Upload-Paket. Echte Performance-Daten fließen zurück und verbessern die nächsten Videos.

```
                ┌───────────────────────── Claude Code Subagents (das "Gehirn") ─────────────────────────┐
                │ master-agent → trend-researcher     → script-writer ⇄ virality-analyst → video-editor │
                │                    → seo-optimizer → performance-analyst  (+ voiceover, image, animator) │
                └───────────────┬─────────────────────────────────────────────────────────┬──────────────┘
                                │ steuern über die CLI `python -m fcm …`                   │
 ┌──────────────┐   ┌───────────▼───────────┐   ┌──────────────┐   ┌──────────────┐   ┌────▼─────────────┐
 │ Trends       │──▶│ Skript (script.json)  │──▶│ Viralität    │──▶│ Voiceover    │──▶│ Visuals          │
 │ Google/YT/   │   │ Agent | API | Offline │   │ 0-100 Score  │   │ edge/piper   │   │ prozedural/      │
 │ Wiki/Reddit  │   └───────────────────────┘   └──────────────┘   │ Wortzeiten   │   │ ComfyUI          │
 └──────▲───────┘                                                  └──────────────┘   └────────┬─────────┘
        │                    ┌──────────────┐   ┌───────────────────────────┐   ┌──────────────▼─────────┐
        │                    │ Export       │◀──│ Animation + Schnitt       │◀──│ Sounddesign            │
        │                    │ MP4, Cover,  │   │ Layouts, Zooms, Übergänge,│   │ Musik, SFX, Ducking,   │
        │                    │ SRT, SEO     │   │ Karaoke-Untertitel, FFmpeg│   │ -14 LUFS               │
        │                    └──────┬───────┘   └───────────────────────────┘   └────────────────────────┘
        │                           ▼ (Upload macht DU manuell)
 ┌──────┴───────────────────────────────────────────────────────────────────┐
 │ Lernen: Kennzahlen-Import → Score → Merkmalseffekte → Playbook + Experiment │──▶ Dashboard (HTML)
 └──────────────────────────────────────────────────────────────────────────┘
```

**Sicherheit:** Die Maschine veröffentlicht nichts ohne Kontoberechtigung und deine ausdrückliche Freigabe
(nur offizielle TikTok Content Posting API, Standard: fertige Upload-Pakete zum manuellen Hochladen), kauft nichts
und nutzt keine kostenpflichtigen Dienste, solange du nicht `safety.allow_paid_services: true` setzt.

**Agenten-System (autonom, mehrere Accounts):** `python -m fcm run --account all` – der Master-Agent führt
Trends → Ideen-Bewertung → Auswahl → Skript ⇄ Viralität → Voice → Material → Schnitt → QA ⇄ Korrektur → SEO →
Posting-Plan → Performance → Lernen aus, mit Nachrichten-Bus, Korrekturschleifen und Vollständigkeitsprüfung.
Details: [docs/AGENT_SYSTEM.md](docs/AGENT_SYSTEM.md) und Abschnitt 2c.

---

## 1. Installation

Voraussetzungen: **Python ≥ 3.10**, **FFmpeg** (mit libx264), ca. 1 GB Platz.

```bash
# FFmpeg:  macOS: brew install ffmpeg  ·  Ubuntu: sudo apt install ffmpeg  ·  Windows: winget install Gyan.FFmpeg
cd content_machine
python3 -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python tools/download_voice.py          # deutsche Offline-Stimme (Thorsten, CC0) – optional, edge braucht keine
cp .env.example .env                    # optional: YOUTUBE_API_KEY (gratis) für YouTube-Trends
python -m fcm doctor                    # prüft alles
python -m pytest -q                     # 25 Tests
```

Eigene Einstellungen gehören in `config/local.yaml` (überschreibt `config/default.yaml`), z. B.:

```yaml
channel: {name: "Mein Kanal", niche: "Psychologie-Fakten"}
voice: {providers: [edge, piper], edge_voice: "de-DE-KatjaNeural"}
visuals: {theme: neon}
```

## 2. Bedienung

### Mit Claude Code (empfohlen – kostet nichts extra im Claude-Abo)
Im Repo-Ordner `claude` starten und z. B. sagen:

> Nutze den master-agent: Mach den täglichen Lauf für alle Accounts.

> Nutze den script-writer: Schreib ein Skript zu „Warum wir uns an Peinliches erinnern“.

> Nutze den performance-analyst: Ich habe den TikTok-Export in data/metrics_import/ gelegt.

Die Subagents liegen in `../.claude/agents/` (Namen = Absender/Empfänger im Nachrichten-Bus):

| Agent | Aufgabe |
|---|---|
| `master-agent` | Koordiniert alles, vergibt Aufträge, prüft Ergebnisse, Korrekturschleifen, Vollständigkeit |
| `trend-researcher` | Trends, Hashtags, Sounds, Formate, Nischen (TikTok Research API, falls freigeschaltet) |
| `virality-analyst` | Ideen/Skripte 1–100, lehnt Schwaches ab, A/B-Hooks |
| `script-writer` | Faktengeprüfte Skripte mit Hook, Open Loop, Payoff, CTA + Hook-Varianten |
| `voiceover-producer` | Stimme, Tempo, Emotion, Synchronität |
| `image-generator` | Cover, Bildmaterial, visuelle Identität pro Account |
| `animator` | Layouts, Übergänge, Zooms, Untertitel-Stil |
| `video-editor` | Schnitt, Pausen, SFX, Musik, Export 9:16 |
| `seo-optimizer` | Caption, Hashtags, Keywords, Titel |
| `qa-controller` | Qualitätskontrolle vor jedem Post (Bild, Ton, Text, Richtlinien, Urheberrecht) |
| `posting-agent` | Termine, Duplikat-Schutz, Veröffentlichung nur mit Berechtigung + Freigabe |
| `performance-analyst` | Echte Kennzahlen importieren und auswerten |
| `optimization-agent` | Aus Daten lernen, Strategie + Experimente für alle Agenten |
| `story-writer` / `story-virality-analyst` / `story-character-designer` | POV-Storys: Skript, Viralität, Figuren-Look |

### Kommandozeile

```bash
python -m fcm trends                                   # Trend-Recherche -> data/trends/latest.json
python -m fcm analyze examples/kraken_script.json      # Skript prüfen (Validierung + Viralität)
python -m fcm produce --script examples/kraken_script.json          # Video aus Agenten-Skript
python -m fcm produce --idea "Warum sind Flamingos rosa?" --facts examples/flamingo_facts.txt   # Offline-Vorlage
python -m fcm queue                                    # alle Skripte aus data/queue/ produzieren
python -m fcm import-metrics data/metrics_import/tiktok.csv --platform tiktok
python -m fcm learn                                    # Playbook neu berechnen
python -m fcm dashboard --serve                        # http://127.0.0.1:8765/dashboard.html
python -m fcm demo-data / demo-data --clear            # simulierte Testdaten (klar markiert)

# Agenten-System
python -m fcm accounts                                 # Accounts + ob Auto-Posting erlaubt ist (mit Grund)
python -m fcm run --account all [--count 2] [--fast]   # kompletter autonomer Lauf (13 Schritte)
python -m fcm bus list -p / bus inbox --agent script-writer -p / bus send … / bus ack --id N
python -m fcm qa output/<acc>/<video>/                 # Qualitätskontrolle + Auto-Fix
python -m fcm post --account kurz_erklaert             # Posting-Plan; --publish-due --approve nur mit API-Freigabe
python -m fcm story-check story.json                   # Story-Viralität
python -m fcm story-sheet story.json --out sheet.png   # Figuren-Sheet
```

Optionen für `produce`: `--voice edge|piper|elevenlabs|espeak`, `--theme midnight|sunset|neon|paper`,
`--fast` (schnelle Vorschau), `--no-learning`, `--seed N`, `--keep-work`.

### Ergebnis

```
output/2026-12-11_warum-kraken-drei-herzen-haben/
├── warum-kraken-drei-herzen-haben.mp4   1080×1920, 30 fps, H.264 High, AAC 48 kHz, -14 LUFS, faststart
├── cover.jpg                            Titelbild (Hook-Frame)
├── captions.srt                         Untertitel-Datei (YouTube)
├── upload_package.json                  TikTok-Caption + Hashtags, Shorts-Titel/Beschreibung/Tags, Merkmale
├── script.json                          verwendetes Skript
└── report.md                            Viralitäts-Score, Hinweise, Caption zum Kopieren
```

Upload: Video in TikTok/YouTube hochladen, Caption aus `report.md` kopieren. Die `fcm_id` aus
`upload_package.json` brauchst du später für den Kennzahlen-Import.

## 2b. POV-Storys (Comic-Storytime mit Umfrage)

Zweites Format neben den Erklärvideos: Comic-POV-Geschichten mit mehreren Figuren, eigener Stimme pro Figur,
Lippensync, farbigen Untertiteln pro Sprecher, Soundeffekten (earshot), Titel „POV: …“ + „TEIL N“ und einer
Umfrage am Ende („Was würdest du tun? A ODER B – schreib es in die Kommentare“).

```bash
python -m fcm story examples/story_kasse.json          # ~45 s auf 4 Kernen
```
In Claude Code: *„Schreib eine neue POV-Story über … und produzier sie“* → Agent `story-writer`.
Format: [docs/STORY_FORMAT.md](docs/STORY_FORMAT.md). Mit Internet nutzt jede Figur eine eigene Microsoft-Stimme
(edge-tts, gratis); offline wird die Thorsten-Stimme pro Figur in Tonhöhe/Tempo verschoben.

## 2c. Autonomer Betrieb, mehrere Accounts, Posting

**Accounts:** je eine Datei `config/accounts/<id>.yaml` (Format `explainer` oder `story`, Nische/Seeds, Stimme,
Farbwelt, Posting-Zeiten, Schwellen). Mitgeliefert: `kurz_erklaert` (Erklärvideos) und `pov_storys`.
Jeder Account hat eigene Warteschlange (`data/accounts/<id>/queue/`), Ausgabe (`output/<id>/`), Playbook und Posting-Register.

**Täglicher Lauf:** z. B. per cron `15 9 * * * cd …/content_machine && python -m fcm run --account all`.
Ergebnis je Lauf: `data/accounts/<id>/runs/<run>/report.md` (+ `state.json`, `messages.jsonl`).
Kann ein Skript nicht belegt geschrieben werden (kein LLM, keine geprüften Fakten), wartet das Video auf den
Claude-Agenten (`waiting_for_agent`) – es wird nie etwas erfunden. Geprüfte Fakten für wiederkehrende Themen:
`config/facts/<slug>.txt`.

**Posting:** Standard `posting.mode: manual` → fertiges Paket unter `output/<id>/to_post/<termin>_<video>/`
(Video, Cover, caption.txt, Kalender-Termin). Automatisch posten geht nur über die offizielle TikTok Content
Posting API und nur, wenn ALLES zutrifft:
1. eigene TikTok-Developer-App mit Scope `video.publish` (ungeprüfte Apps posten nur privat),
2. Konto-Token in der Umgebungsvariable aus `posting.token_env`,
3. `posting.mode: tiktok_api` im Account und `safety.allow_publish: true`,
4. ausdrückliche Freigabe beim Aufruf: `python -m fcm run --approve-posting` bzw. `fcm post --publish-due --approve`.
Doppelte Posts werden per Datei-Hash verhindert.

## 3. Was jeder Schritt macht

| Schritt | Modul | Details |
|---|---|---|
| Trends | `fcm/research/trends.py` | Google-Trends-RSS, YouTube mostPopular + Shorts-Suche (7 Tage, Views/Stunde), Wikipedia-Top, Reddit, Hacker News, TikTok-Creative-Center-Datei, Evergreen-Seeds. Zusammenführen ähnlicher Themen, Score = Quelle + Mehrfachnennung + Nischen-Passung + gelernte Kategorie-Stärke; sensible Themen (Tod, Unglück) werden aussortiert |
| Skript | `fcm/agents/scriptwriter.py` | Agent-JSON > Anthropic-API (nur opt-in) > Offline-Vorlage; Validierung (Layouts, Länge) |
| Viralität | `fcm/agents/virality.py` | Hook (≤12 Wörter, du/Frage/Zahl/Power-Wörter), Tempo, Open Loops, Verständlichkeit, Payoff, CTA/Loop, Layout-Vielfalt |
| Voiceover | `fcm/agents/voice.py` | Szene für Szene → exakte Schnittpunkte; Wortzeiten exakt (edge/ElevenLabs) oder per Phonem-Länge (piper); automatischer Fallback |
| Visuals | `fcm/agents/visuals.py` | Prozedurale Hintergründe (Verläufe, Licht, Muster, Icon) oder ComfyUI/OpenAI; 15 % Überformat für Kamerafahrten |
| Animation | `fcm/render/frames.py` | Ken-Burns-Zoom/Pan, Shake bei Impact, 8 Layouts (Count-up, Listen synchron zur Sprache, Vergleich, Balken, Typewriter, Puls-CTA), 3 Übergänge, Karaoke-Untertitel, Fortschrittsbalken; Safe Zones für die TikTok-UI |
| Sound | `fcm/agents/sound.py`, `fcm/agents/earshot_sfx.py` | Musik (eigene Datei oder Synthesizer: Pad, Bass, Arpeggio, Drums, Sidechain), Whoosh auf Schnitten, Impact, Riser, Pops, Ticks beim Count-up, Ding. Effekte kommen aus [earshot](https://github.com/Leonxlnx/earshot) (realistisch, lokal, MIT; Spitze und Pegel werden auf den Schnitt ausgerichtet), ohne earshot aus dem eigenen Synthesizer. Wählbar mit `audio.sfx_provider`, einzelne Sounds per `audio.earshot_map` (IDs: `earshot sounds`); Ducking; Loudnorm -14 LUFS / -1,5 dBTP |
| Schnitt/Export | `fcm/render/encode.py`, `fcm/pipeline.py` | Paralleles Rendering auf allen Kernen, verlustfreies Zusammenfügen, Cover, SRT, Upload-Paket |
| SEO | `fcm/agents/seo.py` | Keywords, 3-5 Hashtags, Shorts-Titel mit #shorts, Beschreibung mit Quellen, Posting-Zeit aus dem Playbook |

## 4. Lernprozess & Dashboard

1. Nach dem Posten (z. B. nach 3-7 Tagen) in **TikTok Studio → Analysen → Export** bzw. **YouTube Studio → Analytics → Export**
   die CSV nach `data/metrics_import/` legen (oder Vorlage `TEMPLATE.csv` ausfüllen). Spalten werden automatisch erkannt
   (deutsch/englisch), Videos über `fcm_id`, Plattform-ID oder Titel zugeordnet.
2. `python -m fcm import-metrics <datei> --platform tiktok` → `python -m fcm learn` → `python -m fcm dashboard`
3. **Score** pro Video = Perzentil-Rang im eigenen Kanal aus Zuschauerbindung (40 %), Share-Rate (25 %),
   Follow-Rate (20 %), Views (15 %) – Gewichte in `config.learning.weights`.
4. **Effekte** je Hook-Stil, Kategorie, Länge, Tempo, Musik, Stimme, Farbwelt – mit Shrinkage (robust bei wenigen Videos).
5. **Playbook** (`data/playbook.json`): Empfehlungen, Kategorie-Gewichte fürs Trend-Ranking, beste Posting-Stunden,
   Kalibrierung der Viralitäts-Prognose, nächstes Experiment.
6. **Experimente:** Ab 5 Videos mit Daten wird das Beste genutzt; mit 25 % Wahrscheinlichkeit wird per Thompson Sampling
   gezielt eine unsichere Variante getestet (Theme, Länge, Tempo, Musik, Hook-Stil). Jede Produktion liest das Playbook.

## 5. Automatisierung mit n8n

`workflows/n8n/` enthält drei importierbare Workflows (n8n → *Import from File*), alle zunächst inaktiv:

| Workflow | Ablauf |
|---|---|
| `01_daily_trends_to_videos.json` | täglich 07:30: Trends → Claude Code (`claude -p`, script-writer) schreibt 2 Skripte → `fcm queue` → Bericht |
| `02_weekly_learning.json` | montags 08:10: CSVs aus `data/metrics_import/` importieren → lernen → Dashboard |
| `03_webhook_idea_to_video.json` | POST `{"idee": "…"}` an `/webhook/fcm-idee` → Skript → Video (Eingabe wird gefiltert) |

Start: `cd workflows/n8n && docker compose up -d` → http://localhost:5678 (nur lokal erreichbar). Das Image enthält
Python, FFmpeg und Claude Code. Einmalig anmelden: `docker compose exec n8n claude` (nutzt dein Claude-Abo; mit
API-Key fallen API-Kosten an). Ohne Docker: `npx n8n` auf demselben Rechner und in den Workflows den Pfad
`/data/repo/content_machine` durch deinen Projektpfad ersetzen.
Alternative ohne n8n (cron): `30 7 * * * cd /pfad/content_machine && python -m fcm queue`.

## 6. Qualität steigern (optional)

| Hebel | Wie | Kosten |
|---|---|---|
| Bessere Gratis-Stimme | `edge` (Standard, braucht Internet) oder `python tools/download_voice.py` (Thorsten high) | 0 € |
| Eigene Musik | lizenzfreie Tracks (z. B. YouTube Audio Library) nach `assets/music/curious_*.mp3`, `dark_*.mp3`, `upbeat_*.mp3` | 0 € |
| KI-Illustrationen | ComfyUI lokal starten, SDXL-Checkpoint laden, `config/comfyui_txt2img.json` anpassen | 0 € (eigene GPU) |
| Premium-Stimme | `ELEVENLABS_API_KEY` + `elevenlabs_voice_id` + `allow_paid_services: true` | kostenpflichtig |
| Skripte per API | `ANTHROPIC_API_KEY` + `allow_paid_services: true` | kostenpflichtig |

## 7. Getestet & bekannte Grenzen

Getestet: 22 automatische Tests (Parser aller Trend-Quellen mit echten Antwortformaten, Viralität, Skript-Validierung,
Offline-Skripte, Wortzeiten, SRT, alle 8 Layouts im Renderer, SEO, CSV-Import, Lernprozess findet einen eingebauten
Effekt, n8n-Workflow-Struktur) und zwei echte Ende-zu-Ende-Produktionen (Agenten-Skript und Offline-Fakten).

Grenzen:
- **Live-Trendabruf:** Die Parser sind mit echten Antwortformaten getestet. In der Entwicklungsumgebung war das Netz
  zu diesen Diensten gesperrt, der Live-Abruf ist dort also ungetestet. Fällt eine Quelle aus, läuft der Rest weiter.
- **TikTok:** Es gibt keine freie offizielle Trend- oder Analytics-API. Trends kommen per Datei aus dem
  Creative Center, Kennzahlen per CSV-Export.
- **ComfyUI- und YouTube-Analytics-Adapter:** ohne GPU bzw. OAuth-Konto nicht getestet.
- **Offline-Skripte:** solide Struktur, aber schlichte Bildschirm-Überschriften. Die beste Qualität kommt vom
  `script-writer`-Agenten.
- **Thorsten-low-Stimme:** 16 kHz und hörbar synthetisch. Für Veröffentlichungen `edge` oder die high-Stimme nutzen.
