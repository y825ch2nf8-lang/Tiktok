---
name: breakdown
description: Objekt dreht sich in 3D und zerlegt sich in seine Teile (Explosionsansicht aus Blender), jedes Teil wird beschriftet – für TikTok-Erklärvideos mit Remotion. Use when gezeigt werden soll, woraus etwas besteht oder was darin war (Schließfach, Tresor, Gerät).
---

# breakdown – Explosionsansicht

Ablauf:
1. Blender-Szene schreiben nach Vorbild `motion/blender/breakdown_fach.py` (Teile als Gruppen, Explosions-Keyframes, Kamerafahrt, transparenter Hintergrund). Sie schreibt `parts.json` mit der Bildschirmposition jedes Teils pro Frame.
   `blender -b --factory-startup -P motion/blender/<datei>.py -- <out> <frames> <res> <samples>` (z. B. 48 800 28 ≈ 1 min/12 Frames auf CPU).
2. Entrauschen mit OpenCV (`fastNlMeansDenoisingColored` + Bilateral, Alpha behalten) und nach `motion/public/<ordner>/` kopieren (der Blender-Build hat kein OIDN).
3. In Remotion `Breakdown` aus `kit/Breakdown.tsx`: spielt die PNG-Folge über `dur` Sekunden, `labels` kleben per `parts.json` an den Teilen (Linie + Kasten).

Regeln:
- Erst kurz zusammen zeigen, dann auseinander (Ease-out), Beschriftungen erscheinen nacheinander auf den passenden Wörtern.
- Die Pointe-Beschriftung rot („KASSETTE: LEER“).
- Beschriftungen innerhalb x 70–1010 halten (`dx`/`dy` anpassen) – im Standbild prüfen.
- Nur eigene Modelle; keine echten Produkte/Marken nachbauen.

## Grundlagen (gilt für alle Motion-Skills)

- Projekt: `content_machine/motion/` (Remotion 4, React). Bausteine in `motion/src/kit/`, Beispiel-Folge `motion/src/TunnelEpisode.tsx`.
- Timing **nie schätzen**: Wort-Zeitstempel aus den Takes holen (siehe `motion/timeline_tunnel_full.json`, erzeugt mit `fcm.story.produce.load_take` und denselben `take_tempo`/`take_max_pause`/`pause`/`gap`/`hold` wie die Story). Jede Animation startet auf einem Wort.
- Ton: fertige Folge aus `python -m fcm story` nehmen (Stimme+SFX+Musik), Zusatz-SFX mit `sfx_audio()` drauflegen, Limiter auf −1 dBTP.
- Rendern: `cd content_machine/motion && npx remotion render src/index.ts <Composition> out.mp4 --browser-executable=/opt/pw-browsers/chromium --crf=18`. Standbilder zum Prüfen: `npx remotion still … --frame=N --scale=0.33`.
- Sicherheitszonen 1080×1920: Inhalt zwischen y 230 und 1640, x 70–1010; rechts ab x 920 unterhalb y 920 nichts Wichtiges (TikTok-Buttons). Untertitel bei y 1680.
- Danach: Ordner mit mp4 + cover.jpg + caption.txt anlegen und `python -m fcm qa <ordner>` laufen lassen. Nichts veröffentlichen.
- Prinzipien: schnell rein, weich raus (`easeOut`, Federn mit leichtem Überschwingen), ein Fokus pro Moment, Treffer = Flash 2–3 Frames + Shake, Farben pro Bedeutung (Cyan = Info, Orange = Täter/Bewegung, Rot = Schaden/Alarm, Gold = Geld).
- Fakten-Storys: nur Zahlen zeigen, die im geprüften Skript stehen. Keine erfundenen Genauigkeiten (z. B. „fast 300“ nicht als exakte Zahl beschriften).
