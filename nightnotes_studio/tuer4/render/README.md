# TÜR 4 · Part 1: Code-Render-Projekt

Prozedurale 3D-Animation mit three.js. Gerendert wird Frame für Frame in headless Chromium (Playwright), geschnitten und abgemischt mit FFmpeg. Alles ist deterministisch: `renderAt(t)` zeichnet exakt den Frame zur Zeit t.

| Datei | Zweck |
|---|---|
| `scene.html` / `scene.js` | 3D-Welt (Treppenhaus, Flur mit Tür 4, Küche, Zimmer, Wohnzimmer), Figuren (Malte, DU-POV-Hände, DU 3rd-Person), Kamera, Licht, Partikel, Overlays (Titelkarte, Untertitel, Badges, Endkarte, Körnung) |
| `timeline.json` | Szenen- und Sprachzeiten, Wort-Timings, Lippen-Hüllkurven (aus `build_timeline.py`) |
| `build_timeline.py` | baut `timeline.json` aus den Stimmen |
| `make_voices.py` | (nicht genutzt) direkter API-Weg. Die Stimmen kamen über den ElevenLabs-Connector |
| `audio/voice/*.mp3` | ElevenLabs v4, Malte = „Lukas – Calm and Graceful“, Du = „Marius – Young Calm“ |
| `mix.py` | Sounddesign: Gitarre (Karplus-Strong), Klopfer trocken/mit Hall, Kühlschrank, Bass-Hits, Drone, Papier, Herzschlag, Riser, Ducking |
| `render.js` | Render-Treiber (`preview <t…>` oder `frames <start> <end>`) |

## Neu rendern
```bash
npm install            # three@0.170.0
pip install numpy scipy
# Stimmen: mp3 → getrimmte wav
for f in audio/voice/*_t1.mp3; do ffmpeg -y -i $f -af "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse" -ar 48000 -ac 1 ${f%.mp3}.wav; done
python3 build_timeline.py
python3 mix.py && ffmpeg -y -i audio/mix_raw.wav -af loudnorm=I=-14:TP=-1.5:LRA=11 -ar 48000 audio/mix.wav
mkdir -p frames out
node render.js frames 0 324 & node render.js frames 324 648 & node render.js frames 648 972 & wait   # ca. 1 s/Frame/Prozess
ffmpeg -y -framerate 30 -i frames/f%05d.jpg -i audio/mix.wav -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k -shortest out/Tuer4_Teil1.mp4
```
