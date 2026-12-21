# Design: Solana AI Trader („früh, aber geprüft“)

Stand: 21.12.2026 · Status: vom Nutzer freigegeben (Ansatz B + Grundeinstellungen)

## 1. Absicht und Warum

Der Nutzer möchte ausprobieren, ob ein autonomes, nachvollziehbares Trading-System für Solana-Memecoins
mit 100 € Startkapital funktionieren kann. Das Risiko ist ihm bewusst. Es geht ums Ausprobieren und
Lernen, nicht um ein Profitversprechen. Reihenfolge der Prioritäten (vom Nutzer):

**Kapitalschutz > Sicherheit > Datenqualität > Risikokontrolle > Profitabilität > Geschwindigkeit.**

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele (Etappe 1 – dieser Bau)**
- Neue Solana-Token früh erkennen, aber erst nach einer Wartezeit und bestandenen Prüfungen bewerten.
- 16 spezialisierte Analyse-Agenten + Markt-Regime-Erkennung, jeder mit Score, Confidence,
  Datenqualität und Belegen, getrennt nach **Fakt / Verdacht / fehlt**.
- Finale Entscheidung BUY / SELL / HOLD / WATCH / REJECT mit Begründung.
- Paper-Trading mit 100 € Spielgeld zu echten Kursen, realistischem Gebühren- und Slippage-Modell.
- Risk-Engine mit Veto, Limits, Verlustserien-Pause und Not-Aus.
- Dashboard (Markt, Agenten, Trading, Sicherheit, Portfolio, Strategie).
- Aufzeichnung der Marktdaten ab Tag 1 + Backtests (Gebühren, Slippage, Monte Carlo, Walk-forward,
  Rug-Szenarien).
- Live-Trading-Code über Jupiter, **gesperrt** hinter einem Freigabe-Tor.

**Nicht-Ziele**
- Sniping in den ersten Sekunden nach dem Launch (Ansatz A, später als Option denkbar).
- Bezahlte Datenquellen als Pflicht. Alles muss mit kostenlosen Quellen laufen; Birdeye/eigener RPC optional.
- Sprachmodell, das Kaufentscheidungen „errät“.

**Anti-Ziele (wäre ein Misserfolg, auch wenn es technisch läuft)**
- Ein Kauf ohne Sicherheitsfreigabe oder bei schlechter Datenqualität.
- Live-Trading, das sich ohne ausdrückliche Freigabe einschaltet, oder mehr Kapital nutzt als erlaubt.
- Private Schlüssel in Code, Config, Datenbank oder Logs.
- Erfundene API-Endpunkte oder Felder.
- Selbstständige Änderung von Live-Strategie-Parametern.
- Schönrechnen: Backtests ohne Gebühren, mit Look-ahead oder auf überangepassten Parametern.

## 3. Rahmenbedingungen (recherchiert am 21.12.2026)

| Quelle | Zugang | Nutzung | Geprüft |
|---|---|---|---|
| DexScreener | frei, kein Key (~300 Anfragen/min für Pairs, ~60/min für Profile/Boosts) | Preise, Liquidität, Volumen, Txns, Socials, Boosts | live abgefragt |
| GeckoTerminal | frei, kein Key, ~30 Anfragen/min | neue Pools, Trending, OHLCV (1m/5m/15m/1h), letzte 300 Trades mit Wallet | live abgefragt |
| RugCheck | frei, kein Key | Mint/Freeze, Top-Holder, LP-Lock, Insider-Netzwerke, Token-2022-Extensions, Risiken | live abgefragt |
| Solana RPC | öffentlich (stark limitiert) oder eigener Key (z. B. Helius free) | On-Chain-Bestätigung Mint/Freeze, Transaktionen senden/bestätigen | Standard-JSON-RPC |
| Jupiter | API-Key nötig (kostenlos über portal.jup.ag), Lite-API wird abgelöst | Quotes, Swaps (nur Live) | Doku im Sandbox-Netz gesperrt → vor Live-Bau prüfen |
| Birdeye | Key nötig, Free ≈ 1 Anfrage/s | optional | nicht genutzt in Etappe 1 |
| Pump.fun | keine offizielle API | nicht direkt; Graduierungen über GeckoTerminal (`pumpswap`) | – |
| X / Telegram / Discord | kostenpflichtig bzw. Konto nötig | nicht in Etappe 1; Social-Agent meldet „fehlt“ | – |

