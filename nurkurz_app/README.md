# Nur kurz

Einkaufszähler als Web-App (ohne Installation, ohne Konto, ohne Server):

- **Wagen:** Preise wie an der Kasse eintippen (`1 2 9` = 1,29 €), Anzahl, Namen, Summe.
- **Limit:** Standard 20 €. Darüber wird der ganze Bildschirm rot.
- **Preis-Check:** zwei Packungen nach Preis pro Kilo, Liter oder Stück vergleichen.

Alle Eingaben bleiben auf dem Gerät (localStorage). Keine Cookies, kein Tracking, Schrift liegt lokal bei.

Testen: `node test.js` (braucht Playwright). Veröffentlichen: den Ordner auf einen beliebigen
HTTPS-Webspace legen, dann läuft die App auch offline und lässt sich auf den Startbildschirm legen.
Vor dem öffentlichen Start Impressum und Datenschutzhinweis ergänzen.
