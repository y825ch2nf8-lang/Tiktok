# POV-Story-Format (`python -m fcm story story.json`)

Comic-Storytime-Videos: POV-Kamera, mehrere Figuren mit eigener Stimme, Lippensync, Untertitel in Sprecherfarbe,
Soundeffekte (earshot), Hook-Titel mit „TEIL N“ und eine Umfrage am Ende („Was würdest du tun?“).
Beispiel: `examples/story_kasse.json`.

## Oberste Ebene
| Feld | Bedeutung |
|---|---|
| `title` | Hook, erscheint 3 s als Titelkarte, auch in `caption.txt` |
| `loop`, `comment_prompt` | Schleifen-Folge ohne Umfrage-Bild: letzte Zeile = Anfang der ersten (gleicher Take), die Kommentar-Frage landet in der Caption (und als angepinnter Kommentar). Story-Check bewertet das statt der Umfrage. |
| `title_y` | Höhe der Titelkarte als Anteil der Bildhöhe (Standard 0.17); tiefer setzen (z. B. 0.40), wenn sie im ersten Bild ein Gesicht verdeckt |
| `part` | Teil-Nummer (Chip „TEIL N“ + Caption) |
| `hashtags` | Liste für die Caption |
| `music` | `curious` / `dark` / `upbeat` (leise, unter der Stimme abgesenkt) |
| `ambience` | earshot-IDs für den Raumklang (Standard: `room_tone/quiet`, `fridge/hum`) |
| `music_file` | eigene Musik (z. B. `assets/scores/pfandportal_theme.mp3`, real-music-Skill) statt Synth; wird auf Videolänge gekürzt/geschleift |
| `music_stop_on_punch` | `true` = Musik setzt kurz vor Zeilen mit `punch` aus (Comedy-Timing) |
| `mix` | Pegel in dB unter der Stimme, gemessen (Skill editing-videos): `music_under` 20, `duck_db` 8, `sfx_under` 15, `amb_under` 30, `burp_under` 6 |
| `karaoke` | `false` schaltet die Wort-für-Wort-Untertitel ab (Standard: an) |
| `pov_look` | `skin`, `sleeve` der POV-Hand |
| `characters` | Figuren (siehe unten), genau eine mit `"pov": true` |
| `shots` | Szenen in Reihenfolge |
| `poll` | `question`, `a`, `b`, `or`, `cta`, optional `say` (wird gesprochen) |

## Figur
```json
"jana": {"name": "Jana", "color": "#FFD43B",
         "look": {"hair": "ponytail", "hair_color": "#8A4B2A", "top": "uniform", "top_color": "#D8413A",
                  "accent": "#F6C440", "name_tag": "JANA", "skin": "#F4C7A1"},
         "voice": {"edge": "de-DE-KatjaNeural", "pitch": 4.5, "tempo": 1.05}}
```
- `look.hair`: short, ponytail, long, bun, curly, bald, cap · `look.top`: tshirt, uniform, cardigan, shirt_tie, hoodie
- weitere: `pants`, `shoes`, `glasses` (round/square), `glasses_color`, `mustache`, `build` (0.8–1.2), `blush`
- `voice.edge`: Microsoft-Stimme (online, gratis; z. B. KatjaNeural, AmalaNeural, ConradNeural, KillianNeural,
  FlorianMultilingualNeural, SeraphinaMultilingualNeural), dazu `edge_rate`, `edge_pitch`.
  Ohne Internet: piper mit eigener Stimme pro Figur (`voice.piper_model`, Download: `python tools/download_voice.py --story`
  – Kerstin, Ramona, Eva K = Frauen; Thorsten, Karlsson = Männer) plus `pitch` (Halbtöne) und `tempo`.
- `color`: Untertitelfarbe der Figur