Weitere Fakten aus den Echtdaten:
- Die Seite `new_pools` von GeckoTerminal besteht zu ~80 % aus pump.fun-Bonding-Curve-Pools (`pump-fun`).
  Graduierte Token erscheinen als `pumpswap`-Pools, außerdem `raydium*`, `meteora-damm-v2`.
- RugCheck-`topHolders` enthält AMM-Pool-Konten. Diese müssen über `knownAccounts` (Typ `AMM`/Locker)
  herausgerechnet werden, sonst wirkt jeder Coin konzentriert.
- SOL ≈ 57 $ (21.12.2026). Token-Konto-Miete 0,00203928 SOL ≈ 0,12 $ pro neuem Token (erstattbar).

**Kostenrealität bei 100 €:** Pool-Gebühr (~0,25–1 %), Priority Fee, Slippage/Preisimpact und Latenz
summieren sich bei 15–20 € Positionen auf grob 2–6 % pro Round-Trip. Take-Profit-Ziele unterhalb der
Round-Trip-Kosten + Marge werden nicht zugelassen.

## 4. Ansätze

| Ansatz | Beschreibung | Abwägung |
|---|---|---|
| A – Sofort-Sniping | Kauf Sekunden nach Launch auf der pump.fun-Kurve | Größte Chancen, aber höchste Rug-Quote, schnellere Profi-Bots, bezahlter RPC nötig, kaum Daten für Sicherheitsprüfung |
| **B – Früh, aber geprüft (gewählt)** | Token nach Graduierung entdecken, in eine „Kinderstube“ legen, nach Mindestalter (30–60 min) und Mindestliquidität (≈20 Tsd. $) voll prüfen | Weniger 100x-Chancen; dafür echte Daten, realistischer Exit, kostenlose Quellen reichen |
| C – Nur Trend-Coins (24 h+) | Wie der bestehende `memecoin_bot` | Sicherer, aber nicht mehr „früh“; widerspricht dem Ziel |

Der Nutzer hat **B** gewählt. Begründung: passt zu „Kapitalschutz vor Geschwindigkeit“.

## 5. Architektur

Ordner `solana_ai_trader/` im Repo (neben `memecoin_bot/`):

```
solana_ai_trader/
  docker-compose.yml        postgres, redis, backend, dashboard
  backend/                  Python 3.11+, FastAPI, asyncio
    app/
      core/       Modelle (pydantic), Event-Bus (in-memory + Redis), Settings
      data/       async HTTP (Rate-Limit pro Host, Retries, Cache), Clients:
                  dexscreener, geckoterminal, rugcheck, solana_rpc, jupiter; Collector
      agents/     16 Agenten + Regime + Indikatoren
      engine/     Orchestrator, Kinderstube, Gebührenmodell, Paper-/Live-Broker,
                  Positions-Monitor, Risk-Engine, Live-Tor
      storage/    SQLAlchemy async (Postgres in Docker, SQLite lokal/Tests), Recorder
      api/        REST + WebSocket + /metrics
      backtest/   Simulator, Monte Carlo, Walk-forward, Rug-Szenarien
    tests/
  dashboard/                Next.js + TypeScript (App Router)
```

**Ereignisgesteuert:** Jeder Schritt veröffentlicht Ereignisse (`candidate.found`, `analysis.done`,
`decision.made`, `order.*`, `position.*`, `risk.*`, `alert`). Das Dashboard bekommt sie per WebSocket.
Redis verteilt Ereignisse und hält Sperren gegen doppelte Trades; ohne Redis läuft ein In-Memory-Bus
(lokal/Tests).

### Datenfluss

```
Scanner (30 s) ─▶ Kinderstube (wartet bis Mindestalter) ─▶ Collector (TokenContext mit Herkunft+Zeit)
   ─▶ Analysten parallel (2–9, 14) ─▶ Entry/Exit/Portfolio/Risk (lesen Analysten-Berichte)
   ─▶ Final Decision ─▶ Risk-Engine (Größe, Veto) ─▶ Broker (Paper | Live gesperrt)
Positions-Monitor (10–15 s) ─▶ Exit Optimizer ─▶ SELL/Teilverkauf/Notausstieg
Recorder ─▶ Snapshots für Backtests · Regime-Detektor (5 min) ─▶ Strategie-Profil
```

