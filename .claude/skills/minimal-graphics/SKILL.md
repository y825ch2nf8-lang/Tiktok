---
name: minimal-graphics
description: Ideen erklärt mit Formen, Punkten, Linien und sauberer 2D-Animation (Querschnitte, Punkteraster, Risse, Stempel, Kinetic Type) für TikTok-Erklärvideos mit Remotion. Use when ein Ablauf, eine Menge, ein Aufbau oder ein Ort schematisch erklärt werden soll.
---

# minimal-graphics – Formen statt Worte

Bausteine:
- `kit/Minimal.tsx`: `DotGrid` (z. B. 40×40 = 1.600 Fächer, Welle beim Erscheinen; `hlCount` Punkte färben sich nacheinander rot), `DrawPath` (Linie zeichnet sich), `Cracks` (Risse beim Durchbruch).
- `kit/core.tsx`: `Panel` (dunkles Glas-Panel), `Slam` (Wort knallt rein), `Stamp` (Stempel), `TypeLine` (Schreibmaschine), `Plate` (3D-Kulisse als Hintergrund), `shake`.
- Querschnitt-Beispiel: `Schematic` in `motion/src/TunnelTest.tsx` (Tiefgarage, Bank, Tresor, Tunnel zeichnet sich, Maßband zählt mit).

Regeln:
1. Mengen als Punkte zeigen, nicht als Zahl allein – das Auge versteht „so viele“ sofort.
2. Schema im Bauplan-Look: Cyan-Linien auf dunklem Raster, nur 3–5 beschriftete Elemente, Beschriftung in Mono-Schrift.
3. Bewegung erzählt: was wächst/sich zeichnet, ist die Handlung (Tunnel, Riss, Rotfärbung).
4. Panel bleibt über zwei Sätze stehen, wenn die Idee weitergeht (Kontinuität statt Schnitt).

## Grundlagen (gilt für alle Motion-Skills)

- Projekt: `content_machine/motion/` (Remotion 4, React). Bausteine in `motion/src/kit/`, Beispiel-Folge `motion/src/TunnelEpisode.tsx`.
- Timing **nie schätzen**: Wort-Zeitstempel aus den Takes holen (siehe `motion/timeline_tunnel_full.json`, erzeugt mit `fcm.story.produce.load_take` und denselben `take_tempo`/`take_max_pause`/`pause`/`gap`/`hold` wie die Story). Jede Animation startet auf einem Wort.
- Ton: fertige Folge aus `python -m fcm story` nehmen (Stimme+SFX+Musik), Zusatz-SFX mit `sfx_audio()` drauflegen, Limiter auf −1 dBTP.
- Rendern: `cd content_machine/motion && npx remotion render src/index.ts <Composition> out.mp4 --browser-executable=/opt/pw-browsers/chromium --crf=18`. Standbilder zum Prüfen: `npx remotion still … --frame=N --scale=0.33`.
- Sicherheitszonen 1080×1920: Inhalt zwischen y 230 und 1640, x 70–1010; rechts ab x 920 unterhalb y 920 nichts Wichtiges (TikTok-Buttons). Untertitel bei y 1680.
- Danach: Ordner mit mp4 + cover.jpg + caption.txt anlegen und `python -m fcm qa <ordner>` laufen lassen. Nichts veröffentlichen.
- Prinzipien: schnell rein, weich raus (`easeOut`, Federn mit leichtem Überschwingen), ein Fokus pro Moment, Treffer = Flash 2–3 Frames + Shake, Farben pro Bedeutung (Cyan = Info, Orange = Täter/Bewegung, Rot = Schaden/Alarm, Gold = Geld).
- Fakten-Storys: nur Zahlen zeigen, die im geprüften Skript stehen. Keine erfundenen Genauigkeiten (z. B. „fast 300“ nicht als exakte Zahl beschriften).
