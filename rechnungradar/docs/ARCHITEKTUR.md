# Aufbau von RechnungRadar AI

Für alle, die den Code ändern oder prüfen wollen. Die Einrichtung steht in der [README](../README.md).

## Schichten

```
src/app         Seiten und Server-Schnittstellen (Next.js). Hier steht so wenig wie möglich.
src/features    Oberfläche pro Bereich: Startseite, Projekte, Dokumente, Prüfung, Aufgaben, Berichte …
src/components  Bausteine ohne Fachwissen: Knöpfe, Dialoge, Diagramme
src/data        Datenzugriff hinter einer Schnittstelle (repository.ts)
src/domain      Fachlogik ohne Oberfläche: Summen, Fristen, Berichte, Begriffe
src/analysis    Regelprüfung, Abgleich von Texten, Zusammenführen mit dem KI-Ergebnis
src/extraction  Lesen von PDF, Word, Excel und E-Mail
src/export      PDF-Berichte, CSV, Datenexport
src/server      Nur auf dem Server: OpenAI, Sitzungen, Schwärzen
preview         Die Demo als reine Webseite ohne Server, gebaut aus denselben Dateien
supabase        Datenbankmodell, Zugriffsregeln, Funktionen, E-Mail-Vorlagen
video           Pitch-Video als eigenes Remotion-Projekt, unabhängig von der App
```

`src/data/repository.ts` beschreibt alles, was die App mit Daten tun kann. Dahinter stehen zwei vollständige Umsetzungen: `SupabaseRepository` für echte Konten und `DemoRepository`, das alles im Browser speichert. Die Demo ist deshalb keine Attrappe, sondern dieselbe App mit anderem Speicher. `tests/vertrag.ts` prüft beide mit denselben Tests.

## Der Ablauf in vier Schritten

`src/domain/flow.ts` ist die einzige Stelle, die weiß, wo ein Projekt steht und was als Nächstes kommt. Startseite, Projektliste, Schrittanzeige und Knöpfe fragen alle dort nach, darum widersprechen sie sich nie. Welche Dokumente fehlen, sagt `src/domain/readiness.ts`, was in den Vergleich eingeht, `src/domain/chain.ts`.

Der aktuelle Schritt steht in der Adresse (`?schritt=dokumente`). Neu laden, zurück und geteilte Links funktionieren deshalb wie erwartet.

Fehlermeldungen stehen gesammelt in `src/data/messages.ts`. Jede sagt, was passiert ist und was hilft.

## So läuft eine Prüfung

1. **Hochladen:** Der Browser prüft Dateityp und Größe am Inhalt, liest den Text aus und speichert Datei und Text. Ausgelesen wird nie auf einem fremden Server.
2. **Starten:** `POST /api/pruefung` mit der Projekt-ID. Der Server arbeitet mit der Sitzung des Nutzers, die Zugriffsregeln der Datenbank gelten also auch hier.
3. **Regelprüfung:** läuft immer. Sie vergleicht Positionen, Mengen, Preise und Stunden und liest Zusatzwünsche aus E-Mails.
4. **KI-Prüfung:** läuft, wenn ein OpenAI-Schlüssel hinterlegt ist. Vorher ersetzt `src/server/redact.ts` IBAN, E-Mail-Adressen, Telefon- und USt-Nummern durch Platzhalter. Namen und Anschriften bleiben im Text. Die Antwort muss einem festen Schema folgen.
5. **Zitate nachschlagen:** Jedes Zitat der KI wird im Original gesucht. Steht es dort nicht wörtlich, sinkt die Sicherheit auf höchstens 45 Prozent, und der Hinweis sagt das auch.
6. **Zusammenführen:** Doppelte Funde fallen weg. Entschiedene Hinweise kommen nicht wieder. Offene werden ersetzt, frühere KI-Hinweise aber nur, wenn die KI wieder mitgeprüft hat.
7. **Entscheiden:** Nur Menschen ändern den Status. Wer wann entschieden hat, trägt die Datenbank ein.

Dokumente sind für die KI nur Daten. Anweisungen, die jemand in ein Dokument schreibt, soll sie melden statt befolgen. Eine Garantie dafür gibt es bei keinem Sprachmodell. Darum kann ein KI-Ergebnis nichts auslösen: Es erscheint als offener Hinweis und wartet auf eine Entscheidung.

