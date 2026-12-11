# Nightnotes – Wissen zum Wallpaper-Account (@night.notes3)

> Importiert am 11.12.2026 aus dem Claude-Skill **nightnotes-wallpapers** (Quelle der Wahrheit). In Claude Code: „Nutze den Skill nightnotes-wallpapers und mach Night 2“. Nach jeder Runde neue Stile/Sprüche im Skill **und** hier ergänzen.

## Nightnotes Wallpaper-Runde

> Werkzeuge: `nightnotes/lib/` (photo.py Fotolook, mockup.py Vorschau/Hook/Ende/TikTok-Sim/Kontaktbogen). Agenten: `.claude/agents/nightnotes-*.md`. Letzte Runde: `nightnotes/night2/` (`python -m nightnotes.night2.build`).

Für den TikTok-Account **Nightnotes (@night.notes3)**. Ziel: Wallpaper, die man sofort speichern will und auf die einen fremde Leute ansprechen, wenn das Handy auf dem Tisch liegt.

## Was eine Runde enthält

1. **10 Wallpaper**, jedes in einem **neuen Stil** (nie wiederholen, siehe Liste unten)
2. **10 Handy-Vorschauen** (Lock Screen + Home Screen nebeneinander, "NIGHTNOTES" oben)
3. **1 Hook-Slide** wie bei wallvibes4k: ein dunkles, cleanes Wallpaper der Runde mit großem weißem Text "4K / WALLPAPER", Pfeil darunter und "Night". Danach kommt dasselbe Wallpaper mit Spruch, dann seine Vorschau
4. **Copy-Paste-Caption** mit 3 Hashtags

Nicht vorher nachfragen – direkt bauen. Antwort kurz halten, keine langen Erklärungen.

## Regeln für jedes Wallpaper

