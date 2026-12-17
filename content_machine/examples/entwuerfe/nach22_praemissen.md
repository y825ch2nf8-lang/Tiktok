# „Nach 22 Uhr“: 4 Prämissen (Konzepte)

Stand 17.12.2026, story-writer. Nur Konzepte: keine story.json, keine Stimmen.
Gelesen: TREND_WISSEN (T001–T019), Agent-Regeln story-writer, STORY_FORMAT, Renderer-Kulissen (cartoon/illus/blocky).

## Gemeinsame Klammer (gilt für alle 4)

- **Badge oben:** „NACH 22 UHR · HORROR/THRILLER/COMEDY/ROMANZE“, daneben die Uhrzeit, die mitläuft. Darunter, wo es passt, ein Countdown (T016).
  - Sofort machbar: Der vorhandene `tracker` zählt **rückwärts** (`00:MM:SS`). Damit gehen Countdowns wie „LICHT AUS IN 00:00:25“ oder „NÄCHSTER HALT 00:01:30“.
  - Kleine Renderer-Ergänzung nötig: eine Uhr, die **vorwärts** läuft („23:47“ → „23:48“), z. B. `tracker.clock_mode: "uhr"` mit `clock_start: "23:47"`.
- **Bild 0 = Ergebnis als Text** (T015/T008). Untertitel 2–3 Wörter in Versalien, ein Schlüsselwort gelb, etwa jede Sekunde ein Schnitt (T017). Die Erzählstimme spricht in der Du-Form. Die eigene Hand ist im Bild (T005).
- **Wendung vor Sekunde 8.** Zielwert 25–30 s (10k-Ziel). T007: Thriller tragen auch 60 s und mehr. Deshalb erst kurz starten und ab Teil 3 eine einzelne längere Folge testen.
- **Ende:** Die Figur stellt die Frage in ihrem eigenen Ton, mit zwei Wörtern im Stabreim (T018) und A/B-Umfrage (T002).
  - Teil 2 beginnt mit „Ihr habt gewählt: …“ (T001), braucht aber einen eigenen Ergebnis-Hook (T003).
  - „TEIL N“-Badge oben, im letzten Drittel das Banner „Gleich entscheidest du ↓“ (T006).
  - Wenn die Mehrheit mehrmals gleich gewählt hat, darf die Folge sie brechen; das muss dann im Hook zu sehen sein (T019).
- **Caption:** gezielter Teilen-Aufruf und „Teil 2 kommt – folg mir“ (T018).
- **Stil:** Stil E, weil nur dort Gesten als `pose` gehen (wave/point/flex/up/cheek/hips/hold/offer). Der Comic-Look hat keine `pose`; Gesten gehen dort nur über Hand-Insert oder Requisit.
- **Bau-Synergie:** Die neue Stil-E-Kulisse **`treppenhaus`** (nachts) tragen Horror *und* Comedy. Einmal bauen, zwei Serien:
  - Wohnungstür von innen, Insert durch den Türspion mit Fischauge
  - Flur mit Zeitschaltlicht (an/aus) und Tür gegenüber
- Keine Marken, keine fremden Figuren und Inhalte. Übernommen sind nur Mechaniken (T014). Läden heißen generisch (KAUFHALLE).

---

## 1 · HORROR: „Der Nachtbote“

**Hook ab Bild 0:** „DU HAST NICHTS BESTELLT. DER ABSENDER BIST DU.“
**POV-Titel:** „POV: Um 23:47 klingelt ein Bote – das Paket ist von dir. Von morgen.“
Titel-Alternativen für A/B: „Mach um 23:47 nie die Tür auf.“ / „POV: Dein Paket kommt einen Tag zu früh.“

**Logline:** Jede Nacht um 23:47 bringt ein stummer Bote ein Paket, das du selbst erst morgen abschicken wirst. Darin liegt jedes Mal eine Warnung vor etwas, das noch nicht passiert ist.

**Figuren**

