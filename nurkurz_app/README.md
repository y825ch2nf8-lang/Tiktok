# Nur kurz

Einkaufszähler fürs Handy: Barcode scannen oder Preis tippen, Summe und Restbudget sofort sehen. Läuft im Browser, funktioniert offline, braucht kein Konto. Kein Build-Schritt, keine Abhängigkeiten zum Installieren.

## Starten

```
python3 -m http.server 8000 --directory nurkurz_app
```

Dann `http://localhost:8000` öffnen. **Auf dem Handy braucht die Kamera eine https-Adresse** (z. B. GitHub Pages); das gibt jeder Browser so vor.

## Aufbau

| Datei | Aufgabe |
|---|---|
| `css/tokens.css` | Designsystem: Farben, Schrift, Abstände, Rundungen, Bewegung, hell und dunkel |
| `css/components.css` | Knöpfe, Felder, Blätter, Meldungen, rollende Ziffern |
| `css/screens.css` | Aufbau und Bereiche |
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
node tests/app.mjs       # Bedienung und Layout auf acht Größen
node tests/scanner.mjs   # Barcodes aus einem simulierten Kamerabild
node tests/offline.mjs   # Start und Scan ohne Netz
```

Die drei Browser-Tests brauchen Playwright mit Chromium, die Scanner-Tests auch ffmpeg. Echte Handys ersetzen sie nicht.

## Fremde Bestandteile

ZXing über zxing-wasm (`vendor/zxing-LICENSE.txt`), Lucide-Icons (`vendor/lucide-LICENSE.txt`), Plus Jakarta Sans (`font-LICENSE.txt`), Produktdaten von Open Food Facts (ODbL, Bilder CC BY-SA).