## Zahlen

Überall in der App gelten dieselben Definitionen (`src/domain/stats.ts`, `src/domain/report.ts`):

| Begriff | Bedeutung |
|---|---|
| Potenzielles Volumen | Summe der **offenen** Hinweise, bei denen zu wenig berechnet wurde. Unklare stehen getrennt daneben. |
| Bestätigt | Summe der bestätigten Beträge. Der Nutzer kann den Betrag beim Bestätigen anpassen. |
| Korrektur | Bestätigter Hinweis, bei dem zu **viel** berechnet wurde. Erscheint negativ und zählt nicht zum Volumen. |
| Geprüft | Für das Projekt ist mindestens eine Prüfung durchgelaufen. |
| Monat im Bericht | Gefunden zählt nach Funddatum, bestätigt nach Entscheidungsdatum. |

Alle Beträge sind netto.

## Datenbank

Jede Zeile gehört zu genau einem Unternehmen. Zusammengesetzte Fremdschlüssel verhindern, dass zum Beispiel ein Dokument an einem Projekt eines anderen Unternehmens hängt.

| Rolle | Darf |
|---|---|
| Inhaber | alles, auch das Unternehmen löschen. Einer muss immer bleiben. |
| Verwaltung | Team einladen und Rollen vergeben, aber keine Inhaber ändern |
| Mitarbeit | Projekte, Dokumente, Prüfungen, Aufgaben. Projekte löschen nur, wer sie angelegt hat. Dokumente löschen nur, wer sie hochgeladen oder das Projekt angelegt hat. |

- **Row Level Security** ist auf jeder Tabelle eingeschaltet. Ohne ausdrückliche Erlaubnis geht nichts, ohne Anmeldung gar nichts.
- **Spaltenrechte:** Bei Hinweisen lässt sich nur die Entscheidung ändern, nie der Befund.
- **Hinweise** entstehen nur über Datenbankfunktionen.
- **Einladungen** speichern nur einen Prüfwert des Codes, gelten sieben Tage und einmal.
- **Stundenlimit:** 30 KI-Prüfungen pro Unternehmen und pro Person. Der Zähler liegt getrennt, damit Löschen ihn nicht zurücksetzt.

## Sicherheit

| Risiko | Schutz |
|---|---|
| Schlüssel im Browser | Geheimnisse liest nur `src/server`. Ein geheimer Supabase-Schlüssel wird erkannt und abgelehnt. |
| Eingeschleuste Skripte | Content-Security-Policy mit Einmal-Kennung pro Anfrage (`src/proxy.ts`), kein eingefügtes HTML |
| Anfragen von fremden Seiten | SameSite-Cookies und Prüfung der Herkunft an den Schnittstellen |
| Weiterleitung auf fremde Seiten | `safeNextPath` lässt nur Ziele in der App zu |
| Präparierte Dateien | Prüfung am Inhalt, keine Makros, Obergrenze beim Entpacken, keine externen Verweise in XML |
| Formeln in CSV-Dateien | Text, der wie eine Formel beginnt, wird entschärft |
| Zugriff auf Dateien | Privater Speicher, Pfad enthält Unternehmen und Projekt, dieselben Regeln wie bei den Daten |

Ein Konto lässt sich erst löschen, wenn die Person zu keinem Unternehmen mehr gehört. Das gilt auch beim Löschen über das Supabase-Dashboard: Beim letzten Inhaber muss zuerst das Unternehmen weg.

## Entscheidungen

- **Auslesen im Browser statt auf dem Server.** Dokumente gehen an keinen weiteren Dienst, und eine kaputte Datei kann den Server nicht lahmlegen. Nachteil: Sehr große PDFs dauern auf alten Handys länger.
- **Regeln und KI zusammen.** Regeln rechnen zuverlässig, die KI versteht Sätze. Fällt die KI aus, bleibt die App nutzbar.
- **Werte aus der Umgebung zur Laufzeit.** Dieselbe gebaute Version läuft mit und ohne Supabase. Dafür entsteht jede Seite pro Anfrage.
- **Schrift und Beispieldateien liegen im Projekt.** Der Browser lädt nichts von fremden Servern.