Agenten kommunizieren über ein **Blackboard** (alle Berichte eines Durchlaufs) und den Event-Bus.

### Agenten (jeder liefert `AgentReport`)

`AgentReport = {agent, score 0–100, confidence 0–1, data_quality 0–1, signal (bullish|neutral|bearish|block),
evidence[ {kind: FACT|SUSPICION|MISSING, code, message, value, source} ], metrics{}, summary}`

| # | Agent | Kern-Logik (nur echte, verfügbare Daten) |
|---|---|---|
| 1 | New Token Scanner | GeckoTerminal `new_pools` (mehrere Seiten), `trending_pools`, DexScreener Profile/Boosts/Takeovers; Filter: Solana, graduierte DEX, Liquidität |
| 2 | Trend Radar | Preisänderung m5/h1/h6, Volumenbeschleunigung, Käuferdruck-Trend, relative Stärke vs. SOL, Narrativ-Hitze (Begriffshäufigkeit unter Trend-Coins) |
| 3 | Rug Pull Detector | Mint/Freeze, Holder-Konzentration ohne AMM/Locker, Creator-Anteil, Insider-Netzwerke, LP gesperrt/verbrannt, Token-2022 (Transfer Fee, Permanent Delegate, Transfer Hook, Default Frozen, Non-transferable), Verkäufe beobachtet, RugCheck-Risiken; Rug Risk 0–100, kritisch → Block |
| 4 | Whale Tracker | Große Trades relativ zur Liquidität, Netto-Whale-Flow, gehäufte große Verkäufe, Top-Holder-Veränderung zwischen Snapshots |
| 5 | Smart Money Analyst | Eigene Wallet-Datenbank aus beobachteten Trades: FIFO-PnL nach geschätzten Kosten, Trefferquote, frühe Einstiege; zählt „smarte“ Käufer im Kandidaten. Anfangs leer → MISSING, niedrige Confidence |
| 6 | Social Hype Analyst | DexScreener Socials/Websites, Profil, Boosts (bezahlte Werbung = Pump-Risiko), Community-Takeover; X/Telegram-Zahlen = MISSING |
| 7 | Volume Intelligence | Volumenbeschleunigung, Kauf/Verkauf nach Anzahl und Volumen, Volumen ohne Preisbewegung, Wash-Trading (gleiche Wallets kaufen+verkaufen, uniforme Größen, Volumen/Liquidität extrem), Liquiditätsänderung |
| 8 | Technical Analysis | RSI, MACD, EMA 9/21/50, VWAP, Bollinger, Support/Resistance (Pivots), Breakout, Trendstruktur; 1m/5m/15m |
| 9 | Liquidity Analyst | Preisimpact (Constant-Product) für Ein- und Ausstieg der geplanten Größe, Gebühren, Exit-Slippage-Limit, Liquiditätsabfluss; Block bei unrealistischem Exit; Jupiter-Quote wenn verfügbar = Fakt |
| 10 | Entry Optimizer | Jetzt / auf Rücksetzer warten / nein; kein Kauf bei extremem Pump (Abstand VWAP, RSI, m5-Sprung); synthetisches Limit (Engine beobachtet Preis) |
| 11 | Exit Optimizer | SL (ATR-basiert, in Grenzen), gestaffelter TP, Trailing, Momentum-Exit, Trendwechsel, Liquiditätsverschlechterung, Zeit-Stop; gebührenbewusst |
| 12 | Portfolio Manager | Kapitalaufteilung, Reserve, max. Positionen, Narrativ-Konzentration, Korrelation offener Positionen |
| 13 | Risk Management | Veto: Risiko pro Trade, Tagesverlust, Drawdown, Verlustserie, Volatilität, Not-Aus |
| 14 | Market Manipulation Detector | Koordinierte Käufe (viele Wallets, gleiche Größe, kurzes Fenster), Whale-Dumps, Fake-Volumen, MEV/Sandwich-Risiko aus Slippage/Liquidität, Insider-Cluster |
| 15 | Strategy Learner | Parameter-Suche nur per Backtest/Walk-forward auf aufgezeichneten Daten; erzeugt **Vorschläge**, der Nutzer bestätigt |
| 16 | Final Decision | Harte Tore (Sicherheit, Liquidität, Datenqualität, Risk-Veto, Regime), gewichteter Score, Begründung |
| + | Market Regime | SOL/BTC-Trend + Volatilität + Memecoin-Breite → BULLISH / BEARISH / SIDEWAYS / HIGH_VOL / RISK_OFF / MOMENTUM; wählt Strategie-Profil |

