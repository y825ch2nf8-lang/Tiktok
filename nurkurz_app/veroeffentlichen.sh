#!/bin/sh
# Kopiert die App ohne Tests und Anleitung nach docs/ (GitHub Pages liefert genau diesen Ordner aus)
set -eu
app=$(cd "$(dirname "$0")" && pwd); out="$app/../docs"
mkdir -p "$out"
# Nur anfassen, was diese App gehört: fremde Inhalte in docs/ nicht überschreiben
if [ -n "$(ls -A "$out")" ] && [ ! -f "$out/.nurkurz" ]; then echo "docs/ enthält etwas anderes, abgebrochen." >&2; exit 1; fi
for d in css js vendor; do mkdir -p "$out/$d"; find "$out/$d" -type f -delete; cp "$app/$d"/* "$out/$d/"; done
for f in index.html sw.js manifest.webmanifest font.woff2 font-LICENSE.txt icon-192.png icon-512.png; do cp "$app/$f" "$out/$f"; done
touch "$out/.nojekyll" "$out/.nurkurz"
echo "docs/ ist auf dem Stand der App."