- **Format:** echtes 4K hochkant, 2160×3840, als JPG (Qualität 94) ausliefern
- **Fotolook statt KI-/Render-Look:** Wallpaper sollen aussehen wie echte Nachtfotos, die ein Mensch gemacht hat (Vorlage: wallvibes4k). Dunkel, clean, ein Motiv, natürliches Licht. Technik: in linearem Licht rechnen, Lichthof/Bloom, Filmkurve, leichte Farbsäume am Rand, Vignette, Sensor-Körnung, minimale Unschärfe (photo.py: finish()). Gut machbar: Himmel, Sterne, Mond, Wolken, Wasser-Spiegelungen, Nebel, Silhouetten (Palmen, Tannen, Berge), Stadtlichter, Langzeitbelichtung. Nicht machbar ohne KI-Generator: Tiere, Autos, Menschen in Nahaufnahme
- **Motivierender Spruch** im Stil von "Never forget what you promised yourself that night" – immer **selbst geschrieben**, kurz (max. ~8 Wörter), nie Songtexte oder bekannte Zitate kopieren
- **Gesprächsstarter:** jedes Bild braucht einen Twist, bei dem man zweimal hinschaut (Illusion, Wortspiel, Spiegelung, Interaktion mit der Uhr, Trompe-l'œil, "unmögliche" Physik …)
- **Schrift passt zum Stil** – im Fotolook schlicht wie von einem Fotografen (Inter Light/Medium mit Laufweite, Cardo Italic, Lora Italic), weiß/creme mit weichem Schatten, auf eine ruhige dunkle Fläche (Himmel oder Wasser/Boden unten bis max. ~82 %)
- **Oben frei für die Uhr:** obere ~25 % ruhig halten (außer der Twist spielt bewusst mit der Uhr). In der Vorschau reicht die Uhr bis ~31 % – Oberkante des Spruchs erst ab ~33 % der Höhe, sonst verschwindet die erste Zeile hinter der Uhr
- **iPhone-Beschnitt:** 9:16 wird auf dem iPhone seitlich beschnitten – Text und wichtige Motivteile in den **mittleren ~80 % der Breite** halten
- **Unten frei:** Text nicht tiefer als ~85 % der Höhe, sonst liegt er unter Taschenlampe/Kamera
- Keine Logos, Wasserzeichen oder Rahmen auf den Wallpapern selbst
- Nicht überladen: ein klarer Fokus, harmonischer Aufbau, soll wie echtes Design/Kunst wirken, nicht wie typisches KI-Bild

## Umsetzung

Es gibt hier keinen KI-Bildgenerator – Bilder werden prozedural mit Python (numpy, OpenCV, Pillow, scipy) gebaut: Verläufe, fbm-Noise, Masken, Silhouetten, Halftone, Raymarching für 3D, Brush-Stroke-Rendering für Malstile. Text mit Systemfonts (Inter, Poppins, Cardo, Anton, Lora, Montserrat, Unifont) oder der eigenen kratzigen Großbuchstaben-Handschrift (mehrere versetzte dünne Striche, Überstand an den Enden, erster Buchstabe pro Wort größer, "i" klein mit Punkt).

## Handy-Vorschau (Mockup) bauen

- Leinwand 1080×1920, Hintergrund = Wallpaper weichgezeichnet und abgedunkelt (~62 %)
- "NIGHTNOTES" in Serif-Versalien mit weiter Laufweite oben (unterhalb der TikTok-Tab-Leiste, ca. y 290)
- Zwei iPhones nebeneinander (Bildschirm ~456×990, Metallrahmen, Dynamic Island, Schatten)
- **Lock Screen:** Datum + große Uhr "09:41" (Anton, silberner Verlauf; bei hellem Bild oben automatisch dunkle Uhr), Taschenlampe/Kamera-Buttons, Home-Indicator
- **Home Screen:** 2 große Glas-Widgets, 2 Reihen à 4 Glas-Icons, Glas-Dock (Glas = weichgezeichneter Ausschnitt + Weiß-Tönung + heller Rand)
- Beschriftung "Lock screen" / "Home screen" darunter
- Prüfen, ob Text im beschnittenen Lock Screen vollständig sichtbar ist – sonst Wallpaper anpassen und neu ausliefern

## Hook-Slide

Wie wallvibes4k (98k Likes, 46k Saves): dunkles cleanes Wallpaper der Runde (z. B. dunkle Seiden-Lichtlinien) mit "4K" und "WALLPAPER" in Inter Bold (~250 px bei 2160 breit), weißer Pfeil darunter, "Night" in Inter SemiBold, Block mittig bei ~40–60 % der Höhe. Keine eingebaute Szene. Slide 2 ist dasselbe Wallpaper mit Spruch, Slide 3 seine Vorschau.

**Was funktioniert (eigene Zahlen):** Kletterer-Hook (Pastell, eine Figur, Geschichte) 646 Aufrufe / 30 Likes / 9 Saves vs. Blaupause-Hook (technisch, voll, kühl) 307 / 4 / 1. Also: eine kleine Figur, klare Stimmung, starker Kontrast, nicht überladen.

**TikTok-Sicherheitszone (Feed beschneidet oben/unten je ~9 %):**
- Hook-Text Mitte bei **25–33 % der Höhe**, Breite max. ~84 % – sonst liegt er unter Suchleiste und "1/21"-Zähler
- Hauptmotiv bei 35–75 % der Höhe
- Rechts ab ~85 % Breite und ab ~48 % Höhe nichts Wichtiges (Like-/Kommentar-/Save-Buttons)
- Unten ab ~85 % nur Atmosphäre (Caption/Punkte)
- Vor dem Ausliefern mit TikTok-Simulation prüfen (Bild auf 1170 breit skalieren, je 192 px oben/unten abschneiden, UI-Flächen einzeichnen)

Schon verwendete Hook-Szenen: Kletterer am Schriftzug, Blaupause mit Pfeil, Mond-Schaukel, Skywriting-Flugzeug, Leuchtturm-Projektion, Plakatwand im Feld, Autobahnschild in der Wüste, Glühwürmchen aus dem Glas, Polarlicht mit Zelt, Maler an der Wand (Wall-Paper), Bannerflugzeug am Strand, Biolumineszenz-Strand, Feuerwerk-Haken über Hafen (Night 1), Satellitenkette als Fortsetzungspunkte über Bergen (Night 2).

## Post-Reihenfolge

Hook (Wallpaper 1 + "4K WALLPAPER → Night") → Wallpaper 1 mit Spruch → Vorschau 1 → Wallpaper 2 → Vorschau 2 → … → Vorschau 10 → Schluss-Slide „Night N+1 / tomorrow. / follow so you don’t miss it“ auf weichgezeichnetem Wallpaper der Runde (TikTok Foto-Modus, nicht als Video).

## Copy-Paste-Caption

```
Teil 1 | 4K Night Wallpaper 🌙 welches nimmst du?
#wallpaper #4k #lockscreen #iphone #fyp
```

Die Teil-Nummer bei jedem Post hochzählen (Runde 5 = Teil 1).

Seit Dezember 2026 läuft die englische Serie „Night N“ (Hook-Slide: „4K / WALLPAPER / ↓ / Night N“). Caption dafür:

```
Night 1 | 4K wallpapers 🌙 which one is yours?
#wallpaper #4k #lockscreen #iphone #fyp
```

N bei jedem Post hochzählen.

## Qualitätscheck vor dem Ausliefern

1. Kontaktbogen aller 10 ansehen: wirklich 10 verschiedene Stile, Farbwelten, Stimmungen?
2. Jeden Twist bei voller Auflösung prüfen (Figuren erkennbar, Illusion funktioniert, Text lesbar)
3. Uhr-Zone, iPhone-Beschnitt und untere Buttons prüfen (in der Vorschau sichtbar)
4. Erst dann senden – Dateien einzeln, in Post-Reihenfolge benannt (00_hook, 01_…, 01_…_vorschau)
5. Typische Fehler, die schon passiert sind: Beschriftungen/Callouts ragen über den Rand, Spruch zu tief (unter Taschenlampe/Kamera), Motiv-Oberkante unter der Uhr (z. B. Karte, HUD) – in der Vorschau gezielt darauf achten

## Schon verwendet – nicht wiederholen

**Stile:** Kritzel-Handschrift auf Navy, Ölgemälde (MIDAS-Look), Risograph, Sumi-e/Tusche, Analogfilm-Sternspuren, Regen am Fenster mit Neon-Bokeh, Aura-Gradient, Aquarell, gotisches Rosenfenster, Makro-Tau im Spinnennetz, Mid-Century-Abstrakt, Pastell-3D-Render, Kupferstich, Y2K-Chrom, Pastell-Minimal mit Uhr-Kletterer, Neon-Noir-Spiegelung, Topo-Karte/Fingerabdruck, Himmelskarte/Sternbild, Trompe-l'œil-Post-it, Schweizer Flat-Poster mit Schatten, isometrisches Penrose-Dreieck, Retro-OS/CRT, Op-Art-Torbogen-Tunnel, surreales Stillleben (Sanduhr), Blaupause/technische Zeichnung, Pixel-Art-Game-Screen, Thermo-Kassenbon auf Marmor, ASCII-/Text-Art, VHS-Camcorder, Kreuzstich-Stickerei, Origami (Notizpapier), Kreidetafel mit Graph, Schrift im Sand (Strand von oben), Tarot-Karte (Art nouveau), Glitch/Datamosh, Papercut-Schattenbox, 70er Groovy-Wellen, Light Painting (Wunderkerze), Mosaik, Cyanotypie (Farn), Wärmebildkamera, Marmorpapier/Ebru, Wetterradar (Hurrikan-Auge), Zeitungs-Titelseite. Fotolook: dunkle Seiden-Lichtlinien, Sternschnuppen über Stadt mit Palmen, Palmen im Mondlicht am Meer (Sepia), Blitz über dem Meer, Nebelwald mit Hütte, Milchstraße mit Zelt, Laterne im Schnee, Polarlicht über See, Lichtspuren auf Bergstraße, Mond-Nahaufnahme, Feuerwerk als Haken über Hafen, Hochhausfenster bilden ein Wort (KEPT), beschlagenes Fenster mit Strichliste, Mondphasen-Mehrfachbelichtung über Meer, Unterwasser-Blick zum Mond, Streichholz-Reihe (eins brennt), Ampel auf Grün im Nebel, Nebelsee mit Schiff-Spiegelung, Sonnenfinsternis mit Diamantring, Komet über Bergen, Satellitenkette als „…“ (Night 2), Mond + Glitzerpfad als „i“, lächelnder Himmel (Mondsichel + 2 Planeten über Skyline), Steg im Nebel mit Fluchtpunkt in der Uhr, Fensterkreuz-Mondschatten als Plus, Nachtzug-Lichtspuren mit EKG-Zacke, Kielwasser als Haken (Drohne), Pfütze spiegelt klaren Sternenhimmel unter bewölkter Stadt, Flugzeugfenster über Stadtlichtern, Schlüsselloch-Wolkenlücke mit Mond.

**Sprüche:** The stars moved. So can you. / Let it rain. Keep going. / Become who you promised you'd be / Drift if you must. Never sink. / Built in silence. Meant to shine. / build it one thread at a time. / Show up like the sun. / The door is already open. / You're not behind. You're in a phase. / Glow up in silence. / Hold on. It's worth the climb. / IMPOSSIBLE → I'M POSSIBLE / No one else can walk your path. / KEEP GOING (Sternbild) – written in the stars, finished by you. / Dear future me, I didn't give up. / Grow into it. / There's always another way up. / Installing: the person you promised yourself you'd become (87 %) / Further than you think. Closer than you fear. / time is on your side. / Lock in now, thank yourself later / Discipline is just a promise you keep / Quiet nights build loud results / Be the proof you needed back then / Don't wait for January / Built to carry more than you think. / LV 2027 – Respawn. Try again. / TOTAL: WORTH IT (Kassenbon) / still rising – made of every night you didn't quit. / No one films the early days. / STILL GROWING / Fold the doubt into wings. ("I can't" auf dem Kranich) / 1.01^365 = 37.8 – The curve bends later. / If the tide takes it, write it again. / XXII The Comeback – nobody deals this card. you draw it. / ERROR 404: GIVING UP NOT FOUND. / Layer by layer, it all adds up. / Slow progress is still progress. / NOT DONE YET. / One piece at a time. / Grow toward the light. / The fire's still in there. / Out of the mess, a masterpiece. / Be the calm in the middle of it. / LOCAL HERO REFUSES TO QUIT (The Daily Comeback) / Clear mind. Dark room. Big plans. / Make the wish. Then do the work. / The tide always comes back. So will you. / Storms pass. You stay. / Keep a light on for who you're becoming. / Small tent. Big sky. Bigger plans. / Be the light you were waiting for. / Light finds the ones who stay up. / Nobody sees the miles. Keep driving. / Half lit. Still moving oceans. / Promised at midnight. Kept all year. / Some lights stay on for a reason. / Count the nights you showed up. / A little more every night. / Deep down, you know the way up. / Day 10. Still burning. / The light's been green for a while. / Your reflection already knows. / The sky keeps its promises. Keep yours. / It came back, just like it promised. / to be continued… – your story isn't over / i still can. / Even the sky is on your side. / Your time is coming. / Add one more good night. / Still moving. Still alive. / Check it off. Then go again. / Clear skies are closer than they look. / You're higher than you think. / You hold the key.

Nach jeder Runde neue Stile und Sprüche hier ergänzen.