## Shot
| Feld | Bedeutung |
|---|---|
| `set` | `checkout` (Kasse, Display rechts), `aisle` (Gang, Perspektive), `display` (Display-Nahaufnahme) |
| `camera` | `push` (langsam ran), `pull`, `static`, `crash` (schneller Zoom-In) |
| `cast` | Figuren: an der Kasse `x`/`y`/`scale` (Standard passt), im Gang `X` (−1…1) und `z` (Tiefe, 0.7 = nah) bzw. `z_from`/`z_to` + `walk: true` (läuft auf dich zu); `expr` |
| `hand` | POV-Hand: `prop` = gum, bon (`data.lines`), phone (`data.label`), cash |
| `screen` | Display-Zustände `[{at, text, flash}]` (`\n` für Zeilen) |
| `lines` | `{who, text, emotion, expr: {figur: mimik}, punch, pause, gap, take, gain}` |
| `sfx` | `{id (earshot), at, line (relativ zu Zeile n), gain, shake, confetti}` |
| `min`, `hold` | Mindestdauer / Nachlauf in s |

Emotion der Stimme (`emotion`): neutral, calm, happy, excited, shocked, angry, sad, nervous, sly, whisper –
ändert Tempo, Tonhöhe, Lautstärke und Lebendigkeit der Betonung. Ohne Angabe: aus der Satzzeichensetzung („?!“ = shocked, „!“ = excited, „…“ = nervous).

**Fertige Takes statt TTS (z. B. ElevenLabs):** `take` = Pfad zur Audiodatei (relativ zur story.json oder zum
Projektordner). Liegt daneben `<take>.words.json` (`{"words": [[wort, start, ende], ...]}`), laufen die Untertitel
wortgenau mit; sonst werden die Wörter gleichmäßig verteilt. Untertitel zeigen immer `text` – Audio-Tags wie
`[whispers]` gehören nur in den Prompt. Gleiches für die Umfrage: `poll.take`. Beispiel:
`examples/story_kasse_elevenlabs.json` (Takes in `assets/voice_takes/story_kasse/`).
Stille am Anfang/Ende eines Takes wird automatisch abgeschnitten (ElevenLabs lässt ~0,1 s vorn und ~0,3 s hinten
frei). `take_tempo` (oben, z. B. `1.07`) bzw. `tempo` pro Zeile strafft die Takes tonhöhenneutral (rubberband) –
gut, wenn die Folge sonst über 55 s läuft. Mehr als ~1,10 klingt gehetzt. `take_max_pause` (oben, z. B. `0.18`)
kürzt lange Sprechpausen INNERHALB eines Takes auf diese Länge (Erzählstimmen machen gern 0,5 s Pause nach „…“).
Bringt meist nur 1–2 s; wenn eine Folge deutlich zu lang ist, Füllsätze streichen und `pause`/`gap`/`hold` straffen.

Mimik: neutral, happy, shocked, angry, sad, sly, worried. Mund bewegt sich automatisch zur Stimme, Blinzeln automatisch.

## Ausgabe
`output/story_<datum>_<titel>/`: Video (1080×1920, 30 fps, -14 LUFS), `cover.jpg`, `caption.txt`, `story.json`, `info.json`.
Nichts wird veröffentlicht. Tipp: In TikTok eine Playlist/Serie anlegen, damit „Teil 2“ verlinkt ist, und KI-Inhalte kennzeichnen.

## Stil E – „Stell dir vor“-Erzählformat (Story-Illustration)

Vorbild ist das Format großer Cartoon-Storytime-Kanäle: **eine Erzählstimme in der Du-Form**, alle 2–5 s eine neue
Einstellung, Gebote/Einsätze steigen sichtbar, ein Rätsel bleibt offen, am Ende A/B-Frage. Wir übernehmen nur die
Mechanik – Figuren, Kulissen und Tracker sind eigenes Design (`fcm/story/figstyle.py`, Vorschau:
`python3 tools/figure_styles.py --only E`). Beispiel: `examples/story_pfandbon_teil1.json`.

