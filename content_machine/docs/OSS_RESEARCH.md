# Open-Source-Recherche (Stand: 11.12.2026)

Methode: GitHub-Suche (Sterne, letzter Push, Lizenz, archiviert?) + PyPI-Prüfung (aktuelle Version,
Python-Version, Upload-Datum) + eigener Installations-/Funktionstest in einer Linux-Umgebung.
Neu ausführen: `python tools/oss_scout.py`.

> Hinweis: Einige 2026 entstandene Repos haben ungewöhnlich hohe Sternzahlen in sehr kurzer Zeit
> (z. B. VoiceStudio, OpenMontage, hyperframes). Sterne sind kein Qualitätsbeweis – diese Projekte sind
> hier als „beobachten“ markiert, nicht als Abhängigkeit eingebaut.

## Entscheidung: was die Content Machine nutzt

| Bereich | Gewählt | Warum | Lizenz | Getestet |
|---|---|---|---|---|
| TTS (Standard) | [rany2/edge-tts](https://github.com/rany2/edge-tts) (12,8k ★, Push 12/2026, PyPI 7.4.2) | Gratis Microsoft-Neural-Stimmen (de-DE-Conrad/Katja), exakte Wort-Zeitstempel, kein Key | LGPL-3.0 / GPL-3.0 gemischt (GitHub: NOASSERTION) | Installation ✔, Dienst hier gesperrt → automatischer Fallback ✔ |
| TTS (offline) | [OHF-Voice/piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) (`piper-tts` 1.9.0) + Stimme Thorsten (CC0) | Schnell (CPU, ~0,1 s/Satz), offline, deutsche Stimmen | GPL-3.0 (Paket), Stimme CC0 | ✔ Voiceover aller Testvideos |
| TTS (Premium) | ElevenLabs-API | Beste Qualität, Zeichen-Zeitstempel | kostenpflichtig → nur mit `allow_paid_services` | – (nicht ohne Zustimmung) |
| Bilder | eigener prozeduraler Generator + Adapter für [ComfyUI](https://github.com/comfyanonymous/ComfyUI) | Offline/gratis; ComfyUI = lokales SDXL/Flux auf eigener GPU | GPL-3.0 (ComfyUI, separater Prozess) | prozedural ✔, ComfyUI-Adapter ohne GPU nicht testbar |
| Animation/Schnitt | eigener Renderer (Pillow + NumPy) → FFmpeg (libx264) | Volle Kontrolle über Layouts/Untertitel, parallel, keine schwere Abhängigkeit | Pillow HPND, NumPy BSD, FFmpeg LGPL/GPL | ✔ |
| Soundeffekte | [Leonxlnx/earshot](https://github.com/Leonxlnx/earshot) (6,9k ★, Push 11/2026) | Realistische SFX aus Text-Katalog (922 Designs, viele aus gemeinfreien Aufnahmen gelernt), CPU-only, kein Modell, kein Download beim Rendern; Sounds frei nutzbar. Fallback: eigener Synthesizer | MIT | ✔ Testvideo, Spitzen-/Pegelabgleich per Test |
| Musik | eigener Synthesizer (NumPy) + eigene Dateien in `assets/music/` | Keine Lizenzrisiken | – | ✔ |
| (geprüft, nicht eingebaut) | RealSFX (clipwing.pro), Openverse-API | RealSFX nicht auf GitHub, Lizenz/Kosten nicht prüfbar; beide Hosts hier gesperrt. Framegenaue Platzierung macht der eigene Renderer bereits | – | – |
| Automatisierung | [n8n](https://github.com/n8n-io/n8n) (213k ★, Push 12/2026) | Visuelle Workflows, Cron, Webhooks, selbst gehostet | Sustainable Use License (fair-code) | JSON-Struktur ✔ (n8n selbst hier nicht gestartet) |
| Trends | Google-Trends-RSS, YouTube Data API v3, Wikimedia-Pageviews, Reddit-JSON, HN-Algolia | offizielle/öffentliche Endpunkte, kostenlos | – | Parser ✔ (Fixtures); Live-Abruf hier durch Netzwerk-Policy blockiert |

## Bewertete Alternativen

### Komplette Shorts-Pipelines (Referenz/Ideen, nicht eingebaut)
| Repo | ★ | Lizenz | Push | Bewertung |
|---|---|---|---|---|
| harry0703/MoneyPrinterTurbo | 148.724 | MIT | 12/2026 | Sehr aktiv, Stock-Video-basiert (Pexels), WebUI. Gute Referenz für Materialbeschaffung; Stil = Stock-Footage, nicht Motion-Graphics |
| FujiwaraChoki/MoneyPrinterV2 | 32.701 | **AGPL-3.0** | 09/2026 | Enthält Upload-Bots → widerspricht „nichts automatisch veröffentlichen“; AGPL |
| FujiwaraChoki/MoneyPrinter | 14.305 | MIT | 03/2026 | MoviePy-basiert, einfach, wenig Kontrolle |
| RayVentura/ShortGPT | 8.259 | MIT | 02/2025 | Seit fast 2 Jahren kaum gepflegt |
| rushindrasinha/youtube-shorts-pipeline | 2.446 | MIT | 06/2026 | News→Skript→Visuals; Ideengeber für Trend-Anbindung |
| OpenMontageInc/OpenMontage | 86.874 | **AGPL-3.0** | 12/2026 | Agentisch, sehr jung (03/2026) – beobachten |

### Text-to-Speech
| Repo | ★ | Lizenz | Push | Bewertung |
|---|---|---|---|---|
| resemble-ai/chatterbox | 28.650 | MIT | 11/2026 | Sehr gute Qualität + Voice-Cloning, braucht GPU; Kandidat für Stufe 2 |
| SWivid/F5-TTS | 15.747 | MIT (Code) | 12/2026 | Zero-Shot-Cloning; Modellgewichte teils CC-BY-NC → kommerziell prüfen |
| fishaudio/fish-speech | 34.108 | eigene Lizenz | 12/2026 | Stark, Lizenz für kommerzielle Nutzung prüfen |
| hexgrad/kokoro / thewh1teagle/kokoro-onnx | 10.727 / 2.966 | Apache / MIT | 08/2025 / 09/2026 | Hervorragend für EN, **kein offizielles Deutsch** (Community-Finetunes: semidark/kikiri-tts) |
| marselnenaj/tiny-voca-de | 110 | Apache-2.0 | 12/2026 | Neu, kleines deutsches Modell – beobachten |
| rhasspy/piper | 11.346 | MIT | **archiviert** | Nachfolger ist OHF-Voice/piper1-gpl |
| coqui-ai/TTS | 46.337 | MPL-2.0 | 08/2024 | Firma eingestellt; Fork idiap/coqui-ai-TTS |
| debpalash/VoiceStudio | 125.685 | AGPL-3.0 | 12/2026 | Repo von 04/2026 mit auffällig vielen Sternen – nicht verifiziert |

### Untertitel / Wort-Timing (Stufe 2: Forced Alignment)
| Repo | ★ | Lizenz | Bewertung |
|---|---|---|---|
| SYSTRAN/faster-whisper | 27.412 | MIT | Schnell auf CPU, Wort-Zeitstempel; Modelle von Hugging Face |
| m-bain/whisperX | 26.653 | BSD-2 | Präzisestes Wort-Alignment (wav2vec2) |
| linto-ai/whisper-timestamped | 2.866 | **AGPL-3.0** | Lizenz ungünstig |

Aktuell nicht nötig: edge/ElevenLabs liefern exakte Zeiten, Piper wird satzweise synthetisiert und per Phonem-Länge verteilt.

### Animation / programmatisches Video
| Repo | ★ | Lizenz | Bewertung |
|---|---|---|---|
| remotion-dev/remotion | 78.851 | eigene (Firmenlizenz ab 4 Mitarbeitern kostenpflichtig) | React-Videos, top Qualität; Node-Stack, Lizenz beachten |
| ManimCommunity/manim | 43.853 | MIT | Mathe-/Erklär-Animationen; schwer (LaTeX/Cairo); Option für Wissenschafts-Nische |
| Zulko/moviepy | 15.292 | MIT | Bequem, aber langsam bei Frame-Effekten |
| nexu-io/html-video, heygen-com/hyperframes | 5.015 / 98.396 | Apache-2.0 | HTML→Video für Agenten; jung, beobachten |

### KI-Video / Bild
| Repo | ★ | Lizenz | Bewertung |
|---|---|---|---|
| comfyanonymous/ComfyUI | – | GPL-3.0 | De-facto-Standard für lokale Bild/Video-Workflows → Adapter eingebaut |
| Lightricks/LTX-Video | 11.663 | Apache-2.0 (Code) | Schnelles Text/Bild→Video, braucht starke GPU |
| Wan-Video/Wan2.1 | 17.612 | Apache-2.0 | Sehr gute Qualität, 14B-Modelle → GPU ≥ 24 GB |

### Trend-Daten
| Repo | ★ | Lizenz | Bewertung |
|---|---|---|---|
| GeneralMills/pytrends | 3.729 | Apache | **archiviert**, bricht oft → stattdessen offizieller Trends-RSS |
| davidteather/TikTok-Api | 6.789 | MIT | Inoffiziell, braucht Browser-Automation, verstößt gegen TikTok-AGB → nicht eingebaut |
| yt-dlp/yt-dlp | 214.516 | Unlicense | Metadaten-Abruf möglich; für Trends reicht die YouTube Data API |

## Roadmap (Stufe 2)
1. ComfyUI + SDXL/Flux auf eigener GPU für echte Illustrationen pro Szene (Adapter vorhanden).
2. Chatterbox/F5-TTS mit eigener Kanalstimme (Voice-Cloning nur mit eigener Stimme/Einwilligung).
3. faster-whisper als Qualitätskontrolle: Voiceover transkribieren und mit dem Skript vergleichen.
4. LTX-Video für kurze B-Roll-Clips in Hook-Szenen.
