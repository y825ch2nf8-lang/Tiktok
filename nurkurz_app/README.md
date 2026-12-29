# Nur kurz

Einkaufszähler fürs Handy: Barcode scannen oder Preis tippen, Summe und Restbudget sofort sehen. Läuft im Browser, funktioniert offline, braucht kein Konto. Kein Build-Schritt, keine Abhängigkeiten zum Installieren.

## Starten

```
python3 -m http.server 8000 --directory nurkurz_app
```

Dann `http://localhost:8000` öffnen. **Auf dem Handy braucht die Kamera eine https-Adresse** (z. B. GitHub Pages); das gibt jeder Browser so vor.

## Gestaltung

Eine Idee: **die Milch**. Alle wollen „nur kurz Milch“ holen, und genau die wird vergessen. Alles drumherum kommt von der Supermarktkasse.

- **Die Milch** zeigt den echten Stand: ruhig, besorgt ab 80 % oder wenn der getippte Preis das Limit sprengen würde, erschrocken darüber, fröhlich bei Treffern auf der Liste, beleidigt, wenn sie vergessen wurde. Jeden Kommentar sagt sie je Einkauf nur einmal, und nur, was stimmt. Antippen nennt einen Fakt zum Einkauf.
- **Preise** sehen aus wie am Regal: große Euro, hochgestellte Cent (`price()` in `js/ui.js`). Vorgelesen wird immer „15,62 €“.
- **Bon, Kassentasten, Angebots-Stern, Kassentöne**: Artikel und Kassenbon drucken sich ein, Tasten haben einen Druckpunkt.
- Gelb ist die Marke, Orange die Vorwarnung, **Rot steht nur für „Limit überschritten“** (und für Löschen).
- Je häufiger eine Aktion, desto kleiner die Reaktion. Wer am Gerät „Bewegung reduzieren“ einstellt, bekommt keine Animationen. Töne lassen sich in den Einstellungen abschalten.

## Veröffentlichen

GitHub Pages liefert den Ordner `docs/` aus. Nach jeder Änderung an der App:

```
sh nurkurz_app/veroeffentlichen.sh   # kopiert die App ohne Tests nach docs/
node nurkurz_app/tests/pages.mjs     # prüft genau diese Kopie über https
```

Die Seite trägt `noindex`, solange Impressum und Datenschutz fehlen.

## Aufbau

| Datei | Aufgabe |
|---|---|
| `css/tokens.css` | Designsystem: Farben, Schrift, Abstände, Rundungen, Bewegung, hell und dunkel |
| `css/components.css` | Tasten, Felder, Blätter, Meldungen, Preisschild mit rollenden Ziffern |
| `css/screens.css` | Aufbau und Bereiche |
| `css/milk.css`, `js/milk.js` | Die Milch: Zeichnung, Gesichter, Sprüche |
| `js/pics.js` | Eigene Zeichnungen für die Kategorien |
| `js/sound.js` | Kassentöne, im Gerät erzeugt, ohne Dateien |
| `js/money.js` | Alle Rechnungen (in ganzen Cent), Grundpreise, Barcode-Prüfziffern |
| `js/model.js` | Datenmodell für Artikel und Produkte, Packungsgröße („6 x 1,5 l“), Grundpreis |
| `js/store.js` | Zustand, Speichern, Übernahme alter Daten, Produktgedächtnis (höchstens 500) |
| `js/scanner.js` | Kamera, Erkennung, Foto und Handeingabe |
| `js/products.js` | Kategorien, Produktbild, Suche bei Open Food Facts, Nachtragen nach Offline-Scans |
| `js/editor.js` | Eingabe-Blatt für neue, gescannte und bearbeitete Artikel |
| `js/screen-*.js`, `js/settings.js` | Wagen, Liste, Vergleich, Verlauf, „Deine Produkte“, Einstellungen |
| `sw.js` | Offline-Betrieb. Bei neuen Dateien Liste ergänzen und `NAME` hochzählen |

## Scanner

Liest EAN-13, EAN-8, UPC-A und UPC-E. Zuerst über den eingebauten `BarcodeDetector` (Android), sonst über ZXing als WebAssembly (iPhone). Eine Nummer zählt erst nach zwei gleichen Lesungen mit richtiger Prüfziffer. Die Kamera läuft nur, solange der Scanner offen ist; Bilder verlassen das Gerät nicht. An Open Food Facts geht nur die Barcode-Nummer, abschaltbar in den Einstellungen.

## Offline und Daten

Alles liegt nur auf dem Gerät (`localStorage`), Produktbilder in einem eigenen Speicher (höchstens 150). Ohne Netz gescannte Produkte bekommen Name und Bild, sobald wieder Netz da ist. Es gibt keinen Server und deshalb keinen Abgleich zwischen Geräten. Preise kommen nie aus dem Netz, sondern immer von der Person vor dem Regal.

## Tests

```
node tests/unit.mjs      # Rechnen, Barcodes, Daten
node tests/app.mjs       # Bedienung, Milch, Töne und Layout auf neun Größen
node tests/scanner.mjs   # Barcodes aus einem simulierten Kamerabild
node tests/offline.mjs   # Start und Scan ohne Netz
```

Die drei Browser-Tests brauchen Playwright mit Chromium, die Scanner-Tests auch ffmpeg. Echte Handys ersetzen sie nicht.

## Fremde Bestandteile

ZXing über zxing-wasm (`vendor/zxing-LICENSE.txt`), Lucide-Icons (`vendor/lucide-LICENSE.txt`), Archivo, auf den nötigen Zeichensatz verkleinert (`font-LICENSE.txt`), Produktdaten von Open Food Facts (ODbL, Bilder CC BY-SA).
