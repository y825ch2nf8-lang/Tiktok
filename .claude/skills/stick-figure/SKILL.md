---
name: stick-figure
description: Cartoon-Erklärer mit Strichmännchen, Posen (Schulterzucken, Flüstern, Zeigen, Wut, Denken) und Comic-Sprechblasen für TikTok-Videos mit Remotion. Use when eine Frage, ein Dilemma, ein Gespräch oder eine Reaktion einfach und witzig illustriert werden soll.
---

# stick-figure – Strichmännchen & Sprechblasen

Bausteine (`motion/src/kit/StickFigure.tsx`):
- `StickFigure` (SVG): `from`/`to`-Pose mit weichem Wechsel ab `at`, `face` (neutral/angry/sly/sad), `color`, `flip`, `enter` (Feder-Auftritt), leichtes Atmen.
  Posen: stand, shrug, point, whisper, angry, think.
- `SpeechBubble` (HTML): Pop-Auftritt, `tail` links/rechts, `shout` für Wackeln und eckige Blase.

Regeln:
1. Zwei Figuren = zwei Positionen eines Dilemmas (z. B. „GLÜCK?“ vs. „INSIDER-WISSEN?“), Farben unterscheiden die Seiten.
2. Eine Blase pro gesprochenem Satz, Text max. 4 Wörter, Versalien.
3. Eigener schlichter Stil – keine Figuren anderer Creator/Marken nachbauen.

## Grundlagen (gilt für alle Motion-Skills)

- Projekt: `content_machine/motion/` (Remotion 4, React). Bausteine in `motion/src/kit/`, Beispiel-Folge `motion/src/TunnelEpisode.tsx`.
- Timing **nie schätzen**: Wort-Zeitstempel aus den Takes holen (siehe `motion/timeline_tunnel_full.json`, erzeugt mit `fcm.story.produce.load_take` und denselben `take_tempo`/`take_max_pause`/`pause`/`gap`/`hold` wie die Story). Jede Animation startet auf einem Wort.
- Ton: fertige Folge aus `python -m fcm story` nehmen (Stimme+SFX+Musik), Zusatz-SFX mit `sfx_audio()` drauflegen, Limiter auf −1 dBTP.
- Rendern: `cd content_machine/motion && npx remotion render src/index.ts <Composition> out.mp4 --browser-executable=/opt/pw-browsers/chromium --crf=18`. Standbilder zum Prüfen: `npx remotion still … --frame=N --scale=0.33`.
- Sicherheitszonen 1080×1920: Inhalt zwischen y 230 und 1640, x 70–1010; rechts ab x 920 unterhalb y 920 nichts Wichtiges (TikTok-Buttons). Untertitel bei y 1680.
- Danach: Ordner mit mp4 + cover.jpg + caption.txt anlegen und `python -m fcm qa <ordner>` laufen lassen. Nichts veröffentlichen.
- Prinzipien: schnell rein, weich raus (`easeOut`, Federn mit leichtem Überschwingen), ein Fokus pro Moment, Treffer = Flash 2–3 Frames + Shake, Farben pro Bedeutung (Cyan = Info, Orange = Täter/Bewegung, Rot = Schaden/Alarm, Gold = Geld).
- Fakten-Storys: nur Zahlen zeigen, die im geprüften Skript stehen. Keine erfundenen Genauigkeiten (z. B. „fast 300“ nicht als exakte Zahl beschriften).
