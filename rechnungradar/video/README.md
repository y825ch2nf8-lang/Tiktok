# Pitch-Video

Film, Ton und Aufnahmen für das Pitch-Video von RechnungRadar AI. Der Ablauf steht in [STORYBOARD.md](STORYBOARD.md).

## Fertige Dateien

| Datei in `fertig/` | Wofür |
|---|---|
| `rechnungradar-pitch-quer.mp4` | 16:9 in 4K, mit Sprecher |
| `rechnungradar-pitch-hochkant.mp4` | 9:16 in 4K, mit Sprecher |
| `rechnungradar-pitch-quer-ohne-stimme.mp4` | 16:9, Musik und Untertitel |
| `rechnungradar-pitch-hochkant-ohne-stimme.mp4` | 9:16, Musik und Untertitel |
| `untertitel.srt` | alle Sätze als Untertiteldatei, zum Beispiel für YouTube |

## Lizenzen, bitte vor dem Veröffentlichen lesen

- **Stimme:** mit ElevenLabs im kostenlosen Tarif erzeugt („Theo Teacher – Clear & Trustworthy“, Modell Eleven v4). Dieser Tarif erlaubt keine geschäftliche Nutzung. Für Werbung entweder die Fassung ohne Stimme nehmen oder mit einem bezahlten Tarif den Sprechertext neu erzeugen und einsetzen (siehe unten).
- **Musik und Klänge:** eigenes Stück aus `ton/musik.py` und `ton/klaenge.py`. Klavier, Harfe und Gitarre kommen aus der Klangbibliothek MuseScore General (MIT-Lizenz). Frei nutzbar.
- **Schrift:** Sofia Sans (SIL Open Font License).
- **Remotion:** kostenlos für Einzelpersonen und Firmen mit bis zu drei Personen, auch geschäftlich. Größere Firmen brauchen eine Lizenz, siehe https://www.remotion.dev/license.

## Neu rendern

Gebraucht werden Node 22.18 oder neuer, ffmpeg und die Pakete aus `npm install`.

```bash
cd rechnungradar/video
npm install
npm run entwurf      # kleine, schnelle Fassung zum Ansehen (rund anderthalb Minuten auf vier Kernen)
npm run film         # beide Formate in 4K, rund eine halbe Stunde auf vier Kernen
npm run fertig       # Bild und Ton verbinden, Ergebnis in fertig/
```

Einzelbilder zum Prüfen: `npm run bilder -- quer 12,30.5,59.4 --breite=640` legt einen Bogen in `out/` ab. Mit `npm run studio` öffnet sich der Film im Browser zum Durchblättern.

## Etwas ändern

- **Texte, Zeiten, Untertitel:** `src/film.ts`. Dort steht jeder Satz mit seinem Beginn im Film. Bild, Untertitel und Klänge lesen dieselbe Tabelle.
- **Eigene Webadresse auf der Schlusskarte:** `KONTAKT` in `src/szenen/6-Schluss.tsx`. Solange der Wert leer ist, erscheint nichts.
- **Farben und Bewegungen:** `src/marke.ts`.
- **Szenen:** `src/szenen/`, eine Datei je Abschnitt.

### Neue Stimme einsetzen

1. Sprechertext aus dem Storyboard in einem Stück sprechen lassen und als `ton/sprecher.mp3` speichern.
2. In `src/film.ts` bei jedem Satz `von` und `bis` auf die Sekunden in der neuen Datei setzen, ebenso die Zeiten der Teilsätze und Wörter.
3. `npm run ton`, danach `npm run film` und `npm run fertig`.

### Ton neu berechnen

`npm run ton` braucht zusätzlich Python 3 mit `numpy`, `scipy`, `soundfile` und `mido`, außerdem FluidSynth und die Klangbibliothek MuseScore General (unter Debian und Ubuntu: `apt install fluidsynth musescore-general-soundfont`). Der Pfad lässt sich mit `KLAVIER=/pfad/zur/datei.sf3` angeben. Wer nur am Bild arbeitet, braucht das nicht: Die fertigen Mischungen liegen als `ton/mit-stimme.m4a` und `ton/ohne-stimme.m4a` bei.

### App neu aufnehmen

Nach Änderungen an der Oberfläche im App-Ordner `npm run build && npm start -- -p 3100` starten und hier `npm run aufnahme` ausführen. Das Skript klickt den ganzen Ablauf in der echten App durch und legt Film und Lage aller Knöpfe in `public/aufnahmen/` ab. Klickpunkte und Rahmen im Film richten sich danach.