### Sicherheitsrahmen (Risikomatrix)

| Prüfung | Kritisch (Block) | Hoch | Mittel | Fehlt |
|---|---|---|---|---|
| Mint Authority | gesetzt | – | – | Block (keine Freigabe ohne Daten) |
| Freeze Authority | gesetzt | – | – | Block |
| Token-2022 | Permanent Delegate, Non-transferable, Default Frozen, Transfer Hook | Transfer Fee > 0 | – | Warnung |
| Top-1-Holder (ohne AMM/Locker) | > 20 % | > 10 % | > 5 % | Block |
| Top-10 | > 50 % | > 35 % | > 25 % | Block |
| Creator-Anteil | > 10 % | > 5 % | > 2 % | Warnung |
| Insider-Netzwerk | > 25 % | > 10 % | erkannt | Warnung |
| LP gesperrt/verbrannt | < 50 % | < 80 % | < 95 % | Block |
| Verkäufe beobachtet | 0 Verkäufe bei > 20 Käufen | wenige Verkäufer | – | Warnung |
| RugCheck `rugged` | true | – | – | – |
| RugCheck-Risiko „danger“ | – | je Eintrag | – | – |

Keine Datenquelle = keine Freigabe. Jede Prüfung erzeugt ein Beleg-Objekt mit Art (Fakt/Verdacht/fehlt).

### Trading-Engine

- **Paper-Broker:** Ausführung zum aktuellen Preis + Preisimpact (Constant-Product aus Pool-Liquidität)
  + Pool-Gebühr + Priority Fee + Basisgebühr + Token-Konto-Miete (bei vollem Verkauf erstattet) +
  Latenz-Slippage (nachteilig). Alles in `config.yaml`.
- **Orders:** Market, synthetisches Limit (Engine löst bei Preis ≤ Limit aus, verfällt nach X min),
  Teilverkäufe, Trailing Stop. Schutz vor Doppel-Trades: eine offene Order/Position pro Token,
  Sperre (Redis oder lokal), idempotente `client_order_id`.
- **Live-Broker (gesperrt):** Jupiter Quote → Swap-Transaktion → signieren (solders) → senden (RPC) →
  bestätigen (`getSignatureStatuses`) → echte Füllmenge aus `getTransaction` (pre/post Token-Balances).
  Retries mit frischer Quote bis Limit; Zustände PENDING → SUBMITTED → CONFIRMED | FAILED.
  Jupiter-Endpunkte werden vor Fertigstellung gegen die aktuelle Doku geprüft.

### Risk-Engine (Grundeinstellungen, vom Nutzer bestätigt)

| Regel | Wert |
|---|---|
| Startkapital | 100 € |
| Max. pro Trade | 20 € |
| Max. offene Positionen | 3 |
| Reserve | 20 € |
| Stop-Loss | −15 % (ATR-basiert, aber nie weiter als −15 %) |
| Take-Profit | +30 % → Hälfte verkaufen, Rest mit Trailing Stop |
| Tagesverlust-Limit | 10 € → Pause bis nächster Tag |
| Gesamtverlust | 30 € → Not-Aus (Bot stoppt komplett) |
| Verlustserie | 3 in Folge → 2 h Pause |

Bei kritischen Ereignissen: keine neuen Trades, offene Positionen neu bewerten, Risiko-Status im
Dashboard, Alarm (Log + Dashboard + optional Telegram).

### Live-Tor

Live-Trading ist nur möglich, wenn **alle** Punkte erfüllt sind:
1. `live.enabled: true` in der Config **und** Umgebungsvariable `LIVE_TRADING_CONFIRM` mit festem Satz.
2. Paper-Trading ≥ 14 Tage, ≥ 30 abgeschlossene Trades, Gesamt-PnL > 0, Profit-Faktor ≥ 1,2,
   max. Drawdown < 25 %.