| Figur | Spruch (2–3×) → Umkehrung | Geste | Erkennungsmerkmal |
|---|---|---|---|
| Der Nachtbote (Gesicht nie ganz sichtbar) | „Ist für dich.“ → **„Ist von dir.“** | `offer`: hält das Paket mit gestrecktem Arm hin (`prop: case`) | giftgrüne Reflektorweste, Rückenaufdruck „23:47“ (`back_text`), Kapuze tief, Paket mit rotem X-Klebeband |
| Frau Brandt, Nachbarin gegenüber (70) | „Mach nicht auf.“ → **„Jetzt mach auf.“** | `point` durch den Türspalt auf dich; bei der Umkehrung kippt sie in `wave` (winkt dich herein) | gelber Morgenmantel (`coat`), Dutt mit Lockenwicklern, riesiger Schlüsselbund (`prop: keys`), denn „sie hat von allen einen Ersatzschlüssel“ |
| Du (POV) | – | Hand im Bild | – |

**Ablauf (≈ 28 s)**
1. **0–2 s:** Bild 0 zeigt den Ergebnis-Text. Blick durch den Türspion (Fischauge): grünes Licht, der Bote hält das Paket hin. `doorbell/ring`. Uhr 23:47, Countdown „LICHT AUS IN 00:00:25“.
2. **2–5 s:** Bote (`offer`): „Ist für dich.“ Du (Gedanke): „Ich hab nix bestellt … um Mitternacht?!“ Bote, gleiche Geste: „Ist für dich.“
3. **5–8 s, Wendung:** Insert Paketaufkleber (`bon`, `glow`): „ABSENDER: DU · VERSANDT: MORGEN 23:47“. `sting/reveal` mit Shake. Die Tür gegenüber geht auf. Brandt (`point`): „Mach nicht auf.“
4. **8–15 s:** Du öffnest einen Spalt. Der Bote ist weg, das Paket liegt auf der Matte. Darin liegt dein eigener Wohnungsschlüssel. Deine Hand greift in die Hosentasche: leer. `heartbeat/pulse`. Brandt, schärfer: „Mach nicht auf.“
5. **15–21 s:** Das Licht geht aus (`switch/wall`, `drone/dark`). Durch den Briefschlitz kommt flüsternd: „Ist von dir.“ Unter dem Schlüssel liegt ein Zettel in **deiner** Handschrift: „GEH NICHT ZU BRANDT.“
6. **21–28 s:** Brandt steht in ihrer warm beleuchteten Tür, lächelt und winkt (`wave`): „Jetzt mach auf.“ Dann in ihrem Ton: „Na, Schätzchen? Bleiben … oder Brandt?“

**Umfrage:** **BLEIBEN ODER BRANDT?** · Knöpfe `BLEIBEN` / `ZU BRANDT`

**Serienmotor:** Jede Nacht um 23:47 kommt ein neues Paket „von dir, von morgen“, und jeder Inhalt ist eine neue Warnung. Offen bleiben: Wer ist der Bote? Warum hat Brandt alle Schlüssel? Das Paket ist der Springboard und trägt 10+ Folgen, weil der Inhalt jedes Mal ein neues Rätsel ist.
- Paket mit einem Kassenbon von morgen: „23:12 · 1 Taschenlampe, 2 Kerzen“. Um 23:58 fällt im ganzen Haus der Strom aus.
- Paket mit deinem eigenen Handy. Auf dem Sperrbildschirm steht: „1 verpasster Anruf: DU“ (T016 Handy-Oberfläche).
- Paket ist leer, aber zu schwer, und zum ersten Mal ist es an Brandt adressiert.

**Länge:** ≈ 28 s · **Kulisse:**
- neu: `treppenhaus` (Stil E, nachts)
- vorhanden: `bon` (Aufkleber/Zettel), Requisiten `case` und `keys`
- Sounds: `doorbell/ring`, `sting/reveal`, `heartbeat/pulse`, `switch/wall`, `drone/dark`, `door/creak`
- Richtlinien: Grusel nur über Unheimliches, keine Gewalt, kein Blut.

---

## 2 · THRILLER: „N22 – Die letzte Bahn“

