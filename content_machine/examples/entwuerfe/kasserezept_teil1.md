# Kasse-Rezept, Teil 1: „Wer hat, der kriegt“

**Titel (Titelkarte + Caption, ohne Spoiler):** POV: Ein Fremder schenkt dir seinen Einkaufswagen-Euro

Titel-Varianten für A/B:
1. POV: Ein Fremder schenkt dir seinen Einkaufswagen-Euro
2. POV: Du hast keinen Euro für den Einkaufswagen
3. POV: Der Typ neben dir sagt „Behalt ihn, Kollege.“

**Datei:** `examples/entwuerfe/kasserezept_teil1.json` (Stil E, `format: dialog`, Kulisse nur `parking` am Tag)
**story-check:** 100/100, geschätzt ca. 32 s (6 Shots, 10 Zeilen + Umfrage)

## Beats

| # | Zeit (geschätzt) | Story-Zeile (was passiert) | Sprecher: Text |
|---|---|---|---|
| 1 | 0,0–4,7 s | Kein Euro für den Wagen, ein Fremder schenkt dir seinen. | **Du:** Kein Euro für den Einkaufswagen … · **Kalle:** Hier, Kollege. Behalt ihn. |
| 2 | 4,8–10,8 s | Eine Straßen-Show springt rein, und du hältst den Euro. | **Rocco:** Zwanzigtausend Euro für den, der jetzt einen Euro hält! · **Rocco:** Wer hat, der kriegt! *(Spruch 1, Arm hoch + Finger auf dich, Fanfare + Konfetti)* |
| 3 | 10,8–13,0 s | Rocco hält dir das Bargeld hin. | **Du:** Zwanzigtausend?! Für EINEN Euro?! |
| 4 | 13,0–18,1 s | Kalle steht daneben, und es war sein Euro. | **Kalle:** Kollege … das war MEIN Euro. · **Kalle:** Ich hab ihn dir GESCHENKT! |
| 5 | 18,1–22,6 s | Teilen ist nicht erlaubt. | **Du:** Können wir … teilen? · **Rocco:** Teilen? Nee. Wer hat, der kriegt! *(Spruch 2, gleiche Geste)* |
| 6 | 22,6–25,3 s | Kalle gibt auf, und du hast das Geld in der Hand. | **Kalle:** Behalt ihn … Kollege. *(bittere Umkehrung von Zeile 2)* |
| 7 | 25,3–32,1 s | Umfrage | **Rocco (Ansage):** Wer hat, der kriegt … oder wer hat, der gibt? Ab in die Kommentare! *(Spruch 3 als Umkehrung)* |

Rezept-Marken: Twist bei ca. 4,8 s (Knall + Sting + Shake). Der Betrag „20.000 €“ steht ab ca. 5,0 s im Tracker oben links (Kopf „BAR AUF DIE HAND“, Countdown „AUSZAHLUNG IN“) und wird im selben Satz gesagt. Der Tracker erscheint erst mit dem Twist und verrät vorher nichts.

## Umfrage

**WAS WÜRDEST DU TUN?** → **GELD BEHALTEN** oder **KALLE GEBEN**, CTA „Schreib es in die Kommentare“
- Für Behalten: Er hat ihn freiwillig verschenkt, und die Show sagt, wer ihn hält, kriegt das Geld.
- Für Kalle: Ohne seine Nettigkeit hättest du nichts, und er steht direkt neben dir.

Kommentar-Frage für Caption/Pin: „Behalten oder Kalle geben? Ein Wort reicht.“ + „Teil 2 entscheidet ihr.“

## Figuren

| Figur | Rolle | Look (Erkennungsmerkmal) | Spruch / Geste |
|---|---|---|---|
| Du | POV (Hand im Bild: erst leer, ab Beat 4 mit Geldbündel) | blauer Ärmel | – |
| **Rocco** (Meme-Figur) | Moderator einer Straßen-Show, verschenkt Bargeld | **goldener Anzug + goldene Hose**, pinke Krawatte, schwarzer Gel-Scheitel, Schnurrbart, weiße Schuhe, Rückenaufdruck „BAR AUF DIE HAND“, Geldfächer (prop cash) | **„Wer hat, der kriegt!“** (Beat 2, Beat 5, Umkehrung im Umfrage-Ton „… oder wer hat, der gibt?“). Geste: linker Arm hoch, rechter Zeigefinger auf dich (`pose l up / r point`, per `change` genau beim Spruch) |
| **Kalle** | Handwerker, der „Betrogene“ | grüne Strickmütze, grauer Hoodie, blaue Arbeitshose, braune Arbeitsschuhe, Namensschild KALLE | Runner „Behalt ihn, Kollege.“ (großzügig → bitter). Geste: hält hin (`offer`) → Hand in der Hüfte + zeigt auf dich (`hips/point`) → hält wieder hin |

## Kulissen / Requisiten

- Nur vorhandenes Stil-E-Set `parking` (KAUFHALLE-Parkplatz mit Einkaufswagen, `kind: day`). **Keine neue Kulisse nötig.**
- Requisiten vorhanden: `cash` (Rocco, POV-Hand), POV-Hand mit `prop: none` (leere Hand in Beat 1).
- Optional neu, kleiner Aufwand: Hand-Requisit `coin` (1-Euro-Münze) für Beat 1, damit man den Euro auch ohne Ton sieht. Bis dahin tragen Münz-Sound und Untertitel den Moment.
- Sounds (earshot): coin/flip, coin/soft, party_popper/pop, sting/reveal, shutter/dslr, win/fanfare, cash_register/open, gasp/breath, record/scratch, impact/deep, clock/tick, applause/audience, rise/tension, heartbeat/pulse.

## Offen

- Stimmen fehlen (keine `take`-Felder): ElevenLabs-Stimmen für Kalle (warm, Arbeiter, Ende 30) und Rocco (laute Showmaster-Stimme) wählen. „Du“ kann die Erik-Stimme aus der Kasse-Serie behalten.
- Musik: `curious` (wie Kasse T1) mit `music_stop_on_punch`. Ein eigener Score ist optional.
- Wenn die Takes über 32 s kommen: `take_tempo` 1.05 und `take_max_pause` 0.18 setzen.

## Alternativ-Prämissen (gleiches Rezept)

1. **Parkticket:** Eine Frau am Automaten schenkt dir ihr Parkticket mit Restzeit, und an der Schranke steht „100.000. AUSFAHRT – FÜNFZEHNTAUSEND EURO BAR“, während sie hinter dir im Auto hupt.
2. **Fundstück:** Ein kleines Mädchen zeigt dir auf dem Gehweg einen Geldbeutel, du hebst ihn auf, und der Besitzer zahlt sofort „Zehntausend Euro Finderlohn, bar, für den, der ihn in der Hand hat“, während das Mädchen danebensteht. (Kulisse `street` vorhanden.)
