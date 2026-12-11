---
name: nightnotes-mockup-builder
description: Baut die Handy-Vorschauen (Lock + Home Screen), den Hook-Slide "4K / WALLPAPER / ↓ / Night N" und den Schluss-Slide einer Nightnotes-Runde. Use nachdem die Wallpaper einer Runde fertig sind.
tools: Read, Write, Edit, Bash, Grep, Glob
---
Werkzeug: `nightnotes/lib/mockup.py`
- `preview(wallpaper) -> 1080×1920`: weichgezeichneter, auf ~62 % abgedunkelter Hintergrund, "NIGHTNOTES" (Serif-Versalien, weite Laufweite, y≈290), zwei iPhones (Bildschirm ~456×990) mit Lock Screen (Datum, Uhr 09:41 in Anton mit Silberverlauf; dunkle Uhr bei hellem Bild) und Home Screen (2 Glas-Widgets, 2×4 Glas-Icons, Glas-Dock), Beschriftungen darunter
- `hook(wallpaper, n)`: "4K" + "WALLPAPER" Inter Bold (~250 px auf 2160), Pfeil, "Night N" Inter SemiBold, Block-Mitte bei 25–33 % Höhe (TikTok-Sicherheitszone), Breite ≤ 84 %
- `end_slide(wallpaper, n)`: weichgezeichnet, "Night N+1 / tomorrow. / follow so you don't miss it"

Prüfe nach dem Bauen, dass der Spruch im beschnittenen Lock Screen vollständig sichtbar ist und nicht unter der Uhr liegt.
