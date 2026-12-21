# Solana AI Trader – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Etappe 1 des Solana AI Traders: Scanner → Kinderstube → 16 Agenten + Regime → Entscheidung →
Risk-Engine → Paper-Broker, mit Recorder, Backtests, FastAPI/WebSocket, Next.js-Dashboard, Docker;
Live-Broker über Jupiter gesperrt hinter dem Live-Tor.

**Architecture:** Python-Backend (asyncio, FastAPI) mit reinen, netzwerkfreien Analysefunktionen
(Agenten arbeiten nur auf einem `TokenContext`), dünnen async Daten-Clients und einer Engine, die alles
über einen Event-Bus verbindet. Persistenz über SQLAlchemy async (Postgres/SQLite). Dashboard als
Next.js-Client von REST + WebSocket.

**Tech Stack:** Python 3.11+, FastAPI, uvicorn, httpx, pydantic v2, SQLAlchemy 2 (asyncpg/aiosqlite),
redis.asyncio, prometheus-client, numpy, solders (nur Live), pytest + pytest-asyncio; Next.js + TypeScript;
Docker Compose (postgres:16, redis:7).

**Spec:** `docs/superpowers/specs/2026-12-21-solana-ai-trader-design.md`

## Global Constraints

- Alles unter `solana_ai_trader/`; Backend-Paket `solana_ai_trader/backend/app`, Tests `solana_ai_trader/backend/tests`.
- Prioritäten: Kapitalschutz > Sicherheit > Datenqualität > Risikokontrolle > Profitabilität > Geschwindigkeit.
- Startkapital 100 €; max. 20 € pro Trade; max. 3 Positionen; Reserve 20 €; SL −15 %; TP +30 % (Hälfte) + Trailing;
  Tagesverlust 10 € → Pause bis nächster Tag (Europe/Berlin); Gesamtverlust 30 € → Not-Aus; 3 Verluste in Folge → 2 h Pause.
- Kinderstube: Mindestalter 45 min, Höchstalter 72 h, Mindestliquidität 20.000 $, Re-Check alle 5 min.
- Nur verifizierte Endpunkte (DexScreener, GeckoTerminal, RugCheck, Standard-Solana-JSON-RPC). Jupiter erst nach Doku-Prüfung fertigstellen.
- Kein Kauf ohne Sicherheitsfreigabe; fehlende Sicherheitsdaten = Block. Kein Kauf bei Datenqualität < `decision.min_data_quality` (0,6).
- Live nur mit `live.enabled: true` + `LIVE_TRADING_CONFIRM="ICH KENNE DAS RISIKO"` + bestandenem Live-Tor; Schlüssel nur über `SOLANA_KEYPAIR_PATH`.
- Alle Schwellen in `solana_ai_trader/backend/config.yaml`; Nutzertexte (Dashboard, README, Begründungen) auf Deutsch.

## Review Focus

1. API liefert `null`/fehlende Felder (DexScreener `liquidity` fehlt, GeckoTerminal `reserve_in_usd: null`, RugCheck 404) → Agent meldet MISSING, kein Absturz, kein Kauf. Test in Task 3 + Task 5.
2. Preis 0 oder extrem klein (1e-12) → keine Division durch 0 in PnL/Impact/Indikatoren. Test in Task 4 + Task 7.
3. Doppelter Kandidat in zwei aufeinanderfolgenden Scans / gleichzeitige Signale → genau eine Position. Test in Task 7.
4. Neustart des Backends mit offenen Paper-Positionen → Positionen, Cash, Risiko-Zustand (Not-Aus!) werden aus der DB geladen. Test in Task 8.
5. Liquidität bricht nach dem Kauf um > 50 % ein (Rug) → Notausstieg, Fill mit realistischem Verlust, Alarm. Test in Task 7.

---

### Task 1: Gerüst, Settings, Modelle, Logging

**Files:**
- Create: `solana_ai_trader/backend/{requirements.txt,pyproject.toml,config.yaml}`, `app/__init__.py`, `app/__main__.py` (Stub), `app/core/{settings.py,models.py,logging_setup.py}`
- Test: `tests/test_settings_models.py`

