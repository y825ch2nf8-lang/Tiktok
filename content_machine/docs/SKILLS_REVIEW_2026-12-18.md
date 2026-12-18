# GitHub-Skill-Suche (18.12.2026): was geprüft, geladen, verworfen

Alles unten wurde **vor der Übernahme gelesen** (SKILL.md plus Skripte). Heruntergeladener Code gilt als unvertrauenswürdig. Geladen wurde nur, was klein, offline und nachvollziehbar ist.

## Geladen

| Skill | Quelle (Lizenz) | Was übernommen wurde | Was bewusst nicht |
|---|---|---|---|
| `tts-director` | aligh98/tts-director (MIT) | SKILL.md, kostenloser Linter `tag_lint.py` (+`reading.py`), Tag-Katalog, englische Delivery-Regeln | `ab.py` (ruft ElevenLabs per API-Key auf, verbraucht Credits), persische Referenzen |

Gelesen: `tag_lint.py` und `reading.py` komplett. Sie nutzen nur Standardbibliothek, machen keine Netzwerkzugriffe und schreiben höchstens `SKRIPT.approved.json` neben das Skript. **Der Linter wurde in dieser Sitzung noch nicht ausgeführt** (der Lauf wurde vom Berechtigungs-Check abgelehnt). Er ist also gelesen, aber ungetestet.

Nutzen für uns: Tag-Budget für ElevenLabs v3 (ca. 1 Tag pro 3–4 Sätze, Lacher selten), „Flüstern braucht danach einen Lift“, kein SSML bei v3. Grenze: Der Linter ist für Ein-Sprecher-Reels auf Englisch/Persisch gebaut. Für deutsche Dialogfolgen taugen nur die Tag-Regeln (`--lang en --no-beats`), die Register-/Interjektionsregeln nicht.

## Nur gelesen, Erkenntnisse übernommen (nicht installiert)

**alchaincyf/huashu-art-motion (MIT, 144 MB, chinesisch)**: Kein Install, weil: auf Remotion/Playwright/uv-Pipeline zugeschnitten, Sprach-Klonen und Bild-KI über fremde APIs, Stilkarten wie „Rick & Morty“/„South Park“ (kollidiert mit unserer Regel „keine Nachbauten von Shows“). Brauchbar sind die Gedanken:

- **Story-/Storytime-Animation (y4):** Pose-to-pose. Schnell zwischen Posen schneiden (~0,1 s), dann **0,4–0,7 s stehen lassen**. Gemessen an einem erfolgreichen Storytime-Kanal: ~70 % der Frames sind völlig statisch. Mund nur in groben Schritten (3 Formen, alle 1/12 s) statt weich.
- **Pointe = Schnitt auf Reaktions-Nahaufnahme** (Gesicht füllt das Bild, Hintergrund weg, dunkle Vignette) **oder Gegenteil: große Totale**, Figur winzig („hilflos“ ist selbst der Witz).
- **Kameraregeln:** Zoom nicht bei jedem Schnitt. Schnelle Zooms/Einschläge nur für Pointe und Zahl (höchstens ein Drittel der Schnitte). Nie drei Zooms hintereinander nach innen; auf einen Zoom folgt Aufzieher, Schwenk oder harter Schnitt. Wer jede Szene gleich langsam anschiebt, bekommt „PowerPoint-Gefühl“.
- **Sechs Fehlerbilder:** Folien-Optik, Vorlage kopiert, kein konkretes Objekt, tote Hintergründe, selbst malen statt echtes Material, KI-Look (Blau-Violett-Verlauf). Eine Stilfarbpalette pro Film.

Konkret für unseren Stil-E-Renderer (Idee, noch nicht umgesetzt): Zoom-Rhythmus prüfen, Reaktions-Close-up bei der Pointe, Totale als Gag. Das wäre eine eigene Aufgabe im `animator`-Agenten.

**Tejashmakwana/motionmaxxing (Apache-2.0)**: Für Marken-/Produktfilme (Launch-Videos). Nicht für Story-Cartoons. Nur die Faustregel „Betonung sparsam: höchstens ein Viertel der Beats sind ‚der Punkt‘“ ist übertragbar.

## Nicht geprüft/verworfen

Alles, was Bezahldienste oder fremde Modelle ansteuert (scenario-labs, vargHQ, imagegen/voice-Skripte in motionmaxxing), große Sammlungen (alirezarezvani/claude-skills mit 410 Skills, awesome-Listen) und LinkedIn-/Business-Skills. Begründung: Nutzen für 25–30-s-POV-Cartoons unklar, Prüfaufwand hoch, Risiko durch Fremdcode.

## Offen

- `NVIDIA/skillspector` wurde geklont (Apache-2.0), aber **nicht installiert oder ausgeführt**. Installation zieht Drittpakete (Python 3.12+, YARA). Wenn gewünscht, später mit `--no-llm` (rein statisch, ohne API-Key).
- `anthropics/skills` und `remotion-dev/skills` liegen lesbar geklont, nichts davon ist installiert.