**Hook ab Bild 0:** „ZWEI FREMDE WARNEN DICH. EINER LÜGT.“
**POV-Titel:** „POV: Letzte Bahn, 0:12 – zwei Fremde warnen dich voreinander.“
Titel-Alternativen für A/B: „Dreh dich in der letzten Bahn nie um.“ / „POV: Die Warnung kommt von jemandem in deinem Wagen.“

**Logline:** In der Nachtlinie N22 bekommst du eine Nahbereich-Nachricht „NICHT UMDREHEN“. Im selben Moment fragt der höfliche Mann hinter dir, ob alles gut ist. Bis zur nächsten Haltestelle (90 s) musst du entscheiden, wem du glaubst.

**Figuren**

| Figur | Spruch (2–3×) → Umkehrung | Geste | Erkennungsmerkmal |
|---|---|---|---|
| Die Strickerin (Ende 60, sitzt dir gegenüber, Stammfahrgast) | „Nicht umdrehen.“ → **„Jetzt umdrehen.“** | `hold`: hält das Handy dicht an der Brust, das Display zu dir gedreht, ohne aufzusehen | knallrote Bommelmütze (`beanie`), riesige Strickjacke (`cardigan`), Brille |
| Der Höfliche (Mann hinter dir) | „Alles gut hier?“ → **„Nicht mehr gut.“** | `wave`: kleines Zwei-Finger-Winken, zu freundlich | zu großer Kamelmantel, Hut, **Sonnenbrille mitten in der Nacht** |
| Durchsage der Fahrerin (nie im Bild, Serien-Konstante) | „Bitte festhalten.“ → im Finale einer Staffel „Bitte loslassen.“ | – | Gong vor jeder Durchsage |

**Ablauf (≈ 28 s)**
1. **0–2 s:** Bild 0 zeigt den Ergebnis-Text. Wagen bei Nacht, fast leer. Die Hand hält das Handy mit der Nachricht „NICHT UMDREHEN.“ `phone/vibrate`. Countdown „NÄCHSTER HALT 00:01:30“.
2. **2–5 s:** Durchsage: „N22. Bitte festhalten.“ Über die Schulter beugt sich der Höfliche vor (`wave`): „Alles gut hier?“
3. **5–8 s, Wendung:** Zweite Nachricht mit Foto. Es zeigt den Mann hinter dir, wie er dich fotografiert. Absender: „Gerät in der Nähe: STRICKLIESEL“. Das ist die Frau gegenüber; sie strickt weiter und sieht nicht auf. `sting/reveal`.
4. **8–14 s:** Strickerin, leise (`hold`): „Nicht umdrehen.“ Der Höfliche rückt näher (`wave`): „Alles gut hier?“ `heartbeat/pulse`, Countdown 00:00:40.
5. **14–21 s, zweite Wendung:** In der Spiegelung im dunklen Fenster siehst du ihr Handy-Display. Darauf ist ein Foto von dir, heute Morgen vor deiner Haustür. **Beide** haben dein Foto. Durchsage: „Bitte festhalten.“ Die Bahn bremst (`subway/arrive`).
6. **21–28 s:** Die Türen gehen auf (`door/slide`). Der Höfliche nimmt die Brille ab, das Lächeln ist weg: „Nicht mehr gut.“ Die Strickerin steht auf: „Jetzt umdrehen.“ Dann zu dir, trocken: „Sitzen bleiben, Kind? Oder sprinten?“

**Umfrage:** **SITZEN ODER SPRINTEN?** · Knöpfe `SITZEN` / `SPRINTEN`

**Serienmotor:** Die N22 fährt jede Nacht. Jede Folge ist eine Fahrt mit einem neuen Fahrgast und einem Geheimnis, und der Countdown ist immer die Strecke bis zum nächsten Halt.
- Feste Größen: die Durchsage („Bitte festhalten.“) und die Strickerin, die jede Nacht mitfährt und zu viel weiß. Sie ist Verbündete und Verdächtige zugleich.
- Folgentitel nach Haltestellen („Halt 4: Klinikum“). Damit hat die Serie eine eingebaute Struktur für 10+ Teile.
- Folgen-Ideen:
  - Ein Fahrgast stellt einen Koffer ab, der klingelt, und steigt ohne ihn aus.
  - Die Bahn hält an „BETRIEBSHOF“, einem Halt, der nicht im Plan steht. Die Durchsage nennt deinen Vornamen.
  - Der Platz der Strickerin ist zum ersten Mal leer. Ihr Strickzeug liegt da, mit einem Zettel für dich.

