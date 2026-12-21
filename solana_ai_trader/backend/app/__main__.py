"""Kommandozeile: python -m app <befehl>

  run              Bot + API starten (echte Marktdaten, Paper-Trading)
  demo             Bot + API mit synthetischem Demo-Markt (ohne Internet, ohne Geld)
  scan-once        Einmal scannen und analysieren, nichts kaufen
  check <mint>     Einen Coin von allen 16 Agenten prüfen lassen, nichts kaufen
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
    return p


def main(argv: list[str] | None = None) -> int:
    args = parser().parse_args(argv)
    if args.cmd in ("scan-once", "check"):
        setup_logging("WARNING", json_format=False, file=None)
        return asyncio.run(cmd_scan_once(args) if args.cmd == "scan-once" else cmd_check(args))
    try:
        return asyncio.run(cmd_serve(args, demo=args.cmd == "demo"))
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    sys.exit(main())
