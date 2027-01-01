# RechnungRadar AI

RechnungRadar vergleicht Angebot, Auftrag, Änderungswünsche, E-Mails, Stundennachweise und Schlussrechnung eines Projekts. Die App zeigt, was vielleicht vergessen wurde, und belegt jeden Hinweis mit der Stelle im Dokument. Entscheiden muss immer ein Mensch: bestätigen, ablehnen oder als unklar markieren. Die App verschickt nie eine Rechnung.

## In vier Schritten

1. **Projekt anlegen:** Projektname und Kunde genügen.
2. **Dokumente hinzufügen:** Angebot, Auftrag, Änderungen, Stunden und Rechnung, gern alle auf einmal. Die App erkennt selbst, was was ist.
3. **KI-Prüfung starten:** Die Dokumente werden miteinander verglichen.
4. **Hinweise entscheiden:** Zu jedem Hinweis sehen Sie Fundstelle, Grund, Betrag und Sicherheit. Danach gibt es einen Prüfbericht als PDF oder eine Liste als CSV.

Die Startseite zeigt immer, was als Nächstes zu tun ist, und führt mit einem Knopf dorthin.

## Sofort ausprobieren

Sie brauchen [Node.js](https://nodejs.org) ab Version 22.13.

```bash
cd rechnungradar
npm install
npm run dev
```

Öffnen Sie <http://localhost:3000> und wählen Sie **Demo starten**. Die Demo braucht keine Zugangsdaten. Sie enthält zwei erfundene Unternehmen mit Projekten und echten Beispieldateien (PDF, Word, Excel, E-Mail). Alles, was Sie dort ändern, bleibt in Ihrem Browser. Für ein eigenes Projekt bietet Schritt 2 Beispieldokumente an, falls Sie gerade keine zur Hand haben.

Die Prüfung in der Demo rechnet mit der eingebauten Regelprüfung, ohne KI-Dienst und ohne Kosten.

## Mit echten Daten arbeiten

Kopieren Sie zuerst die Vorlage für die Zugangsdaten:

```bash
cp .env.example .env.local
```

### 1. Supabase einrichten (Login, Datenbank, Dateispeicher)

1. Legen Sie auf [supabase.com](https://supabase.com) ein Projekt an. Wählen Sie eine Region in der EU, zum Beispiel Frankfurt.
2. Spielen Sie die Datenbank ein. Die Projektkennung steht in den Projekteinstellungen.

   ```bash
   npx supabase login
   npx supabase link --project-ref IHRE-PROJEKTKENNUNG
   npx supabase db push --remote
   ```

   Ohne Kommandozeile geht es auch: Führen Sie die vier Dateien aus `supabase/migrations` nacheinander im SQL-Editor von Supabase aus.
3. Unter **Authentication → URL Configuration**:
   - Site URL: die Adresse Ihrer App, zum Testen `http://localhost:3000`
   - Redirect URLs: dieselbe Adresse mit `/**` am Ende
4. Unter **Authentication → Emails** fügen Sie die Vorlagen aus `supabase/templates` ein: `bestaetigen.html` bei „Confirm signup“, `passwort.html` bei „Reset password“. Ohne diese Vorlagen funktionieren die Links nur in dem Browser, in dem sie angefordert wurden.
5. Hinterlegen Sie dort auch einen eigenen E-Mail-Server (SMTP). Der eingebaute Versand von Supabase ist nur zum Ausprobieren gedacht.
6. Setzen Sie die Mindestlänge für Passwörter auf 10 Zeichen. So steht es auch in der App.
7. Tragen Sie Projektadresse und **veröffentlichbaren** Schlüssel (Publishable Key) in `.env.local` ein. Den geheimen Schlüssel (Secret Key) braucht die App nicht, und sie weigert sich, ihn zu benutzen.

### 2. OpenAI einrichten (KI-Prüfung)

1. Erstellen Sie bei OpenAI einen API-Schlüssel und setzen Sie dort ein monatliches Kostenlimit.
2. Tragen Sie ihn als `OPENAI_API_KEY` in `.env.local` ein und starten Sie die App neu.
3. Unter **Einstellungen → Verbindungen** sehen Sie, ob Supabase und OpenAI erreichbar sind.

Ohne Schlüssel arbeitet die Regelprüfung weiter. Fällt die KI aus, zeigt die App das an und liefert das Ergebnis der Regelprüfung.

| Wert in `.env.local` | Wozu | Pflicht |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Adresse Ihres Supabase-Projekts | für echte Konten |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Veröffentlichbarer Schlüssel | für echte Konten |
| `OPENAI_API_KEY` | KI-Prüfung, bleibt auf dem Server | nein |
| `OPENAI_MODEL` | Anderes Modell als in `src/server/openai.ts` | nein |
| `OPENAI_BASE_URL` | Andere Adresse, etwa ein EU-Endpunkt | nein |
| `ALLOW_DEMO_AI` | `true` erlaubt KI in der Demo, **ohne Login und auf Ihre Kosten** | nein |

### 3. Veröffentlichen

Die App läuft überall, wo Node.js läuft: `npm run build`, dann `npm start`. Bei Anbietern wie Vercel geben Sie als Stammverzeichnis `rechnungradar` an und tragen die Werte aus der Tabelle dort ein. Prüfen Sie, ob der Tarif geschäftliche Nutzung erlaubt und Anfragen von zwei bis fünf Minuten zulässt, denn so lange kann eine KI-Prüfung dauern.

Danach ändern Sie in Supabase die Site URL und die Redirect URLs auf Ihre neue Adresse.

## Tests

```bash
npm run typecheck && npm run lint
npm test                 # Rechenregeln, Dateileser, Exporte, KI-Anbindung
npx playwright install chromium   # nur beim ersten Mal
npm run build
npm run test:browser     # Demo im echten Browser, Handy und Desktop
```

`npm run vorschau` baut die Demo zusätzlich als reine Webseite ohne Server nach `preview/dist`, zum Beispiel zum Zeigen. `npm run test:vorschau` spielt darin dieselben Abläufe durch.

Mit Docker laufen zusätzlich die Tests gegen eine echte lokale Supabase, also Zugriffsrechte, Anmeldung, E-Mails und Team:

```bash
npx supabase start
npm run test:datenbank
npm run test:konto
```

Die OpenAI-Anbindung prüfen die Tests mit einem nachgebauten Server. Mit einem echten Schlüssel wurde sie noch nicht ausprobiert.

## Pitch-Video

Im Ordner [`video`](video/README.md) liegt der Film zur App: 79 Sekunden, quer und hochkant, gerendert mit Remotion aus Aufnahmen der laufenden Anwendung. Fertige Dateien stehen in `video/fertig`, Ablauf und Sprechertext im [Storyboard](video/STORYBOARD.md). Der Ordner ist ein eigenes Projekt mit eigenen Paketen, die App braucht ihn nicht.

## Vor dem Einsatz mit echten Kunden

Diese Punkte kann die App nicht für Sie erledigen:

- **Rechtliches:** Impressum, Datenschutzerklärung und AGB einbauen. Mit Supabase, OpenAI und Ihrem Hoster je einen Vertrag zur Auftragsverarbeitung schließen.
- **KI mit eigenen Dokumenten testen:** Vergleichen Sie bei einigen abgeschlossenen Projekten, ob die Hinweise stimmen.
- **Sicherungen:** In Supabase tägliche Backups einschalten und einmal zurückspielen.

Das gibt es noch nicht:

- Texterkennung für eingescannte PDFs. Die App erkennt Scans, und Sie können den Text von Hand einfügen.
- Die alten Formate `.doc` und `.xls`. Bitte als `.docx`, `.xlsx` oder PDF speichern.
- E-Mail-Versand für Einladungen. Die App erzeugt einen Link, den Sie selbst verschicken.
- Bezahlung und Tarife für Ihre Kunden.

Wie die App aufgebaut ist und warum, steht in [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md).