**Länge:** ≈ 28 s (Kandidat für den ersten 45–60-s-Test, T007) · **Kulisse:**
- vorhanden im Comic-Look: `wagon` (`night: true`, `line: "N22"`), `doors` (`night: true`), `display` mit `base: "wagon"` (Halt-Anzeige), Hand-Requisit `phone` mit `data.label` (Nachrichten)
- Für die Gesten den Comic-Renderer um `pose` erweitern **oder** die Stil-E-Kulisse `nachtbahn` neu bauen.
- Die Fensterspiegelung als Insert braucht ein kleines neues Overlay.
- Kein echter Dienstname: „Nahbereich-Nachricht“ ist generisch.

---

## 3 · COMEDY: „Ruhezeit, Freundchen!“ (Haus Nr. 22)

**Hook ab Bild 0:** „DU HAST UM 23:47 GENIEST. DER NACHBAR HAT ES GEMESSEN.“
**POV-Titel:** „POV: Dein Nachbar misst nach 22 Uhr jedes Geräusch – sogar dein Niesen.“
Titel-Alternativen für A/B: „Nie nach 22 Uhr niesen.“ / „POV: Du kriegst eine Abmahnung fürs Niesen.“

**Logline:** Im Haus Nr. 22 überwacht Herr Pöschke ab 22:00 die Ruhezeit mit Stirnlampe und Schallpegelmesser. Um 23:59 erwischst du ausgerechnet ihn beim lautesten Geräusch des Hauses.

**Figuren**

| Figur | Spruch (2–3×) → Umkehrung | Geste | Erkennungsmerkmal |
|---|---|---|---|
| Herr Pöschke (Hauswart aus Leidenschaft, 60+) | „Ruhezeit, Freundchen.“ → **„Partyzeit, Freundchen.“** | `up`: Zeigefinger hoch, in der anderen Hand der Messer | **Stirnlampe** (Lichtkegel = Silhouette im dunklen Treppenhaus), karierter Bademantel, Schnurrbart, Pantoffeln |
| Jo, deine Mitbewohnerin (Mitte 20) | „War nicht ich.“ → **„War doch ich.“** | `cheek`: beide Hände an die Wangen, Unschuldsblick | riesige neonpinke Kopfhörer um den Hals, Haare `wild` |
| Du (POV) | – | Hand im Bild | – |

**Tracker als Witzmaschine:** Der vorhandene Gebots-Tracker wird zur dB-Anzeige.
- Die `bid`-Werte steigen: 18 → 41 → 63 → 78 dB.
- Jede `add`-Zeile ist ein Eintrag der Abmahnung.
- Der Countdown oben lautet „MITTERNACHT IN 00:12:59“.

**Ablauf (≈ 27 s)**
1. **0–2 s:** Bild 0 zeigt den Ergebnis-Text. Du niest (`sneeze/person`), der Tracker springt auf 41 dB, Zeile „23:47 · NIESEN“. Sofort klopft es (`knock/door`).
2. **2–5 s:** Pöschke in der Tür, Stirnlampe direkt ins Gesicht (`up`): „Ruhezeit, Freundchen.“ Er schiebt einen Zettel unter der Tür durch (`paper/rip`).
3. **5–8 s, Wendung:** Die Abmahnung als Insert (`bon`, lang) listet alles von heute Abend:
   - „22:14 · KÜHLSCHRANK ZU EMOTIONAL GESCHLOSSEN“
   - „23:31 · ZU LAUT GEDACHT“
   Dazu `record/scratch`.
