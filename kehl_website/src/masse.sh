#!/bin/sh
# Schreibt Breite und Höhe aller Fotos nach src/bilder.json (braucht ImageMagick)
cd "$(dirname "$0")/.." && { echo '{'; identify -format '"%t":[%w,%h],\n' img/*.webp | sed '$d;$!b' ; identify -format '"%t":[%w,%h]\n' "$(ls img/*.webp | tail -1)"; echo '}'; } > src/bilder.json