| Feld | Bedeutung |
|---|---|
| `"style": "E"` | Figuren/Kulissen im Illustrations-Stil (skia) statt Comic-Stil |
| `"format": "narrator"` | story-check bewertet als Erzählformat (8–17 Shots, 60–78 s, Titel mit „du/dir/dein“) |
| `characters.<id>.narrator` | Erzähler: spricht alle Zeilen, ist nie im Bild |
| `characters.<id>.figure` | Look wie in `figstyle.CHARS`: `skin, hair (short/slick/hat/bald/wild/beanie/ponytail/bun), hair_c, hat_c, iris, top (vest/suit/shirt_tie/hoodie/coat/uniform/cardigan), top_c, top2, pants_c, shoe_c, mustache, beard, glasses, skirt, tag, back_text` |
| `tracker` | Kassenbon-Tracker oben links: `{"x","y","w","clock_start" (s),"clock_rate","label","head"}` |
| Zeile `bid` | neuer Tracker-Stand ab dieser Zeile: `{"amount": "40.000 €", "add": "DEN EINKAUFSWAGEN"}` (Pop + Zeile auf dem Bon) |
| Zeile `lip` | Figur, deren Mund sich bewegt, während der Erzähler sie zitiert |
| Zeile `keywords` | Wörter, die im Untertitel gelb leuchten (Beträge, Namen) |
| Zeile `change` | ab dieser Zeile Figur ändern: `{"fremder": {"pose": {"r": "offer"}, "prop": "cash"}}` |
| Shot `tracker: false` | Tracker in dieser Einstellung ausblenden (z. B. Bon-Großaufnahme) |

**Kulissen:** `parking` (`kind` dusk/day/night, `bike` [x, y, k], `bus`, `crowd` n, `seed`), `street`, `bon`
(`glow`, `flipped`: Rückseite mit „?“).
**Cast:** `x`, `y` (Fußlinie), `scale` (≈1,2 total · 1,8–2,0 halbnah · 3,0 Großaufnahme mit `y`≈2950–3100),
`back` (Rückansicht, z. B. „Du“ über die Schulter), `walk`/`run` mit `x_from` (läuft ins Bild), `pose`
`{"l"/"r": down/hold/offer/point/wave/flex/up/cheek/hips}`, `prop` (bon/cash/case/flask/keys), `expr`.
Einstellungsgrößen abwechseln: total → Großaufnahme → über die Schulter → Insert (Bon).

## Stil R – Klötzchen-3D

Eigener 3D-Spielzeug-Look: Würfel-Köpfe, Klötzchen-Körper, weiches Licht – gerendert mit **Blender** (Cycles,
CPU), Gesicht (Augen, Brauen, Mund, Schnurrbart, Brille) als 2D-Aufdruck auf der Kopf-Vorderseite, damit Mimik,
Lippen und Blinzeln wie gewohnt in Echtzeit laufen. Kein Nachbau einer fremden Spielfigur oder Marke: keine
fremden Avatare, Logos oder Plattform-Hashtags (#roblox o. Ä. wäre irreführend).

| Feld | Bedeutung |
|---|---|
| `"style": "R"` | Figuren/Kulissen im Klötzchen-3D-Look (`fcm/story/blocky.py`, Blender-Skript `fcm/story/blocky_blender.py`) |
| `characters.<id>.figure` | wie Stil E: `skin, hair (short/bald/ponytail/bun/hat/beanie/slick/wild), hair_c, hat_c, top (hoodie/uniform/cardigan/coat/suit/shirt_tie/vest), top_c, top2, pants_c, shoe_c, tag, scarf, mustache, mustache_c, glasses, old` |
| Kulissen | `street` (Wohnstraße mit Häusern, Zaun, Klötzchen-Bäumen/-Wolken; `seed`, `cam_x`, `lens`), `busstop` (Bus an der Haltestelle) |
| Traum-Kulissen | `traumstrasse` = Wohnstraße mit Riesenwecker am Himmel (`uhr` "7:00", `klingelt`, `klingelt_ab` = Sekunde im Shot, ab der er klingelt, `blick: "wecker"` = Tele-Blick hoch auf den Wecker, `decke: true` = Auflösung von oben: Stadt auf der Bettdecke, Wecker auf dem Nachttisch); `traumbett` = Bett auf dem Gehweg, darin schläft die Figur `schlaefer` (Standard `ich`, Augen zu, Zs), Nachttisch-Wecker (`uhr`, `klingelt`, `hand` = Arm drückt die Schlummertaste) |
| Cast | wie Stil E (`x`, `y`, `scale`, `back`, `walk`, `pose` down/wave/point/hold/cheek, `prop: "case"` = Paket) |

Blender: `apt-get install blender`. Renders werden in `assets/blocky_cache/` zwischengespeichert (eine Figur ≈
20–30 s pro Pose, eine Kulisse ≈ 1 min) und nur neu erzeugt, wenn Look oder Pose neu sind.