4. **8–14 s:** Jo im Flur (`cheek`): „War nicht ich.“ Pöschke (`up`): „Ruhezeit, Freundchen.“ Jo: „War nicht ich!“
5. **14–21 s, Wow:** 23:59. Von oben dröhnt Schlager-Karaoke, der Tracker springt auf 63, dann auf 78 dB (`riser/tension` mit Shake). Pöschkes Tür steht offen, `win/fanfare` und **Konfetti**: Er wird 70, mit Partyhut und Mikro in der Hand. Er hebt den Finger, stockt und grinst: „Partyzeit, Freundchen.“
6. **21–27 s:** Jo hinter dir (`cheek`): „War doch ich.“ Sie hat ihm die Karaoke-Box geschenkt. Pöschke hält dir das Mikro hin (`offer`): „Na, Freundchen? Petzen … oder Party?“

**Umfrage:** **PETZEN ODER PARTY?** · Knöpfe `PETZEN` / `PARTY`

**Witzdichte (Diagnose 十二):** etwa 5 Lacher in 27 s.
- Niesen gemessen
- „zu laut gedacht“ (Pointe am Zeilenende)
- Partyhut mit 70
- „Partyzeit, Freundchen.“ (Running Gag kehrt sich um)
- „War doch ich.“ (Topper; höchstens 2 Topper)

**Serienmotor:** Haus Nr. 22: Jede Nacht nach 22 Uhr gibt es ein neues Geräusch und einen neuen Ruhezeit-Fall. Pöschke ist das Gesetz, Jo das Chaos. Die Hausgemeinschaft ist ein offenes Figurennetz, jede neue Partei bringt neuen Konflikt, das trägt 10+ Teile.
- **Silvester-Spezial (31.12., passt zeitlich):** Pöschke findet in der Hausordnung eine Lücke und erklärt die Ruhezeit für Silvester ab 22:00. Ob die Lücke wirklich gilt, ist in der Folge Absicht unklar, das Thema ist kein Rechtsrat.
- Die Waschmaschine im Keller schleudert um 22:01. Es ist seine eigene.
- Ein neuer Nachbar spielt E-Schlagzeug mit Kopfhörern. Der Messer zeigt 0 dB, und Pöschke dreht durch, weil er nichts beweisen kann.

**Länge:** ≈ 27 s · **Kulisse:**
- neu: `treppenhaus` (geteilt mit Horror)
- vorhanden: `bon` (Abmahnung), Tracker (dB), Konfetti/`win/fanfare`
- neue kleine Requisiten: Schallpegelmesser, Mikro, Stirnlampe mit Lichtkegel als Look-Element

---

## 4 · ROMANZE: „Wie immer.“ (Nachtkasse)

**Hook ab Bild 0:** „ER KAUFT SEIT 41 NÄCHTEN EINE ZITRONE. HEUTE ZWEI.“
**POV-Titel:** „POV: Du hast Nachtschicht an der Kasse – und er kauft seit 41 Nächten nur eine Zitrone.“
Titel-Alternativen für A/B: „Heute nicht wie immer.“ / „POV: Auf seinem Kassenbon steht etwas für dich.“
(Eine Variante mit vertauschten Geschlechtern, „SIE kauft …“, ist als zweiter Test möglich. Beide Figuren sind klar erwachsen, Ende 20.)

**Logline:** Du hast Nachtschicht in der 24-h-KAUFHALLE. Seit 41 Nächten kauft derselbe Typ um 23:47 eine einzelne Zitrone. Heute legt er zwei aufs Band, und auf der Rückseite des Bons steht: „Die zweite ist für dich. Ich warte draußen bis Mitternacht.“

**Figuren**

| Figur | Spruch (2–3×) → Umkehrung | Geste | Erkennungsmerkmal |
|---|---|---|---|
| „Zitrone“ (der Stammkunde, Ende 20; im Laden heißt er nur so) | „Wie immer.“ → **„Heute nicht wie immer.“** | `offer`: legt die Zitrone mit gestreckter Hand hin wie ein Geschenk | **zitronengelber Regenmantel, auch wenn es nicht regnet** |
| Frau Ostrowski, Schichtleiterin (50+) | „Kein Privatkram, Kasse!“ → **„Geh schon, Kasse.“** | `hips`: Hände in die Hüften; bei der Umkehrung `offer` (hält dir deine Jacke hin) | riesiger Schlüsselbund am Gürtel (`prop: keys`, klirrt bei jedem Auftritt), Lesebrille an der Kette, nennt dich nur „Kasse“ |
| Du (POV) an Kasse 1 | – | Hand im Bild | – |

