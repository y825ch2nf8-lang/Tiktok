"""Kommandozeile: python -m app <befehl>

  run              Bot + API starten (echte Marktdaten, Paper-Trading)
  demo             Bot + API mit synthetischem Demo-Markt (ohne Internet, ohne Geld)
  scan-once        Einmal scannen und analysieren, nichts kaufen
  check <mint>     Einen Coin von allen 16 Agenten prüfen lassen, nichts kaufen
  backtest         Backtest + Monte Carlo + Walk-forward (Recorder, GeckoTerminal oder Demo)
  gate             Live-Tor prüfen: Was fehlt noch bis echtes Geld erlaubt ist?
"""
from __future__ import annotations

import argparse
import asyncio
import os
import secrets
import sys
from pathlib import Path

from app.core.logging_setup import setup_logging
from app.core.settings import Settings, load_settings

ACTION_DE = {"BUY": "KAUFEN", "WATCH": "BEOBACHTEN", "REJECT": "ABLEHNEN", "HOLD": "HALTEN", "SELL": "VERKAUFEN"}
KIND_DE = {"fact": "Fakt", "suspicion": "Verdacht", "missing": "Fehlt"}
DATA_DIR = Path("data")


def ensure_api_token(settings: Settings, data_dir: Path = DATA_DIR) -> str:
    """API_TOKEN aus der Umgebung – sonst einmal zufällig erzeugen und privat in data/api_token ablegen."""
    if settings.api_token:
        return settings.api_token
    f = Path(data_dir) / "api_token"
    if f.exists() and f.read_text().strip():
        token = f.read_text().strip()
    else:
        f.parent.mkdir(parents=True, exist_ok=True)
        token = secrets.token_urlsafe(32)
        fd = os.open(f, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as fh:
            fh.write(token + "\n")
    os.chmod(f, 0o600)
    settings.api_token = token
    return token


def _db_url(path: str | None) -> str | None:
    return f"sqlite+aiosqlite:///{path}" if path else None


def build(args, demo: bool, fresh_db: bool = False):
    from app.demo import DemoSources
    from app.engine.orchestrator import Orchestrator
    overrides = {}
    if demo:
        db = getattr(args, "db", None)
        if fresh_db and db and Path(db).exists():
            Path(db).unlink()
        overrides = {"database_url": _db_url(db) or "sqlite+aiosqlite:///:memory:", "redis_url": "",
                     "telegram_bot_token": ""}
    elif getattr(args, "db", None):
        overrides = {"database_url": _db_url(args.db)}
    s = load_settings(getattr(args, "config", None), **overrides)
    sources = DemoSources(seed=args.seed, seconds_per_step=getattr(args, "speed", None)) if demo else None
    return s, Orchestrator(s, sources=sources)


def print_reports(orch, reports: dict, decision, ctx) -> None:
    titles = {a.name: a.title for a in orch.suite.all_agents}
    print(f"\n=== {ctx.symbol or '?'} ({ctx.mint}) ===")
    print(f"Preis {ctx.price_usd:.10g} $ · Liquidität {ctx.liquidity_usd:,.0f} $ · Alter {ctx.age_min:.0f} min · "
          f"Datenqualität {ctx.data_quality():.0%}")
    for name, rep in reports.items():
        print(f"\n[{titles.get(name, name)}] Score {rep.score:.0f} · Confidence {rep.confidence:.0%} · "
              f"{rep.signal.value} – {rep.summary}")
        for e in rep.evidence[:8]:
            print(f"   {KIND_DE.get(e.kind.value, e.kind.value):<8} {e.message}")
    print(f"\n>>> ENTSCHEIDUNG: {ACTION_DE.get(decision.action.value, decision.action.value)} "
          f"(Score {decision.score:.1f}, Confidence {decision.confidence:.0%})")
    for r in decision.reasons[:6]:
        print(f"    · {r}")


async def cmd_check(args) -> int:
    s, orch = build(args, args.demo)
    await orch.setup()
    try:
        await orch.market_once()
        reports, decision, ctx = await orch.analyze_token(args.mint, act=False)
        print_reports(orch, reports, decision, ctx)
    finally:
        await orch.shutdown()
    return 0


async def cmd_scan_once(args) -> int:
    s, orch = build(args, args.demo)
    await orch.setup()
    try:
        await orch.market_once()
        st = orch.market.state
        print(f"Markt: {st.regime.regime.value} · SOL {st.sol_price:.2f} $ · EUR/USD {st.eur_usd:.3f}")
        n = await orch.scan_once()
        print(f"Kandidaten gefunden: {n}")
        if n == 0:
            print("Keine passenden Coins (graduiert, Mindestliquidität, max. 72 h alt). Später erneut versuchen.")
        for c in list(orch.nursery.entries.values())[: args.limit]:
            cand = c.candidate
            res = await orch.analyze_token(cand.mint, cand.pool, sorted(cand.found_via), act=False)
            if res is None:
                print(f"  {cand.symbol or cand.mint[:8]:<12} zu jung – wartet in der Kinderstube "
                      f"(mind. {s.nursery.min_age_min} min)")
                continue
            _, d, ctx = res
            why = d.reasons[0] if d.reasons else ""
            print(f"  {ctx.symbol or cand.mint[:8]:<12} {ACTION_DE.get(d.action.value, d.action.value):<11} "
                  f"Score {d.score:5.1f}  DQ {ctx.data_quality():.0%}  {why[:110]}")
        print("\nNur Analyse – es wurde nichts gekauft.")
    finally:
        await orch.shutdown()
    return 0


async def _backtest_series(args, s, orch):
    from app.backtest.data import BacktestData
    if args.source == "demo":
        return BacktestData.from_demo(orch.sources)
    if args.source == "recorder":
        return await BacktestData.from_recorder(orch.repo, min_points=args.min_points)
    pools = []
    for dur in ("1h", "24h"):
        for p in await orch.sources.gt.trending(dur, 1):
            if p.get("dex_id") in s.scanner.graduated_dexes and p.get("pool") not in {x["pool"] for x in pools}:
                pools.append({"pool": p["pool"], "mint": p.get("base_mint"), "symbol": p.get("symbol"),
                              "liquidity_usd": p.get("liquidity_usd"), "dex_id": p.get("dex_id")})
    return await BacktestData.from_geckoterminal(orch.sources.gt, pools[: args.pools])


async def cmd_backtest(args) -> int:
    from app.backtest.runner import run_backtest
    s, orch = build(args, args.source == "demo")
    await orch.setup()
    try:
        series = await _backtest_series(args, s, orch)
        print(f"Backtest auf {len(series)} Coins (Quelle: {args.source}), Rug-Szenario "
              f"{(args.rug_prob if args.rug_prob is not None else s.backtest.rug_prob):.0%} je Trade")
        if not series:
            print("Keine Daten. Recorder braucht einige Tage Laufzeit (`python -m app run`) "
                  "oder nutze --source geckoterminal / --source demo.")
            return 0
        rep = await run_backtest(s, series, repo=orch.repo, rug_prob=args.rug_prob, seed=args.seed,
                                 mc_paths=args.paths, folds=args.folds)
        m, mc, wf = rep["metrics"], rep["monte_carlo"], rep["walk_forward"]
        eur = s.eur_usd_fallback
        pf = "–" if m["profit_factor"] is None else f"{m['profit_factor']:.2f}"
        wr = "–" if m["win_rate"] is None else f"{m['win_rate']:.0%}"
        print(f"\nErgebnis: {m['n_trades']} Trades · Rendite {m['total_return']:+.1f} % · Trefferquote {wr} · "
              f"Profit-Faktor {pf} · max. Drawdown {m['max_drawdown']:.1f} % · Ø je Trade {m['expectancy']:+.2f} %")
        print(f"\nMonte Carlo ({mc['n_paths']} Pfade): Endkapital 5 % / 50 % / 95 %: "
              f"{mc['p5'] / eur:.0f} € / {mc['p50'] / eur:.0f} € / {mc['p95'] / eur:.0f} € · "
              f"Not-Aus-Wahrscheinlichkeit {mc['ruin_prob']:.0%} · Drawdown (95 %) {mc['dd_p95']:.0f} %")
        print(f"\nWalk-forward: {wf['reason']}")
        for f in wf["folds"]:
            tm = f["test_metrics"]
            print(f"  Fold {f['fold']}: Parameter {f['best_params']} → Test {tm['n_trades']} Trades, "
                  f"Ø {tm['expectancy']:+.2f} %")
        if rep["proposal"]:
            print(f"\nVorschlag {rep['proposal']['id']} gespeichert – wartet auf deine Freigabe im Dashboard (Strategie).")
        else:
            print("\nKein Strategie-Vorschlag (nur bei stabiler Out-of-Sample-Verbesserung mit genug Trades).")
        print("\nHinweis:")
        for n in rep["notes"]:
            print(f"  · {n}")
    finally:
        await orch.shutdown()
    return 0


async def cmd_gate(args) -> int:
    from app.engine.live_gate import LiveGate
    s, orch = build(args, False)
    await orch.db.init()
    try:
        res = await LiveGate(s, orch.repo).check()
    finally:
        await orch.db.close()
    print("Live-Tor:", "BESTANDEN – Live-Trading ist möglich" if res.passed else "NICHT bestanden – Bot bleibt im Paper-Modus")
    for c in res.checks:
        print(f"  [{'OK' if c.ok else '--'}] {c.name:<18} {c.detail}")
    return 0


async def cmd_serve(args, demo: bool) -> int:
    import uvicorn

    from app.api.server import create_app
    s, orch = build(args, demo, fresh_db=demo)
    if args.port:
        s.api.port = args.port
    ensure_api_token(s)
    setup_logging(s.logging.level, s.logging.json_format, s.logging.file if not demo else None)
    print("=" * 70)
    print("Solana AI Trader –", "DEMO-MARKT (Zufallskurse, kein Internet)" if demo else "echte Marktdaten")
    print("Modus: PAPER – es wird kein echtes Geld bewegt.")
    print(f"Startkapital {s.risk.start_capital_eur:.0f} € · max. {s.risk.max_trade_eur:.0f} € pro Trade · "
          f"Not-Aus bei −{s.risk.total_loss_kill_eur:.0f} €")
    print(f"API: http://{s.api.host}:{s.api.port}/api/state · Dashboard: http://localhost:3000")
    print("Steuer-Token: aus API_TOKEN" if os.environ.get("API_TOKEN") else
          f"Steuer-Token: {(DATA_DIR / 'api_token').resolve()} (für den Not-Aus-Knopf im Dashboard)")
    print("=" * 70)
    server = uvicorn.Server(uvicorn.Config(create_app(orch), host=s.api.host, port=s.api.port, log_config=None))
    await server.serve()
    return 0


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="python -m app", description="Solana AI Trader (Paper-Trading zuerst)")
    p.add_argument("--config", help="Pfad zur config.yaml (Standard: TRADER_CONFIG oder backend/config.yaml)")
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="Bot + API mit echten Marktdaten (Paper)")
    r.add_argument("--port", type=int)
    r.add_argument("--db", help="SQLite-Datei statt DATABASE_URL")
    d = sub.add_parser("demo", help="Bot + API mit Demo-Markt")
    d.add_argument("--port", type=int)
    d.add_argument("--seed", type=int, default=42)
    d.add_argument("--speed", type=float, default=5.0, help="Sekunden pro Demo-Minute (kleiner = schneller)")
    d.add_argument("--db", default="data/demo.db")
    for name, help_ in (("scan-once", "einmal scannen + analysieren, nichts kaufen"),
                        ("check", "einen Coin prüfen, nichts kaufen")):
        c = sub.add_parser(name, help=help_)
        if name == "check":
            c.add_argument("mint", help="Token-Adresse (Mint)")
        else:
            c.add_argument("--limit", type=int, default=15)
        c.add_argument("--demo", action="store_true", help="Demo-Markt statt echter Daten")
        c.add_argument("--seed", type=int, default=42)
        c.add_argument("--db")
    g = sub.add_parser("gate", help="Live-Tor prüfen")
    g.add_argument("--db")
    bt = sub.add_parser("backtest", help="Backtest + Monte Carlo + Walk-forward")
    bt.add_argument("--source", choices=["recorder", "geckoterminal", "demo"], default="recorder")
    bt.add_argument("--pools", type=int, default=20, help="Anzahl Pools bei --source geckoterminal")
    bt.add_argument("--min-points", type=int, default=50, help="Mindestanzahl Snapshots je Coin (Recorder)")
    bt.add_argument("--rug-prob", type=float, default=None)
    bt.add_argument("--paths", type=int, default=None, help="Monte-Carlo-Pfade")
    bt.add_argument("--folds", type=int, default=None)
    bt.add_argument("--seed", type=int, default=42)
    bt.add_argument("--db")
    return p


def main(argv: list[str] | None = None) -> int:
    args = parser().parse_args(argv)
    if args.cmd in ("scan-once", "check", "backtest", "gate"):
        setup_logging("WARNING", json_format=False, file=None)
        cmd = {"scan-once": cmd_scan_once, "check": cmd_check, "backtest": cmd_backtest, "gate": cmd_gate}[args.cmd]
        return asyncio.run(cmd(args))
    try:
        return asyncio.run(cmd_serve(args, demo=args.cmd == "demo"))
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    sys.exit(main())
