# Kehl Event Website

Statische Website ohne Framework, ohne Tracker und ohne Cookies.

- `index.html` und die Ordner `cocktail-catering/`, `thebarcontainer/` usw. sind die fertigen Seiten. Sie werden erzeugt, also nicht von Hand ändern.
- Texte und Preise der Leistungen, Referenzen und Fragen: `src/daten.mjs`. Startseite: `src/start.html`. Danach `node build.mjs`.
- `style.css` und `js/app.js` werden direkt bearbeitet. Neue Fotos nach `img/`, dann `sh src/masse.sh`.
- `film/aufbau/`: Aufbau der Bar beim Scrollen, je 181 Bilder quer (`q-`) und hoch (`h-`). Ein nachgebautes Modell der echten mobilen Bar, Skript `quelle3d/aufbau.py`.
- `film/gin/`: 17 Ansichten je Gin-Flasche zum Drehen. `quelle3d/` enthält Modell und Skripte dazu (Blender als Python-Paket `bpy`), dazu das nicht mehr verwendete Container-Modell. Ohne JavaScript und bei reduzierter Bewegung zeigt die Seite Standbilder.
- Gestaltung: große echte Fotos bis an den Rand, eine Schrift (Mona Sans, liegt mit Lizenz in `fonts/`), Farben aus dem Logo (Anthrazit `#2d2d2d`, Orange `#ff6600`), eckige Kanten, viel Weißraum. Jede Gin-Flasche steht auf ihrer Etikettenfarbe.
- `img/start*.webp`: Startbild, das eigene Barteam-Foto, nur farblich abgedunkelt. `start-hoch` ist der Ausschnitt fürs Handy.
- `img/icon.svg`, `img/icon.png`: Symbol für Browser und Handy. `img/teilen.jpg`: Vorschaubild beim Teilen des Links.

## Veröffentlichen
Alles außer `src/`, `quelle3d/`, `build.mjs`, `package.json` und `README.md` auf den Webspace laden. Die Adressen der Unterseiten sind dieselben wie auf der alten Website, damit Google-Treffer weiter funktionieren.

Vorher: `datenschutz/` rechtlich prüfen lassen, Preise und Texte gegenlesen, Bildrechte klären.
