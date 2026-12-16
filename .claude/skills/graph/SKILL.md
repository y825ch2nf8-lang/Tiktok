---
name: graph
description: Zahlen als Diagramm, das sich selbst aufbaut – Spielautomaten-Zähler, Hochzähler, Ring (Donut), Balkenvergleich – für TikTok-Erklär- und Fakten-Videos mit Remotion. Use when eine Zahl, ein Anteil, ein Vergleich oder eine Statistik im Video animiert gezeigt werden soll.
---

# graph – Zahlen, die sich selbst aufbauen

Bausteine (`motion/src/kit/Graph.tsx`):
- `SlotNumber` – Ziffern rollen wie ein Spielautomat und landen von links nach rechts (`value="10.000.000"`, `suffix="€"`, `suffixAt` = Wort „Euro“). Für Beträge und große Zahlen.
- `CountUp` – zählt ganzzahlig hoch (0 → 45). Für Meter, Jahre, Stückzahlen.
- `Donut` – Ring füllt sich bis `pct`, Prozentzahl zählt mit. Für **einen** Anteil („56 % vermietet“).
- `BarCompare` – Balken wachsen nacheinander. Für **Vergleiche** („56 % alle vs. 95 % aufgebrochene“). Der Kontrast-Balken bekommt Rot.

Regeln:
1. Ein Diagramm beantwortet genau eine Frage – als Überschrift darüber tippen (`TypeLine`), z. B. „WIE VOLL WAREN DIE FÄCHER?“.
2. Die Zahl landet auf dem Wort, an dem der Sprecher sie sagt; der Zähler startet 0,1–0,3 s vorher.
3. Auf die Pointe ein `Stamp` („VOLL!“) + Shake.
4. Maximal 2 Balken/Werte pro Bild auf dem Handy.

## Grundlagen (gilt für alle Motion-Skills)

- Projekt: `content_machine/motion/` (Remotion 4, React). Bausteine in `motion/src/kit/`, Beispiel-Folge `motion/src/TunnelEpisode.tsx`.
- Timing **nie schätzen**: Wort-Zeitstempel aus den Takes holen (siehe `motion/timeline_tunnel_full.json`, erzeugt mit `fcm.story.produce.load_take` und denselben `take_tempo`/`take_max_pause`/`pause`/`gap`/`hold` wie die Story). Jede Animation startet auf einem Wort.
- Ton: fertige Folge aus `python -m fcm story` nehmen (Stimme+SFX+Musik), Zusatz-SFX mit `sfx_audio()` drauflegen, Limiter auf −1 dBTP.
- Rendern: `cd content_machine/motion && npx remotion render src/index.ts <Composition> out.mp4 --browser-executable=/opt/pw-browsers/chromium --crf=18`. Standbilder zum Prüfen: `npx remotion still … --frame=N --scale=0.33`.
- Sicherheitszonen 1080×1920: Inhalt zwischen y 230 und 1640, x 70–1010; rechts ab x 920 unterhalb y 920 nichts Wichtiges (TikTok-Buttons). Untertitel bei y 1680.
- Danach: Ordner mit mp4 + cover.jpg + caption.txt anlegen und `python -m fcm qa <ordner>` laufen lassen. Nichts veröffentlichen.
- Prinzipien: schnell rein, weich raus (`easeOut`, Federn mit leichtem Überschwingen), ein Fokus pro Moment, Treffer = Flash 2–3 Frames + Shake, Farben pro Bedeutung (Cyan = Info, Orange = Täter/Bewegung, Rot = Schaden/Alarm, Gold = Geld).
- Fakten-Storys: nur Zahlen zeigen, die im geprüften Skript stehen. Keine erfundenen Genauigkeiten (z. B. „fast 300“ nicht als exakte Zahl beschriften).