**Tracker:** Die Uhr steht auf 23:47, dazu „NÄCHTE: 41 · ZITRONEN: 41“. Bei den zwei Zitronen gibt es einen Pop auf „ZITRONEN: 43“. Der Countdown lautet „MITTERNACHT IN 00:12:59“.

**Ablauf (≈ 28 s)**
1. **0–2 s:** Bild 0 zeigt den Ergebnis-Text. Großaufnahme Kassenband: zwei Zitronen rollen ins Bild, `countdown/beep` beim Scannen.
2. **2–5 s:** Er (`offer`): „Wie immer.“ Du (Gedanke): „Wie immer?! Das sind … zwei.“
3. **5–8 s, Wendung:** Er schiebt dir den Bon zurück. Insert der Rückseite (`bon`, `flipped`, `glow`): „Die zweite ist für dich. Ich warte draußen bis Mitternacht.“ `heartbeat/pulse`.
4. **8–14 s:** Schlüssel klirren (`chain/rattle`), Ostrowski taucht hinter dir auf (`hips`): „Kein Privatkram, Kasse!“ Er dreht sich an der Tür um und lächelt: „Wie immer.“
5. **14–21 s, Wow:** Ostrowski tippt auf den Überwachungsmonitor. Er zeigt 41 Kacheln aus dem Archiv, jede Nacht dasselbe Bild: Er sitzt bis 6 Uhr draußen auf der Bank, eine Zitrone neben sich (`riser/swell`, Musik setzt aus). Jetzt fängt es an zu regnen (`rain/window`). Ostrowski, leiser: „Kein Privatkram, Kasse.“
6. **21–28 s:** 00:00. Auf dem Monitor steht er auf und geht in den Regen. Auf der Bank liegt nur die Zitrone mit einem Zettel: „Heute nicht wie immer.“ Ostrowski hält dir die Jacke hin (`offer`): „Geh schon, Kasse.“ Dann in ihrem Ton: „Na, Kasse? Hinterher … oder hierbleiben?“

**Umfrage:** **HINTERHER ODER HIERBLEIBEN?** · Knöpfe `HINTERHER` / `HIERBLEIBEN`
(Keine richtige Antwort. Hinterher heißt: mitten in der Nacht losrennen und die Kasse allein lassen. Hierbleiben heißt: Stolz und Schicht behalten. Dazu kommt die Kommentar-Debatte, ob 41 Nächte auf der Bank süß oder seltsam sind; das treibt die Kommentare zusätzlich.)

**Serienmotor:** Die Nachtkasse der 24-h-KAUFHALLE. Jede Nacht um 23:47 kauft er etwas, und der Einkauf ist eine Botschaft: erst zwei Zitronen, dann zwei Tassen, dann ein Regenschirm. Die Kommentar-Mehrheit entscheidet, wie nah ihr euch kommt.
- Ostrowski ist mal Hindernis, mal Komplizin. Nachtkunden sind die Nebenfiguren.
- Das Hinauszögern („kriegen sie sich oder nicht“) trägt 10+ Teile.
- Folgen-Ideen:
  - Teil 2 „HINTERHER“: Du findest ihn auf dem Parkplatz unter der Laterne. Er erklärt die Zitronen mit einem Satz, den **du** vor 41 Nächten zu ihm gesagt hast.
  - Er kauft zwei Tassen. Ostrowski hat an der Kasse schon zwei Teebeutel bereitgelegt.
  - 23:47 vergeht, und er kommt nicht. Stattdessen legt eine Fremde eine einzelne Zitrone aufs Band.