**Interfaces:**
- Produces: `load_settings(path: str | None = None) -> Settings` (pydantic; yaml + Env-Overrides `DATABASE_URL`, `REDIS_URL`, `API_TOKEN`, `SOLANA_RPC_URL`, `JUPITER_API_KEY`, `LIVE_TRADING_CONFIRM`, `SOLANA_KEYPAIR_PATH`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`).
- Produces in `models.py`: `EvidenceKind(FACT|SUSPICION|MISSING)`, `Evidence(kind, code, message, value=None, source="", severity="info"|"low"|"medium"|"high"|"critical")`,
  `Signal(bullish|neutral|bearish|block)`, `AgentReport(agent, score, confidence, data_quality, signal, evidence, metrics, summary)`,
  `TokenContext` (siehe Task 3), `Action(BUY|SELL|HOLD|WATCH|REJECT)`, `Decision(mint, symbol, action, score, confidence, reasons, blocked_by, size_usd, created_at)`,
  `Regime(BULLISH|BEARISH|SIDEWAYS|HIGH_VOL|RISK_OFF|MOMENTUM)`, `RiskStatus(NORMAL|CAUTION|PAUSED|KILLED)`.
- `setup_logging(level, json: bool, file: str | None)`.

- [ ] Test: `load_settings()` liest Defaults (`risk.max_trade_eur == 20`, `nursery.min_age_min == 45`), Env `DATABASE_URL` überschreibt; `AgentReport` begrenzt score auf 0–100 und confidence/data_quality auf 0–1 (Validierungsfehler bei 120).
- [ ] Run fail → implement → run pass → commit.

### Task 2: Async-HTTP + Daten-Clients

**Files:**
- Create: `app/data/{http.py,dexscreener.py,geckoterminal.py,rugcheck.py,solana_rpc.py}`
- Test: `tests/test_data_clients.py`, Fixtures `tests/fixtures/{ds_pair.json,gt_new_pools.json,gt_ohlcv.json,gt_trades.json,rugcheck_report.json}` (gekürzte Echtdaten vom 21.12.2026)

**Interfaces:**
- `AsyncHttp(client: httpx.AsyncClient | None, host_interval: dict[str,float], cache_ttl: float, max_attempts: int)` mit `async get_json(url, ttl=None) -> Any | None` und `async post_json(url, body) -> Any | None`; 429 → Abstand ×1,6 (max 15 s); 404/400 → None; 5xx/Netzfehler → Retry mit Backoff; Statistik `stats[host] = {ok, errors, last_error}`.
- `DexScreener.tokens(addresses) -> list[dict]` (30er-Blöcke), `.pair(pair_address) -> dict|None`, `.profiles_latest()`, `.boosts_latest()`, `.takeovers_latest()`.
- `GeckoTerminal.new_pools(page) -> list[dict]` (mit `include=base_token,dex`, flach: `dex_id`, `base_mint`), `.trending(duration, page)`, `.ohlcv(pool, timeframe, aggregate, limit, before=None) -> list[Candle]`, `.trades(pool) -> list[Trade]`, `.token_prices(mints) -> dict[str,float]`.
- `RugCheck.report(mint) -> dict|None`.
- `SolanaRpc.call(method, params)`, `.get_mint_info(mint) -> dict|None` (jsonParsed: mintAuthority, freezeAuthority, decimals, supply), `.get_signature_statuses(sigs)`, `.send_transaction(b64)`, `.get_transaction(sig)`, `.get_balance(pubkey)`, `.get_token_balance(owner, mint)`.
- `Candle(ts, o, h, l, c, v)`, `Trade(ts, wallet, kind, usd, price_usd, tx)` in `models.py`.

- [ ] Test (httpx.MockTransport): 429 dann 200 → Ergebnis kommt, Abstand vergrößert; 404 → None; GeckoTerminal-Fixture → `new_pools` liefert `dex_id == "pump-fun"` und `base_mint`; OHLCV-Fixture → Kerzen aufsteigend sortiert; Trades → `kind in {"buy","sell"}`, `usd` float.
- [ ] Run fail → implement → run pass → commit.

### Task 3: Collector + TokenContext

**Files:**
- Create: `app/data/collector.py`
- Modify: `app/core/models.py` (TokenContext)
- Test: `tests/test_collector.py`

**Interfaces:**
- `TokenContext(mint, symbol, name, pool, dex_id, created_at, age_min, price_usd, liquidity_usd, fdv_usd, volume{m5,h1,h6,h24}, txns{m5,h1,h6,h24:{buys,sells}}, price_change{m5,h1,h6,h24}, candles{"1m","5m","15m"}: list[Candle], trades: list[Trade], rugcheck: dict|None, onchain_mint: dict|None, socials: list, websites: list, boosts: float, has_profile: bool, takeover: bool, sol_price_usd, history: list[Snapshot], sources: dict[str, SourceStatus(ok, fetched_at, error)])`.
- `Collector(sources, settings).build(mint, pool=None, depth="full"|"light") -> TokenContext`; `light` = nur DexScreener (Positions-Monitor).
- `TokenContext.data_quality() -> float` (Anteil erfolgreich geladener Pflichtquellen: dexscreener, ohlcv_5m, trades, rugcheck).

- [ ] Test: Fake-Sources mit Fixtures → Kontext vollständig, `data_quality() == 1.0`; RugCheck None + Trades Fehler → `data_quality() == 0.5`, `sources["rugcheck"].ok is False`, kein Fehlerwurf.
- [ ] Run fail → implement → run pass → commit.

### Task 4: Indikatoren + Analyse-Agenten 2–9, 14 + Regime

**Files:**
- Create: `app/agents/{base.py,indicators.py,trend_radar.py,rug_detector.py,whale_tracker.py,smart_money.py,social_hype.py,volume_intel.py,technical.py,liquidity.py,manipulation.py,regime.py}`
- Test: `tests/test_indicators.py`, `tests/test_agents_analysts.py`, `tests/test_regime.py`; Fabrik `tests/factory.py` (`make_ctx(**overrides) -> TokenContext`)

**Interfaces:**
- `Agent` (ABC): `name: str`, `async analyze(ctx: TokenContext, board: Blackboard) -> AgentReport`; `Blackboard(reports: dict[str, AgentReport], portfolio: PortfolioView, regime: RegimeState, settings)`.
- Indikatoren (reine Funktionen auf `list[float]`): `ema(xs, n)`, `rsi(xs, n=14)`, `macd(xs, 12, 26, 9) -> (macd, signal, hist)`, `bollinger(xs, 20, 2) -> (mid, up, low)`, `vwap(candles)`, `atr(candles, 14)`, `pivots(candles, left=2, right=2) -> (supports, resistances)`.
- `RugDetector` liefert `metrics["rug_risk"]` 0–100 und `signal=block` bei jedem critical-Beleg gemäß Risikomatrix; Holder-Konzentration ohne `knownAccounts` vom Typ AMM/LOCKER und ohne Pool-Adressen.
- `LiquidityAnalyst`: `price_impact(size_usd, liquidity_usd) = size/(liquidity/2 + size)`; `metrics["exit_impact_pct"]`, `metrics["roundtrip_cost_pct"]`; block wenn Exit-Impact > `liquidity.max_exit_impact_pct` (3 %) oder Liquidität < 20.000 $.
- `SmartMoney` braucht `WalletBook` (Task 6) über Blackboard; leer → MISSING, confidence ≤ 0,2.
- `RegimeDetector.evaluate(sol_candles_1h, btc_candles_1h, breadth: float) -> RegimeState(regime, confidence, metrics, profile)`.

- [ ] Tests Indikatoren: `rsi` konstant steigend → > 90; `ema([1]*30, 10)[-1] == 1`; `bollinger` auf Konstante → Bänder gleich; leere/zu kurze Liste → `[]`/None ohne Fehler; Preise mit 1e-12 ohne Exception.
- [ ] Tests Agenten: Mint gesetzt → RugDetector block + Beleg `MINT_AUTHORITY` FACT critical; RugCheck fehlt → block + MISSING; Top-Holder = AMM wird ignoriert (Fixture GTFS: Creator 14,95 % → high, nicht critical); Wash-Trading (gleiche Wallets kaufen/verkaufen > 50 % Volumen) → VolumeIntel SUSPICION; Liquidität 5.000 $ → Liquidity block; Technik bei 10 Kerzen → confidence < 0,5; Social ohne Socials → MISSING.
- [ ] Tests Regime: SOL fällt 15 % in 24 h bei hoher Volatilität → RISK_OFF; ruhiger Anstieg → BULLISH.
- [ ] Run fail → implement → run pass → commit.

### Task 5: Entscheider-Agenten 1, 10–13, 15, 16

**Files:**
- Create: `app/agents/{scanner.py,entry_optimizer.py,exit_optimizer.py,portfolio_manager.py,risk_manager.py,strategy_learner.py,final_decision.py,registry.py}`
- Test: `tests/test_agents_decision.py`

**Interfaces:**
- `ScannerAgent.discover(sources) -> list[Candidate(mint, pool, dex_id, created_at, liquidity_usd, found_via: set[str])]` filtert graduierte DEX (`pumpswap, raydium, raydium-clmm, raydium-cpmm, meteora, meteora-damm-v2, orca`), plus `analyze()` für den Bericht.
- `EntryOptimizer` → `metrics["entry"] in {"now","wait","no"}`, `metrics["limit_price"]`; „no“ bei RSI(5m) > 80, Preis > VWAP × 1,25 oder m5 > +25 %.
- `ExitOptimizer.plan(ctx, entry_price) -> ExitPlan(stop_price, tp_levels[(price, fraction)], trail_pct, time_stop_min)` und `evaluate(position, ctx) -> ExitSignal(action: hold|sell_partial|sell_all, fraction, reason)`; TP1 nie unter Round-Trip-Kosten + 5 %.
- `PortfolioManager` → `metrics["max_size_usd"]` (min aus Limit, Cash − Reserve, Risiko-Budget), Narrativ-/Korrelationsabschlag.
- `RiskManager` → `signal=block` (Veto) wenn RiskStatus ≠ NORMAL/CAUTION oder Positionslimit erreicht; CAUTION halbiert Größe.
- `FinalDecision.decide(ctx, board) -> Decision`: harte Tore in dieser Reihenfolge (Sicherheit, Datenqualität, Liquidität, Manipulation critical, Risk-Veto, Regime RISK_OFF) → REJECT/WATCH; sonst gewichteter Score (Gewichte aus Config) → BUY wenn ≥ `decision.buy_threshold` (65) und confidence ≥ 0,55 und Entry == now, WATCH wenn ≥ 50, sonst REJECT; `reasons` immer gefüllt (deutsch).
- `StrategyLearner.propose(backtest_results) -> StrategyProposal | None` (nur bei OOS-Verbesserung ≥ 10 % und ≥ 30 OOS-Trades).
- `build_agents(settings) -> AgentSuite` mit `async run(ctx, portfolio, regime) -> (reports: dict, decision: Decision)`; Phase 1 parallel (`asyncio.gather`), Phase 2 (Entry, Exit, Portfolio, Risk), Phase 3 Final.

- [ ] Tests: alles gut → BUY mit Größe ≤ 20 € in USD; Rug block → REJECT mit `blocked_by == ["rug_detector"]`; Datenqualität 0,5 → REJECT „Datenqualität“; Regime RISK_OFF → WATCH; Entry „wait“ → WATCH; Risk KILLED → REJECT; jede Decision hat ≥ 1 Begründung; Suite ruft jeden der 16 Agenten genau einmal.
- [ ] Run fail → implement → run pass → commit.

### Task 6: Storage, Recorder, Wallet-Buch

**Files:**
- Create: `app/storage/{db.py,tables.py,repo.py,recorder.py}`, `app/engine/wallet_book.py`
- Test: `tests/test_storage.py`

**Interfaces:**
- `Database(url).init()` (create_all), `session()`; Tabellen: tokens, snapshots, reports, decisions, orders, positions, fills, equity, risk_events, proposals, wallet_stats, kv (Not-Aus, Risiko-Zustand).
- `Repo`: `save_decision`, `save_reports`, `upsert_position`, `open_positions()`, `add_fill`, `record_equity`, `get_kv/set_kv`, `recent_decisions(limit)`, `closed_trades()`, `snapshots(mint)`.
- `Recorder.record(ctx)` speichert Snapshot (ts, price, liq, vol, txns).
- `WalletBook.ingest(mint, trades)`, `.smart_wallets(min_trades=5, min_pnl_usd=0) -> set[str]`, `.stats(wallet)`; persistiert in wallet_stats.

- [ ] Test (SQLite in-memory): Position speichern → nach neuem `Repo` wieder da; kv Not-Aus bleibt; WalletBook FIFO: kauf 100 $ / verkauf 150 $ (nach 2 % Kosten) → pnl ≈ 47 $.
- [ ] Run fail → implement → run pass → commit.

### Task 7: Gebührenmodell, Paper-Broker, Risk-Engine, Positions-Monitor

**Files:**
- Create: `app/engine/{fees.py,broker.py,paper_broker.py,risk_engine.py,positions.py,locks.py}`
- Test: `tests/test_engine.py`

**Interfaces:**
- `FeeModel(settings).buy_cost(size_usd, liquidity_usd, sol_price) -> Fill-Kosten`, `.sell_cost(...)`, `.roundtrip_pct(size_usd, liquidity_usd, sol_price) -> float`.
- `Broker` (Protocol): `async buy(mint, size_usd, ctx, client_order_id) -> Fill`, `async sell(position, fraction, ctx, reason, client_order_id) -> Fill`.
- `PaperBroker(fee_model, wallet: PaperWallet)`; `PaperWallet(cash_usd)`.
- `RiskEngine(settings, repo)`: `status() -> RiskStatus`, `on_fill(fill)`, `on_equity(equity_usd, now)`, `approve(size_usd, open_positions) -> (bool, reason, size_usd)`, `kill(reason)`, `resume()`; Zustand in kv persistiert.
- `PositionManager(broker, risk, exit_optimizer, collector, repo, bus)`: `async open(decision, ctx)`, `async tick()` (alle offenen Positionen bewerten), Sperre pro Mint (`locks.py`: Redis-SETNX oder asyncio.Lock).

- [ ] Tests: Round-Trip 20 € bei 20.000 $ Liquidität → zwischen 1 % und 8 %; Preis 0 → Kauf wird abgelehnt; zweimal `open()` für gleichen Mint gleichzeitig → eine Position; SL erreicht → voller Verkauf, Verlust in Risk-Engine; TP1 → 50 % verkauft, Trailing aktiv; Liquidität −60 % → Notausstieg + Alarm-Event; Tagesverlust > 10 € → PAUSED, nächster Tag NORMAL; −30 € → KILLED bleibt nach Neustart; 3 Verluste → PAUSED 2 h.
- [ ] Run fail → implement → run pass → commit.

### Task 8: Orchestrator, Kinderstube, Event-Bus, Alarme

**Files:**
- Create: `app/core/events.py`, `app/engine/{nursery.py,orchestrator.py,alerts.py,market.py}`
- Test: `tests/test_orchestrator.py`

**Interfaces:**
- `EventBus.publish(type, data)`, `subscribe() -> AsyncIterator[Event]`; `RedisEventBus(url)` gleiche API.
- `Nursery.add(candidate)`, `due(now) -> list[Candidate]` (Alter ≥ 45 min, ≤ 72 h, Re-Check alle 5 min, max. Prüfungen pro Token 12), `drop(mint, reason)`.
- `MarketService.refresh() -> MarketState(sol, btc, eur_usd, regime, trending)`.
- `Orchestrator(settings, sources, db, bus, broker)`: `async start()`, `async stop()`, `async scan_once()`, `async analyze_due()`, `async monitor_once()`, `state() -> dict`; lädt beim Start Positionen/Cash/Risiko aus DB.
- `Alerter(settings, bus)`: Log + Event + optional Telegram `sendMessage`.

- [ ] Tests (Fake-Sources): Scan → Kandidat in Kinderstube, nicht sofort analysiert; nach Mindestalter → Analyse, Decision gespeichert, Event `decision.made`; BUY → Position offen; Neustart (neuer Orchestrator, gleiche DB) → Position + Not-Aus geladen.
- [ ] Run fail → implement → run pass → commit.

### Task 9: API, WebSocket, Metriken, CLI, Demo-Markt

**Files:**
- Create: `app/api/{server.py,routes.py,ws.py,auth.py}`, `app/metrics.py`, `app/demo.py`; Modify `app/__main__.py` (Befehle `run`, `demo`, `scan-once`, `check <mint>`, `backtest`, `gate`)
- Test: `tests/test_api.py`

**Interfaces:**
- REST unter `/api`: `GET health, state, candidates, tokens/{mint}, decisions, positions, trades, portfolio, security, strategy/proposals, live/gate`; `POST killswitch {active, reason}`, `POST positions/{id}/close`, `POST positions/close-all`, `POST strategy/proposals/{id}/{approve|reject}` (POST mit `Authorization: Bearer $API_TOKEN`); `WS /ws`; `GET /metrics`.
- `DemoSources` erzeugt synthetischen Markt (Random Walk mit Rugs) mit gleicher Schnittstelle wie echte Quellen.

- [ ] Tests (httpx ASGITransport): `GET /api/state` 200 mit `risk`, `portfolio`, `market`; `POST /api/killswitch` ohne Token → 401, mit Token → Status KILLED; WS erhält `decision.made` nach `scan_once` im Demo-Modus.
- [ ] Run fail → implement → run pass → commit.

### Task 10: Backtesting

**Files:**
- Create: `app/backtest/{data.py,simulator.py,montecarlo.py,walkforward.py,metrics.py}`
- Test: `tests/test_backtest.py`

**Interfaces:**
- `BacktestData.from_recorder(repo)`, `.from_geckoterminal(gt, pools)`, Serien `TokenSeries(mint, candles_5m, liquidity, security)`.
- `Simulator(settings, params).run(series_list, rug_prob=0.0, seed=0) -> BacktestResult(trades, equity_curve, metrics)`; Entscheidung bei Kerze i nur mit Kerzen ≤ i, Ausführung zu Open i+1.
- `metrics(trades, equity) -> {total_return, win_rate, profit_factor, max_drawdown, expectancy, n_trades}`.
- `monte_carlo(trade_returns, start_equity, n_paths=5000, kill_loss=30, seed) -> {p5, p50, p95, ruin_prob, dd_p95}`.
- `walk_forward(series, param_grid, folds=4) -> WalkForwardResult(per_fold, oos_metrics, best_params, stable: bool)`.

- [ ] Tests: Look-ahead-Test (Kurs springt erst in Kerze i+1 → Kauf bei i darf den Sprung nicht zum Preis von i bekommen); Gebühren machen Null-Bewegung negativ; `rug_prob=1` → alle Trades Verlust; Monte Carlo mit nur Verlusten → `ruin_prob > 0.9`; Walk-forward gibt pro Fold Train/Test-Grenzen chronologisch.
- [ ] Run fail → implement → run pass → commit.

### Task 11: Live-Broker + Live-Tor (gesperrt)

**Files:**
- Create: `app/data/jupiter.py`, `app/engine/{live_broker.py,live_gate.py,keys.py}`
- Test: `tests/test_live.py`

**Interfaces:**
- `LiveGate(settings, repo).check() -> GateResult(passed: bool, checks: list[(name, ok, detail)])` (14 Tage, 30 Trades, PnL > 0, PF ≥ 1,2, DD < 25 %, Config, Env-Satz, Keypair vorhanden).
- `load_keypair(path) -> Keypair` (JSON-Array-Datei); Schlüssel nie geloggt (`__repr__` maskiert).
- `Jupiter(http, api_key, base_url)`: `quote(input_mint, output_mint, amount, slippage_bps)`, `swap_tx(quote, user_pubkey, priority_max_lamports)` – Pfade nach Doku-Prüfung.
- `LiveBroker` implementiert `Broker`: Quote → Impact-Check → Swap-Tx → signieren → senden → bestätigen (Timeout via lastValidBlockHeight) → Füllung aus `getTransaction`; max. 3 Versuche; Kapitaldeckel.

- [ ] Tests: Tor ohne Env-Satz → passed False mit deutscher Begründung; Orchestrator wählt PaperBroker, solange Tor nicht bestanden; Keypair-repr enthält keinen Schlüssel; LiveBroker mit MockTransport: Quote-Impact > Limit → kein Senden; bestätigte Signatur → Fill aus pre/post-Balances; Status „expired“ → Retry mit neuer Quote, nach 3 → FAILED.
- [ ] Run fail → implement → run pass → commit.

### Task 12: Dashboard (Next.js)

**Files:**
- Create: `solana_ai_trader/dashboard/{package.json,tsconfig.json,next.config.mjs,app/layout.tsx,app/page.tsx,app/globals.css,lib/api.ts,lib/types.ts,components/*.tsx}`
- Test: `npm run build` + `npm run typecheck`; Playwright-Screenshot gegen Demo-Backend

**Interfaces:**
- `lib/types.ts` spiegelt die JSON-Antworten aus Task 9; `useLive()` Hook verbindet `/ws` und lädt `/api/state` neu bei Events.
- Reiter: Markt, Agenten, Trading, Sicherheit, Portfolio, Strategie; Not-Aus-Knopf oben (fragt API-Token einmal ab, speichert in localStorage).

- [ ] Build grün; Screenshot jedes Reiters im Demo-Modus zeigt Daten.
- [ ] Commit.

### Task 13: Docker, README, End-to-End

**Files:**
- Create: `solana_ai_trader/{docker-compose.yml,.env.example,README.md}`, `backend/Dockerfile`, `dashboard/Dockerfile`
- Test: `docker compose config`; Backend gegen echtes Postgres + Redis (lokal) mit `pytest -m integration`; echter `scan-once` gegen DexScreener/GeckoTerminal/RugCheck.

- [ ] Integrationstest Postgres/Redis grün; `scan-once` liefert Kandidaten oder begründet leere Liste.
- [ ] README (deutsch): Was es ist, ehrliche Grenzen, Installation (Docker / ohne Docker), Konfiguration, Dashboard, Backtest, Live-Tor, Kosten.
- [ ] Commit + Push.