3. Eigene Wallet, Schlüssel nur als Datei-Pfad über Umgebungsvariable (Docker Secret), nie in Logs/DB.
4. Kapitaldeckel `live.max_capital_eur` (Standard 100 €) – mehr Guthaben wird ignoriert.
5. Not-Aus aktiv/inaktiv über Dashboard (geschützt per API-Token).

### Dashboard

Next.js-Seite mit Reitern: **Markt** (BTC, SOL, Regime, Volatilität, Trend-Coins, Early-Gem-Ranking),
**Agenten** (Status, Berichte, Confidence, Entscheidungshistorie mit Begründung), **Trading** (offene
Trades, Entry, SL/TP, PnL, Verlauf), **Sicherheit** (Rug-Radar, verdächtige Wallets, Insider, Liquiditäts-
Alarme), **Portfolio** (Gesamtwert, realisiert/unrealisiert, Drawdown, Equity-Kurve), **Strategie**
(Backtest-Ergebnisse, Vorschläge des Learners, Live-Tor-Status). Not-Aus-Knopf immer sichtbar.

### Backtesting

- Daten: eigene Recorder-Snapshots (vorwärts) + GeckoTerminal-OHLCV historischer Pools.
- Strikt ohne Look-ahead: Entscheidung zur Zeit t nur mit Kerzen, die bis t geschlossen sind;
  Ausführung frühestens zum nächsten Kerzen-Open.
- Gleiches Gebühren-/Slippage-Modell wie Paper.
- Rug-Szenarien: mit Wahrscheinlichkeit p Liquiditätsabzug → Preissturz, Stop füllt zum Gap-Preis.
- Monte Carlo (Bootstrap der Trade-Renditen) → Verteilung Endkapital, Drawdown, Ruin-Wahrscheinlichkeit.
- Walk-forward: chronologische Folds, Parameter auf Train, Bewertung auf Test; Vorschlag nur bei
  stabiler Out-of-Sample-Verbesserung und Mindestanzahl Trades.
- Ehrlicher Hinweis: Sicherheitsdaten sind nicht historisch verfügbar (Survivorship-Bias) → Recorder-Daten
  sind maßgeblich.

## 6. Betrieb

- `docker compose up` startet Postgres, Redis, Backend (Port 8000) und Dashboard (Port 3000).
- Ohne Docker: `pip install -r backend/requirements.txt`, SQLite + In-Memory-Bus, `python -m app run`.
- `python -m app demo` erzeugt einen synthetischen Markt ohne Internet (Dashboard-Vorschau, Tests).
- Logging: JSON nach stdout + Datei; Prometheus-Metriken unter `/metrics`; optionale Telegram-Alarme.
- Änderungsaktionen (Not-Aus, Position schließen, Vorschlag freigeben) brauchen `API_TOKEN`.

## 7. Entscheidungen des Builders (nicht vom Nutzer, als eigene Wahl markiert)

- Interne Buchführung in USD, Anzeige zusätzlich in EUR (Kurs über EURC/USDC, Fallback aus Config).
- Live-Kapital in USDC (kein SOL-Kursrisiko auf Cash) + kleine SOL-Reserve für Gebühren; konfigurierbar.
- Kinderstube: Mindestalter 45 min, Höchstalter 72 h, Mindestliquidität 20 Tsd. $, Re-Check alle 5 min.
- Keine Alembic-Migrationen in Etappe 1 (`create_all` beim Start); später nachrüstbar.
- Charts im Dashboard als eigene SVG-Komponenten (keine Chart-Bibliothek).
- Social-Agent ohne bezahlte APIs; Erweiterungspunkt dokumentiert, nichts erfunden.
- Not-Aus/Tageslimit: keine neuen Käufe; offene Positionen behalten ihre Stops und werden vom Exit Optimizer
  neu bewertet; zusätzlich Knopf „alle schließen“.
- Verlust-Limits rechnen mit Equity zum Marktwert abzüglich geschätzter Ausstiegskosten; Tagesgrenze
  Europe/Berlin.
- Gewichte des Final-Decision-Scores stehen in `config.yaml` (Start: Trend 15, Technik 15, Volumen 15,
  Whale 10, Smart Money 10, Social 5, Liquidität 15, Manipulation 15 als Abzug).
