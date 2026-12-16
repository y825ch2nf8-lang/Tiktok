---
name: map-route
description: Gezeichnete Stadtkarte, auf der Pins fallen und sich eine Route zwischen zwei Orten zeichnet, mit Kamerafahrt/Zoom – für TikTok-Fakten- und True-Crime-Videos mit Remotion. Use when ein Ort, ein Weg oder eine Entfernung im Video gezeigt werden soll.
---

# map-route – Ort und Weg zeigen

Baustein: `motion/src/kit/MapRoute.tsx` → `MapRoute` mit
- `cams`: Kamera-Keyframes `{t, x, y, zoom}` in Weltkoordinaten (0–2000). Weit → Pin → Zoom auf den Block.
- `pins`: `{x, y, label, at}` – Pin fällt mit Feder, Ring-Puls, Beschriftung.
- `blocks`: Gebäude/Flächen mit Label (z. B. BANK, TIEFGARAGE).
- `route`: Punkte, Start/Ende-Zeit, `dash` für unterirdisch/geheim.
- `outline`: grober Umriss der Stadt (gestrichelt).

Wichtig:
- **Keine echten Kartendaten** (Kachel-Server sind in dieser Umgebung gesperrt, und Kartenlizenzen wären zu prüfen). Die Karte ist bewusst stilisiert; Lage nur grob richtig (z. B. Steglitz im Südwesten Berlins). Nicht als exakte Karte ausgeben.
- Pin auf das Wort mit dem Ortsnamen, Route auf das Wort mit dem Weg („Tiefgarage“).
- Pins ausblenden, wenn auf Gebäude-Ebene gezoomt wird, sonst überdecken sie die Blöcke.

## Grundlagen (gilt für alle Motion-Skills)

- Projekt: `content_machine/motion/` (Remotion 4, React). Bausteine in `motion/src/kit/`, Beispiel-Folge `motion/src/TunnelEpisode.tsx`.
- Timing **nie schätzen**: Wort-Zeitstempel aus den Takes holen (siehe `motion/timeline_tunnel_full.json`, erzeugt mit `fcm.story.produce.load_take` und denselben `take_tempo`/`take_max_pause`/`pause`/`gap`/`hold` wie die Story). Jede Animation startet auf einem Wort.
- Ton: fertige Folge aus `python -m fcm story` nehmen (Stimme+SFX+Musik), Zusatz-SFX mit `sfx_audio()` drauflegen, Limiter auf −1 dBTP.
- Rendern: `cd content_machine/motion && npx remotion render src/index.ts <Composition> out.mp4 --browser-executable=/opt/pw-browsers/chromium --crf=18`. Standbilder zum Prüfen: `npx remotion still … --frame=N --scale=0.33`.
- Sicherheitszonen 1080×1920: Inhalt zwischen y 230 und 1640, x 70–1010; rechts ab x 920 unterhalb y 920 nichts Wichtiges (TikTok-Buttons). Untertitel bei y 1680.
- Danach: Ordner mit mp4 + cover.jpg + caption.txt anlegen und `python -m fcm qa <ordner>` laufen lassen. Nichts veröffentlichen.
- Prinzipien: schnell rein, weich raus (`easeOut`, Federn mit leichtem Überschwingen), ein Fokus pro Moment, Treffer = Flash 2–3 Frames + Shake, Farben pro Bedeutung (Cyan = Info, Orange = Täter/Bewegung, Rot = Schaden/Alarm, Gold = Geld).
- Fakten-Storys: nur Zahlen zeigen, die im geprüften Skript stehen. Keine erfundenen Genauigkeiten (z. B. „fast 300“ nicht als exakte Zahl beschriften).
