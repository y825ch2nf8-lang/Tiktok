# Solana AI Trader

Ein Bot, der neue Solana-Memecoins findet, sie mit 16 Prüf-Modulen („Agenten") bewertet und – zuerst nur auf
Papier – mit 100 € Startkapital handelt. Er erklärt jede Entscheidung mit Belegen und trennt dabei
**Fakten**, **Verdachtsmomente** und **fehlende Daten**.

Reihenfolge der Ziele: **Kapitalschutz > Sicherheit > Datenqualität > Risikokontrolle > Profitabilität > Geschwindigkeit.**

> **Kein Anlagerat. Kein Gewinnversprechen.** Memecoins können in Minuten wertlos werden. Der Bot startet im
> Paper-Modus (kein echtes Geld). Live-Trading ist gesperrt, bis ein strenges Live-Tor bestanden ist.

---

## Ehrliche Grenzen – bitte zuerst lesen

**Der Backtest war negativ.** Am 21.12.2026 lief der eingebaute Backtest auf echten GeckoTerminal-Kerzen von
9 Trend-Pools (inkl. Gebühren, Slippage und 5 % Rug-Wahrscheinlichkeit je Trade):

| Kennzahl | Ergebnis |
|---|---|
| Trades | 9 |
| Rendite | **−35,2 %** |
| Trefferquote | 11 % (1 Gewinner, +54 %) |
| Profit-Faktor | 0,24 |
| Max. Drawdown | 38,8 % |
| Wahrscheinlichkeit, den Not-Aus (−30 €) zu erreichen (Monte Carlo, 5.000 Pfade) | **63 %** |

Das ist eine kleine Stichprobe und keine Prognose – aber ein klares Signal: Diese Strategie ist **nicht** als
profitabel belegt. Dazu kommen Grenzen, die man kennen muss:

- **Backtest ≠ Bot.** Historische Sicherheits- und Wallet-Daten gibt es nicht. Der Backtest nutzt eine
  vereinfachte Kerzen-Regel; der echte Bot prüft zusätzlich Sicherheit, Wallets und Liquidität.
- **Survivorship-Bias.** GeckoTerminal liefert nur Coins, die heute noch existieren. Echte Ergebnisse sind
  eher schlechter.
- **„Agenten" sind Regeln, keine Magie.** Jeder der 16 Agenten ist ein nachvollziehbares Bewertungsmodul
  (Score, Confidence, Belege). Es gibt kein Sprachmodell, das „errät", ob ein Coin steigt. Der Strategie-Lerner
  schlägt Parameter nur vor, wenn ein Walk-forward-Test stabil besser ist – übernommen wird nur mit deiner Freigabe.
- **Social-Daten fehlen.** Ohne bezahlte X/Telegram-APIs sieht der Bot nur, ob Links existieren, nicht das
  Engagement. Der Agent meldet das als „Fehlt".
- **Smart-Money ist selbst gelernt.** Der Bot merkt sich Wallets, die früher gut verkauft haben. Am Anfang weiß er
  dazu nichts.
- **Öffentlicher Solana-RPC ist langsam und begrenzt.** Mint-/Freeze-Authority kommen zusätzlich von RugCheck.
  Fehlen beide Quellen, wird nicht gekauft. Ein eigener RPC (z. B. kostenloser Tarif eines RPC-Anbieters) über
  `SOLANA_RPC_URL` macht die Prüfung doppelt sicher.
- **Kosten fressen kleine Trades.** Bei 20 € pro Trade kostet ein Kauf + Verkauf realistisch 2–4 % (siehe Kosten).

Maßgeblich sind deshalb **deine eigenen Paper-Ergebnisse über Wochen**, nicht dieser README und nicht ein Video.

---

## Was der Bot macht

1. **Scanner** sucht alle 30 s neue und trendende Pools (GeckoTerminal, DexScreener). Nur Coins, die das
   Launchpad verlassen haben, mit mindestens 20.000 $ Liquidität, höchstens 72 h alt.
2. **Kinderstube:** Neue Coins warten mindestens 45 min und werden alle 5 min neu geprüft – die meisten Rugs
   passieren in der ersten Stunde.
3. **16 Agenten** bewerten: Scanner, Trend, Rug-Detektor, Wale, Smart Money, Social, Volumen, Technik,
   Liquidität, Manipulation, Einstieg, Ausstieg, Portfolio, Risiko, Strategie-Lerner, Endentscheidung.
4. **Harte Tore** vor jedem Kauf: Sicherheitsfreigabe, Datenqualität ≥ 60 %, Liquidität, Risiko-Veto, Marktlage.
   Kritische Sicherheitsbefunde oder fehlende Sicherheitsdaten verhindern jeden Kauf.
5. **Paper-Broker** simuliert Käufe/Verkäufe mit echten Kosten (Pool-Gebühr, Preis-Impact, Slippage,
   Netzwerkgebühr, Token-Konto-Miete).
6. **Ausstieg:** Stop-Loss (höchstens −15 %), Take-Profit +30 % (Hälfte verkaufen), Rest mit Trailing-Stop,
   Zeit-Stopp nach 6 h, Notausstieg bei Liquiditätseinbruch (Rug-Verdacht).

### Risiko-Regeln (config.yaml → `risk`)

| Regel | Wert |
|---|---|
| Startkapital | 100 € |
| Max. pro Trade | 20 € |
| Max. gleichzeitige Positionen | 3 |
| Reserve, die nie investiert wird | 20 € |
| Tagesverlust | 10 € → Pause bis zum nächsten Tag (Europe/Berlin) |
| Gesamtverlust | 30 € → **Not-Aus** (kauft nichts mehr, bis du ihn aufhebst) |
| Verluste in Folge | 3 → 2 h Pause |

---

## Installation

### Variante A: Docker (empfohlen)

Voraussetzung: Docker Desktop (oder Docker Engine mit Compose).

```bash
cd solana_ai_trader
cp .env.example .env          # POSTGRES_PASSWORD setzen, Rest kann leer bleiben
docker compose up -d --build
```

- Dashboard: <http://localhost:3000>
- API: <http://localhost:8000/api/state> · Metriken (Prometheus): <http://localhost:8000/metrics>
- Steuer-Token für den Not-Aus-Knopf: `docker compose exec backend cat data/api_token`
  (oder selbst in `.env` als `API_TOKEN` setzen)
- Logs: `docker compose logs -f backend`
- Stoppen: `docker compose down` (Daten bleiben in den Volumes; `down -v` löscht alles)

Alle Ports sind nur auf deinem Rechner erreichbar (127.0.0.1). Beim allerersten Start holt der Bot den
EUR/USD-Kurs, damit 100 € wirklich 100 € sind; ohne Internet dauert der Start etwa eine Minute und nutzt
dann einen Ersatzkurs.

### Variante B: ohne Docker

Voraussetzungen: Python 3.11+ und Node.js 20+.

```bash
# Backend
cd solana_ai_trader/backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m app run                # echte Marktdaten, Paper-Modus, SQLite in data/trader.db

# Dashboard (zweites Terminal)
cd solana_ai_trader/dashboard
npm install
npm run dev                      # http://localhost:3000
```

Ohne Docker nutzt der Bot SQLite und einen internen Event-Bus. Postgres/Redis gehen auch lokal:
`DATABASE_URL=postgresql+asyncpg://user:pass@localhost:5432/trader` und `REDIS_URL=redis://localhost:6379/0`.

### Erst mal nur gucken: Demo-Modus

```bash
cd solana_ai_trader/backend && python -m app demo     # Zufallsmarkt, kein Internet nötig
```

Der Demo-Markt enthält absichtlich Rugs, Pump-and-Dumps und unsichere Coins – so siehst du Notausstiege,
Sperren und Pausen in Aktion. Alle Kurse sind erfunden (das Dashboard zeigt „Demo-Daten").

---

## Befehle

Alle im Ordner `backend` mit `python -m app <befehl>`:

| Befehl | Was er tut |
|---|---|
| `run` | Bot + API mit echten Marktdaten (Paper) |
| `demo [--speed 1] [--seed 7]` | Bot + API mit Demo-Markt |
| `scan-once [--limit 10]` | einmal scannen und analysieren, **nichts kaufen** |
| `check <mint>` | einen bestimmten Coin prüfen, mit allen Belegen, nichts kaufen |
| `backtest --source geckoterminal [--pools 10]` | Backtest + Monte Carlo + Walk-forward (`--source recorder` nutzt deine eigenen Aufzeichnungen) |
| `gate` | Live-Tor prüfen und jeden Punkt erklären |

---

## Dashboard

| Reiter | Inhalt |
|---|---|
| Markt | SOL/BTC, Marktlage (Regime) und wie sie die Strategie anpasst, Trend-Token, Kinderstube, Datenquellen |
| Agenten | letzter Bericht jedes Agenten, alle Entscheidungen mit Begründung; Klick auf einen Coin zeigt jeden Beleg |
| Trading | offene Positionen (Schließen-Knopf), Limit-Orders, abgeschlossene Trades, jede Ausführung mit Gebühren |
| Sicherheit | Rug-Risiko, Sperren, Befunde getrennt nach Fakt / Verdacht / Fehlt |
| Portfolio | Kapital in €, Verlauf mit Start- und Not-Aus-Linie, wie viel der Tages-/Gesamtgrenze verbraucht ist |
| Strategie | letzter Backtest, Parameter-Vorschläge (Freigeben/Ablehnen), Live-Tor-Checkliste |

Der rote **Not-Aus** oben stoppt alle Käufe sofort. Offene Positionen werden weiter mit Stop-Loss überwacht;
„Alle schließen" im Reiter Trading verkauft sofort. Beim ersten Steuerbefehl fragt das Dashboard einmal nach dem
API-Token und merkt ihn sich nur in diesem Browser.

---

## Konfiguration

- **`backend/config.yaml`** – alle Schwellen: Risiko, Kinderstube, Ausstiege, Sicherheits-Risikomatrix,
  Gebühren, Entscheidungs-Gewichte, Marktlage-Profile, Live-Tor, Backtest. Jede Zeile ist kommentiert.
- **`.env`** – Geheimnisse und Verbindungen (Vorlage: `.env.example`). Nie committen, nie im Video zeigen.

| Variable | Zweck |
|---|---|
| `POSTGRES_PASSWORD` | Datenbank-Passwort (Docker) |
| `API_TOKEN` | Token für Steuerbefehle; leer = wird erzeugt |
| `SOLANA_RPC_URL` | eigener Solana-RPC (empfohlen) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Alarme aufs Handy (Kauf, Verkauf, Rug-Notausstieg, Pause, Not-Aus) |
| `JUPITER_API_KEY`, `LIVE_TRADING_CONFIRM`, `SOLANA_KEYPAIR_PATH` | nur für Live (siehe unten) |
| `DATABASE_URL`, `REDIS_URL`, `API_HOST`, `API_CORS_ORIGINS`, `TRADER_CONFIG` | Betrieb ohne Docker/Spezialfälle |

Strategie-Änderungen passieren nie unkontrolliert: Der Strategie-Lerner erzeugt höchstens einen **Vorschlag**
(nur wenn Walk-forward auf ungesehenen Daten stabil besser ist und genug Trades hat). Übernommen wird er nur
per Klick auf „Freigeben" – und nur im Paper-Modus.

---

## Backtest

```bash
python -m app backtest --source geckoterminal --pools 10   # echte Kerzen (ca. 3 min wegen API-Limits)
python -m app backtest --source recorder                   # deine eigenen Aufzeichnungen (nach einigen Tagen Betrieb)
```

Enthalten: Kauf erst zum Eröffnungskurs der **nächsten** Kerze (kein Blick in die Zukunft), Stop vor
Take-Profit in derselben Kerze, Kurslücken zum Eröffnungskurs, dieselben Gebühren wie der Paper-Broker,
zufällige Rug-Szenarien, Monte Carlo (Reihenfolge der Trades gemischt, inkl. Not-Aus) und Walk-forward
(Parameter nur auf vergangenen Daten gewählt, auf späteren getestet). Das Ergebnis erscheint im Reiter Strategie.

---

## Kosten

- **Software:** kostenlos. Alle genutzten Datenquellen (DexScreener, GeckoTerminal, RugCheck, Solana-RPC) haben
  kostenlose Zugänge – mit Limits.
- **Paper-Trading:** kostet nichts.
- **Live (nur nach Live-Tor), je Kauf + Verkauf eines 20-€-Trades:**
  - Pool-Gebühr: meist 0,25–0,30 % je Richtung
  - Preis-Impact und Slippage: ca. 0,5–3 % je Richtung (bei dünner Liquidität mehr; über 8 % Gesamtkosten kauft der Bot nicht)
  - Netzwerk- und Prioritätsgebühr: ca. 0,0001 SOL je Transaktion (Bruchteile eines Cents bis wenige Cent)
  - Token-Konto-Miete: ca. 0,002 SOL beim ersten Kauf, wird beim vollständigen Verkauf erstattet
  - **Realistisch 2–4 % pro Hin- und Rückweg** – ein Trade muss also erst diese Kosten verdienen.
- Strom/Rechner: Der Bot soll durchgehend laufen (z. B. auf einem alten Laptop oder kleinen Server).

---

## Live-Tor (Live-Trading)

**Empfehlung: erst gar nicht.** Wenn überhaupt, dann erst nach Wochen positiver Paper-Ergebnisse und nur mit Geld,
dessen Totalverlust dich nicht stört.

Live geht nur, wenn **alle** Punkte erfüllt sind (`python -m app gate` zeigt den Stand, ebenso der Reiter Strategie):

| Prüfung | Bedingung |
|---|---|
| Config | `live.enabled: true` in `config.yaml` |
| Bestätigung | `LIVE_TRADING_CONFIRM="ICH KENNE DAS RISIKO"` (genau dieser Satz) |
| Paper-Dauer | mindestens 14 Tage Paper-Trading |
| Paper-Trades | mindestens 30 abgeschlossene Paper-Trades |
| Gewinn | Paper-Ergebnis positiv |
| Profit-Faktor | mindestens 1,2 |
| Drawdown | höchstens 25 % |
| Paper-Positionen | keine offenen Paper-Positionen beim Umschalten |
| Schlüssel | `SOLANA_KEYPAIR_PATH` zeigt auf eine gültige Schlüsseldatei, die nur du lesen kannst (Rechte 600) |
| Jupiter-API-Key | `JUPITER_API_KEY` gesetzt (kostenlos über portal.jup.ag) |
| Jupiter-Endpunkte | gegen die offizielle Jupiter-Schnittstellenbeschreibung geprüft |
| Kapitaldeckel | höchstens `live.max_capital_eur` (100 €) werden genutzt, der Rest im Wallet wird ignoriert |

Besteht das Tor nicht, bleibt der Bot automatisch im Paper-Modus. Das Dashboard kann Live **nicht** einschalten.

**Schlüssel sicher halten:**

1. Ein **neues, eigenes Wallet nur für den Bot** anlegen (`solana-keygen new -o keypair.json`). Nie dein
   Haupt-Wallet. Darauf nur das Handelskapital in **USDC** plus etwas SOL für Gebühren.
2. `chmod 600 keypair.json` – der Bot verweigert Dateien, die andere lesen können.
3. Die Datei nie committen, hochladen, in Chat/Video zeigen. Der Bot zeigt den Schlüssel nirgends an.
4. Docker: Datei nach `solana_ai_trader/secrets/keypair.json` legen, Besitzer auf die Container-UID setzen
   (`sudo chown 10001 secrets/keypair.json`), die Zeile im `docker-compose.yml` einkommentieren und
   `SOLANA_KEYPAIR_PATH=/run/secrets/keypair.json` setzen.

Im Live-Modus gelten dieselben Risiko-Regeln und derselbe Not-Aus. Verkäufe werden nie wegen Preis-Impact
blockiert (raus kommt man immer), Käufe schon. Unklare Transaktionen werden nicht blind wiederholt.

---

## Überwachung

- **Dashboard** mit Live-Ereignissen über WebSocket
- **Prometheus-Metriken** unter `/metrics` (Kapital, Drawdown, Risiko-Status, offene Positionen, Fehler je Datenquelle)
- **Logs** als JSON in der Konsole und in `data/trader.log`
- **Telegram-Alarme** (optional) bei Kauf, Verkauf, Rug-Notausstieg, Pause und Not-Aus

---

## Tests

```bash
cd solana_ai_trader/backend
python -m pytest -q                           # schnelle Tests, ohne Netzwerk

# Integration: echtes Postgres + Redis (+ optional echte APIs)
TEST_DATABASE_URL=postgresql+asyncpg://trader:trader@localhost:5432/trader_test \
TEST_REDIS_URL=redis://localhost:6379/0 \
TEST_INTERNET=1 \
python -m pytest -m integration -q

cd ../dashboard && npm run typecheck && npm run build
```

---

## Projektstruktur

```
solana_ai_trader/
├── docker-compose.yml, .env.example
├── backend/
│   ├── config.yaml              alle Schwellen
│   ├── app/
│   │   ├── data/                Clients: DexScreener, GeckoTerminal, RugCheck, Solana-RPC, Jupiter
│   │   ├── agents/              16 Agenten + Marktlage
│   │   ├── engine/              Orchestrator, Kinderstube, Risk-Engine, Paper-/Live-Broker, Live-Tor
│   │   ├── backtest/            Simulator, Monte Carlo, Walk-forward
│   │   ├── storage/             Datenbank (Postgres/SQLite)
│   │   ├── api/                 REST, WebSocket, Token-Schutz
│   │   └── demo.py              Demo-Markt
│   └── tests/
└── dashboard/                   Next.js-Dashboard
```

Design und Plan: `docs/superpowers/specs/2026-12-21-solana-ai-trader-design.md`,
`docs/superpowers/plans/2026-12-21-solana-ai-trader.md`.

## Fehlerbehebung

| Problem | Lösung |
|---|---|
| Dashboard: „Keine Verbindung zum Bot" | Läuft das Backend? `curl localhost:8000/api/health` |
| „API-Token ist falsch" | Token aus `data/api_token` bzw. `API_TOKEN` neu eingeben |
| Viele Fehler bei `api.mainnet-beta.solana.com` | öffentlicher RPC überlastet → eigenen `SOLANA_RPC_URL` setzen |
| Keine Käufe | normal: Sicherheit, Datenqualität, Score und Marktlage müssen alle passen; Gründe stehen im Reiter Agenten |
| Status „Pause" | Tagesverlust oder Verlustserie erreicht – endet automatisch |
| Status „Not-Aus" | Gesamtverlust erreicht oder manuell ausgelöst – nur du kannst ihn aufheben |
