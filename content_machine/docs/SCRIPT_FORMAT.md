# script.json – Format

Das Skript ist die Schnittstelle zwischen dem **script-writer**-Agenten (oder der Anthropic-API / Offline-Vorlage)
und der Produktionspipeline. Vollständiges Beispiel: [`examples/kraken_script.json`](../examples/kraken_script.json).

```json
{
  "topic": "Warum Kraken drei Herzen haben",
  "title": "Warum Kraken drei Herzen haben",
  "hook_style": "shock",            // question | shock | number | myth | story | you  (für den Lernprozess)
  "category": "Natur",              // Psychologie, Wissenschaft, Geld, Technik, Geschichte, Natur, Körper, KI …
  "music_mood": "curious",          // curious | dark | upbeat
  "hook_variants": ["…", "…"],      // Alternativen (A/B-Tests)
  "sources": ["…"],                 // Pflicht für jede Zahl/Behauptung
  "scenes": [ { … }, … ]            // 6-14 Szenen
}
```

## Szene

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `text` | ja | Gesprochener Text (so schreiben, wie er ausgesprochen werden soll) |
| `layout` | ja | `hook`, `fact`, `number`, `list`, `compare`, `chart`, `quote`, `cta` |
| `headline` | empfohlen | Große Bildschirm-Zeile, max. 4 Wörter |
| `sub` | – | Kleine Zeile darunter (`fact`, `quote`); bei `cta` Button-Text |
| `number` | bei `number` | z. B. `"500 Mio."`, `"86 %"`, `"1.200"` – wird hochgezählt |
| `items` | bei `list`/`compare`/`chart` | `list`: 2-5 Punkte (erscheinen, wenn ihr erstes Wort gesprochen wird); `compare`: genau 2, Format `"Label: Detail"`; `chart`: Balken-Beschriftungen |
| `values` | bei `chart` | Zahlen, gleich viele wie `items` |
| `icon` | – | brain, heart, money, clock, eye, bolt, globe, question, warning, star, rocket, chart, check, cross |
| `sfx` | – | `impact` (Bass-Schlag + Kamera-Shake), `riser` (Spannung vor der nächsten Szene), `ding`, `pop`; Whoosh auf Schnitten kommt automatisch |
| `emphasis` | – | Wörter, die in den Untertiteln farbig hervorgehoben werden |
| `visual_prompt` | – | Englischer Bild-Prompt für ComfyUI/OpenAI (ohne Text im Bild) |

Prüfen: `python -m fcm analyze datei.json` (Validierung + Viralitäts-Score).
