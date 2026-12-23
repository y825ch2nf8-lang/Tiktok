# Kehl Event Website

Statische Website ohne Framework, ohne Tracker und ohne Cookies.

- `index.html` und die Ordner `cocktail-catering/`, `thebarcontainer/` usw. sind die fertigen Seiten. Sie werden erzeugt, also nicht von Hand ändern.
- Texte und Preise der Leistungen, Referenzen und Fragen: `src/daten.mjs`. Startseite: `src/start.html`. Danach `node build.mjs`.
- `style.css` und `js/app.js` werden direkt bearbeitet. Neue Fotos nach `img/`, dann `sh src/masse.sh`.
- `film/`: gerenderte Bilder und Videos. `quelle3d/` enthält Modell und Skripte dazu (Blender als Python-Paket `bpy`).

## Veröffentlichen
Alles außer `src/`, `quelle3d/`, `build.mjs`, `package.json` und `README.md` auf den Webspace laden. Die Adressen der Unterseiten sind dieselben wie auf der alten Website, damit Google-Treffer weiter funktionieren.

Vorher: `datenschutz/` rechtlich prüfen lassen, Preise und Texte gegenlesen, Bildrechte klären.