**Länge:** ≈ 28 s · **Kulisse:**
- Sofort im Comic-Look: `checkout`, `aisle`, `display` (Monitor-Kacheln brauchen ein kleines neues Overlay)
- Stil E (wegen der Gesten): Es gibt schon `parking` mit `kind: "night"` (KAUFHALLE-Parkplatz mit Laternen, für die Bank) und `bon` mit `flipped`/`glow`. Neu nötig: Kasseninnenraum `kasse_e` (nachts) und das Requisit Zitrone.
- Richtlinien: keine sexuellen Inhalte, beide erwachsen.

---

## Vergleich und Empfehlung

| | Horror | Thriller | Comedy | Romanze |
|---|---|---|---|---|
| Trend-Stütze | T004, T015, T016 | **T004**, T016, T011 (Countdown) | Meme-Spruch, T011 (steigender dB-Tracker) | T002 (Debatte „süß/seltsam“) |
| Meme-Spruch | „Ist für dich.“ | „Alles gut hier?“ | **„Ruhezeit, Freundchen.“** | „Wie immer.“ |
| Neubau | `treppenhaus` | Gesten-`pose` im Comic oder `nachtbahn` | `treppenhaus` (geteilt) | `kasse_e` oder Comic ohne Gesten |
| 10+ Teile? | ja (Paket-Inhalt) | ja (Haltestellen) | ja (Hausgemeinschaft) | ja, braucht aber sorgfältiges Hinauszögern |

**Vorschlag:**
1. Zuerst `treppenhaus` bauen. Damit stehen Horror und Comedy.
2. Mit **Horror „Der Nachtbote“** starten: stärkster Ergebnis-Hook, „Der Absender bist du“ öffnet die Lücke ab Bild 0.
3. **Comedy** rechtzeitig vor Silvester bringen: höchstes Meme-Potenzial, und das Silvester-Spezial passt zeitlich.
4. Thriller N22 folgt, sobald die Gesten im Comic-Look gehen.

Posting „nach 22 Uhr“ passt zur Klammer, ist aber **nicht belegt**. Als Test markieren, nicht als Erkenntnis eintragen.

---

## Bewertung story-virality-analyst (17.12.2026)

| Rang | Prämisse | Punkte jetzt | mit Änderungen | Hauptproblem |
|---|---|---|---|---|
| 1 | Horror „Der Nachtbote“ | 76 | ≈ 84 | Dilemma ≈ 75/25; „Frau Brandt“ kollidiert mit Kasse-Brandt |
| 2 | Thriller „N22“ | 79 | ≈ 86 | Umfrage passt nicht zum Hook; höchster Produktionsaufwand (Gesten im Comic-Look) |
| 3 | Comedy „Ruhezeit, Freundchen!“ | 73 | ≈ 82 | Dilemma ≈ 85/15 (Petzen am Geburtstag) |
| 4 | Romanze „Wie immer.“ | 68 | ≈ 78 | Dilemma kippt (Ostrowski erlaubt es selbst), ruhiger Hook |

Änderungen:
- Horror: Nachbarin → „Frau Behrens“, Umfrage „BLEIBEN ODER BEHRENS?“; Behrens: „Schätzchen … seit wann machst du dein B so?“ + Briefschlitz in deiner Stimme „Ist von dir.“ (→ 50/50); Bote drückt den Aufkleber von außen an den Türspion. Alternative Umfrage: AUFMACHEN ODER ABHAUEN?
- Thriller: Umfrage „Strickliesel … oder Sonnenbrille?“; Countdown in Echtzeit 00:00:26; zweite Durchsage streichen; N22 fährt um 23:47.
- Comedy: Abmahnung „3. VERSTOSS = KÜNDIGUNG.“; Ende „Messen … oder mitsingen?“; Jos „War nicht ich.“ an den Kühlschrank-Eintrag koppeln.
- Romanze: Ostrowski „Gehst du jetzt, Kasse, gehst du für immer.“; Hook „… UND ER KENNT DEINEN NAMEN.“
- Übergreifend: 23:47 als Kanal-Signatur, eigene Badge-Farbe je Serie, höchstens eine Nebenwendung pro Folge, keine gleichen Namen/Stabreime in parallelen Serien.
