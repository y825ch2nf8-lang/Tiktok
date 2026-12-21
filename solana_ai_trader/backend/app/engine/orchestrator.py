"""Orchestrator: verbindet Scanner → Kinderstube → Agenten → Entscheidung → Risk-Engine → Broker → Monitor."""
from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timedelta
from typing import Any

from app.agents.base import Blackboard, PortfolioView, PositionView
from app.agents.registry import build_agents
from app.core.events import EventBus, RedisEventBus
from app.core.models import Action, Candidate, Decision, TokenContext, utcnow
from app.core.settings import Settings
from app.core.settings import apply_params as _apply_params
from app.data.collector import Collector
from app.engine.alerts import Alerter
from app.engine.fees import FeeModel
from app.engine.locks import LocalLocks, RedisLocks
from app.engine.market import MarketService
from app.engine.nursery import Nursery
from app.engine.paper_broker import PaperBroker, PaperWallet
from app.engine.positions import PositionManager
from app.engine.risk_engine import RiskEngine
from app.engine.wallet_book import WalletBook
from app.storage.db import Database
from app.storage.recorder import Recorder
from app.storage.repo import Repo

log = logging.getLogger(__name__)
PAPER_KV = "paper_wallet"
PARAMS_KV = "strategy_params"
LIVE_KV = "live_wallet"


class ControlError(Exception):
    """Steueraktion nicht möglich (status: HTTP-Code für die API)."""

    def __init__(self, message: str, status: int = 409):
        super().__init__(message)
        self.status = status


def apply_params(settings: Settings, params: dict[str, Any]) -> list[str]:
    try:
        return _apply_params(settings, params)
    except ValueError as e:
        raise ControlError(str(e), 400) from e


class Orchestrator:
    def __init__(self, settings: Settings, sources=None, bus: EventBus | None = None, broker=None):
        self.s = settings
        if sources is None:
            from app.data.sources import Sources
            sources = Sources(settings)
        self.sources = sources
        self.bus = bus or (RedisEventBus(settings.redis_url) if settings.redis_url else EventBus())
        self.locks = RedisLocks(settings.redis_url) if settings.redis_url else LocalLocks()
        self.db = Database(settings.database_url)
        self.repo = Repo(self.db)
        self.recorder = Recorder(self.repo)
        self.fees = FeeModel(settings)
        self.market = MarketService(settings, sources)
        self.collector = Collector(sources, settings, history=self.repo.snapshots,
                                   sol_price=lambda: self.market.state.sol_price)
        self.suite = build_agents(settings)
        self.nursery = Nursery(settings)
        self.wallet_book = WalletBook()
        self.alerter = Alerter(settings, self.bus, getattr(sources, "http", None))
        self.risk = RiskEngine(settings, self.repo, eur_usd=lambda: self.market.state.eur_usd,
                               notify=self.alerter.risk_notify)
        self._broker_override = broker
        self.broker = broker
        self.positions: PositionManager | None = None
        self._tasks: list[asyncio.Task] = []
        self._sem = asyncio.Semaphore(max(1, settings.loop.analyze_concurrency))
        self._agent_last: dict[str, dict] = {}
        self.running = False
        self.started_at = utcnow()
        self.counters = {"scans": 0, "candidates": 0, "analyses": 0, "buys": 0, "errors": 0}

    # --- Lebenszyklus --------------------------------------------------------------------
    @property
    def start_equity_usd(self) -> float:
        return self.s.risk.start_capital_eur * (self.market.state.eur_usd or self.s.eur_usd_fallback)

    async def setup(self) -> None:
        await self.db.init()
        await self.bus.start()
        await self.wallet_book.load(self.repo)
        paper = await self.repo.get_kv(PAPER_KV)
        if paper is None:
            # Erststart: EUR/USD-Kurs holen, damit 100 € Startkapital wirklich 100 € sind (Fehler → Fallback-Kurs)
            await self.market.refresh()
            paper = {"cash_usd": self.start_equity_usd, "start_usd": self.start_equity_usd,
                     "started_at": utcnow().isoformat()}
            await self.repo.set_kv(PAPER_KV, paper)
        self.paper_state = paper
        self.gate_result = None
        if self.broker is None and self.s.live.enabled:
            from app.engine.live_gate import LiveGate
            self.gate_result = await LiveGate(self.s, self.repo).check()
            if self.gate_result.passed:
                self.broker = await self._make_live_broker()
            else:
                why = "; ".join(c.detail for c in self.gate_result.failed())
                log.warning("Live-Tor nicht bestanden – Paper-Modus. %s", why)
                await self.repo.add_risk_event("live_gate", f"Live-Tor nicht bestanden – weiter im Paper-Modus: {why}",
                                               self.gate_result.model_dump())
        if self.broker is None:
            self.broker = PaperBroker(self.fees, PaperWallet(paper["cash_usd"]))
        if self.broker.mode == "live":
            live = await self.repo.get_kv(LIVE_KV)
            if live is None:
                cap = self.s.live.max_capital_eur * (self.market.state.eur_usd or self.s.eur_usd_fallback)
                live = {"start_usd": cap, "started_at": utcnow().isoformat()}
                await self.repo.set_kv(LIVE_KV, live)
            self.start_state = live
        else:
            self.start_state = paper
        approved = await self.repo.get_kv(PARAMS_KV)
        if approved and approved.get("params"):
            apply_params(self.s, approved["params"])
        await self.risk.load(start_equity_usd=self.start_state["start_usd"])
        self.positions = PositionManager(self.s, self.broker, self.risk, self.suite.exit, self.collector,
                                         self.repo, self.bus, self.fees, self.locks)
        await self.positions.load()

    async def _make_live_broker(self):
        from app.data.jupiter import Jupiter
        from app.engine.keys import load_keypair
        from app.engine.live_broker import LiveBroker

        async def deployed_usd() -> float:
            """Vom Deckel verbraucht: Geld in offenen Positionen plus realisierte Verluste (Gewinne geben frei).
            Sonst würde ein Verlust bei mehr USDC im Wallet als dem Deckel unsichtbar – und der Not-Aus griffe nie."""
            open_ = sum(p.cost_usd - p.realized_usd for p in (self.positions.positions.values() if self.positions else []))
            closed = sum(-p.pnl_usd for p in await self.repo.closed_positions(limit=100_000) if p.mode == "live")
            return open_ + closed

        jup = Jupiter(self.sources.http, self.s.jupiter_api_key, self.s.jupiter_base_url)
        broker = LiveBroker(self.s, jup, self.sources.rpc, load_keypair(self.s.keypair_path),
                            eur_usd=lambda: self.market.state.eur_usd or self.s.eur_usd_fallback,
                            sol_price=lambda: self.market.state.sol_price, deployed_usd=deployed_usd, repo=self.repo)
        await self.repo.add_risk_event("live_mode", "LIVE-MODUS aktiv – echtes Geld, Kapitaldeckel "
                                                    f"{self.s.live.max_capital_eur:.0f} €")
        return broker

    async def start(self) -> None:
        await self.setup()
        await self.alerter.start()
        self.running = True
        for name, fn, every in (("market", self.market_once, self.s.loop.market_interval_s),
                                ("scan", self.scan_once, self.s.loop.scan_interval_s),
                                ("analyze", self.analyze_due, self.s.loop.scan_interval_s / 2),
                                ("monitor", self.monitor_once, self.s.loop.monitor_interval_s)):
            self._tasks.append(asyncio.create_task(self._loop(name, fn, every)))
        await self.bus.publish("system.started", {"mode": self.broker.mode})

    async def _loop(self, name: str, fn, every: float) -> None:
        while True:
            try:
                await fn()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                self.counters["errors"] += 1
                log.exception("Schleife %s: %s", name, e)
                await self.bus.publish("system.error", {"loop": name, "error": f"{type(e).__name__}: {e}"[:300]})
            await asyncio.sleep(every)

    async def shutdown(self) -> None:
        self.running = False
        for t in self._tasks:
            t.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)
        self._tasks.clear()
        await self.alerter.stop()
        try:
            await self.wallet_book.save(self.repo)
            await self._persist_paper()
        finally:
            await self.bus.stop()
            await self.locks.close()
            if hasattr(self.sources, "aclose"):
                await self.sources.aclose()
            await self.db.close()

    async def _persist_paper(self) -> None:
        if getattr(self.broker, "mode", "") == "paper":
            self.paper_state["cash_usd"] = await self.broker.cash_usd()
            await self.repo.set_kv(PAPER_KV, self.paper_state)

    # --- Schritte ------------------------------------------------------------------------
    async def market_once(self) -> None:
        st = await self.market.refresh()
        if self.positions:
            self.positions.trailing_pct = st.regime.profile.trailing_pct
        await self.bus.publish("market.updated", {"regime": st.regime.regime.value, "sol": st.sol_price,
                                                  "btc": st.btc_price, "summary": st.regime.summary})

    async def scan_once(self) -> int:
        cands = await self.suite.scanner.discover(self.sources, self.s)
        self.counters["scans"] += 1
        new = 0
        for c in cands:
            if self.nursery.add(c):
                new += 1
                await self.repo.save_token(c.mint, c.symbol, pool=c.pool, dex_id=c.dex_id, found_via=sorted(c.found_via))
                await self.bus.publish("candidate.found", {"mint": c.mint, "symbol": c.symbol,
                                                           "found_via": sorted(c.found_via), "dex": c.dex_id})
        self.counters["candidates"] += new
        return new

    async def analyze_due(self, now: datetime | None = None) -> int:
        due = self.nursery.due(now)
        if not due:
            return 0

        async def one(c: Candidate) -> int:
            async with self._sem:
                try:
                    res = await self.analyze_token(c.mint, c.pool, sorted(c.found_via), now=now)
                    return 1 if res else 0
                except Exception as e:
                    self.counters["errors"] += 1
                    log.exception("Analyse %s fehlgeschlagen: %s", c.mint, e)
                    self.nursery.mark_checked(c.mint, now, action="ERROR")
                    return 0

        return sum(await asyncio.gather(*(one(c) for c in due)))

    async def make_board(self) -> Blackboard:
        eur = self.market.state.eur_usd or self.s.eur_usd_fallback
        equity, cash, _ = await self.positions.equity()
        pf = PortfolioView(cash_usd=cash, equity_usd=equity, start_equity_usd=self.start_state["start_usd"],
                           eur_usd=eur, max_trade_usd=self.s.risk.max_trade_eur * eur,
                           reserve_usd=self.s.risk.reserve_eur * eur)
        for p in self.positions.positions.values():
            pf.open_positions.append(PositionView(mint=p.mint, symbol=p.symbol, name=p.name, size_usd=p.size_usd,
                                                  entry_price=p.entry_price, narrative=p.narrative))
            snaps = await self.repo.snapshots(p.mint, limit=120)
            if snaps:
                pf.price_history[p.mint] = [x.price_usd for x in snaps]
        self.suite.learner.pending = len(await self.repo.proposals("pending"))
        return Blackboard(settings=self.s, portfolio=pf, regime=self.market.state.regime,
                          risk_status=self.risk.status(), risk_reason=self.risk.reason,
                          narratives=self.market.state.narratives, wallet_book=self.wallet_book)

    async def analyze_token(self, mint: str, pool: str | None = None, found_via: list[str] | None = None,
                            now: datetime | None = None, act: bool = True):
        now = now or utcnow()
        ctx = await self.collector.build(mint, pool, "full", found_via)
        if ctx.created_at and ctx.age_min < self.s.nursery.min_age_min and mint in self.nursery.entries:
            # erst jetzt ist das echte Alter bekannt -> weiter warten
            self.nursery.mark_checked(mint, now, created_at=ctx.created_at, action="TOO_YOUNG")
            return None
        board = await self.make_board()
        reports, decision = await self.suite.run(ctx, board)
        await self.recorder.record(ctx, top10_pct=(reports.get("rug_detector").metrics.get("top10_pct")
                                                   if reports.get("rug_detector") else None))
        self.wallet_book.ingest(mint, ctx.trades)
        await self.repo.save_analysis(ctx, reports, decision)
        await self.repo.save_token(mint, ctx.symbol, ctx.name, ctx.pool, ctx.dex_id, found_via)
        self.counters["analyses"] += 1
        for name, rep in reports.items():
            self._agent_last[name] = {"at": rep.created_at.isoformat(), "symbol": ctx.symbol, "score": rep.score,
                                      "confidence": rep.confidence, "signal": rep.signal.value,
                                      "summary": rep.summary}
        self.nursery.mark_checked(mint, now, created_at=ctx.created_at, action=decision.action.value)
        if decision.blocked_by == ["rug_detector"]:
            self.nursery.drop(mint, "Sicherheitsprüfung nicht bestanden")
        await self.bus.publish("decision.made", {"mint": mint, "symbol": ctx.symbol, "action": decision.action.value,
                                                 "score": decision.score, "confidence": decision.confidence,
                                                 "reason": decision.reasons[0] if decision.reasons else "",
                                                 "blocked_by": decision.blocked_by})
        if act:
            await self._handle_decision(decision, ctx)
        return reports, decision, ctx

    async def _handle_decision(self, d: Decision, ctx: TokenContext) -> None:
        if d.action == Action.BUY:
            pos = await self.positions.open(d, ctx)
            if pos:
                self.counters["buys"] += 1
                self.nursery.drop(d.mint, "gekauft")
                await self._persist_paper()
        elif d.action == Action.WATCH and d.limit_price:
            oid = uuid.uuid4().hex[:12]
            expires = utcnow() + timedelta(minutes=self.s.entry.limit_order_ttl_min)
            await self.repo.upsert_order(oid, d.mint, "buy", "pending", {
                "symbol": d.symbol, "limit_price": d.limit_price, "size_usd": d.size_usd, "pool": ctx.pool,
                "expires_at": expires.isoformat(), "reason": d.reasons[0] if d.reasons else ""})
            await self.bus.publish("order.limit_placed", {"id": oid, "symbol": d.symbol, "limit_price": d.limit_price})

    async def check_limits(self) -> None:
        for o in await self.repo.orders("pending"):
            data = {k: v for k, v in o.items() if k not in ("id", "mint", "side", "status", "created_at")}
            if utcnow() >= datetime.fromisoformat(o["expires_at"]):
                await self.repo.upsert_order(o["id"], o["mint"], "buy", "expired", data)
                continue
            if self.positions.holds(o["mint"]):
                await self.repo.upsert_order(o["id"], o["mint"], "buy", "cancelled", data)
                continue
            ctx = await self.collector.build(o["mint"], o.get("pool"), depth="light")
            if 0 < ctx.price_usd <= o["limit_price"]:
                # Limit erreicht: komplette Neubewertung – Sicherheit kann sich geändert haben
                res = await self.analyze_token(o["mint"], o.get("pool"), act=False)
                status = "cancelled"
                if res and res[1].action == Action.BUY:
                    await self._handle_decision(res[1], res[2])
                    status = "filled" if self.positions.holds(o["mint"]) else "cancelled"
                await self.repo.upsert_order(o["id"], o["mint"], "buy", status, data)

    async def monitor_once(self) -> None:
        await self.positions.tick()
        equity, cash, value = await self.positions.equity()
        before = self.risk.status()
        await self.risk.on_equity(equity)
        after = self.risk.status()
        if after != before:
            await self.bus.publish("risk.changed", {"status": after.value, "message": self.risk.reason})
        await self.repo.record_equity(equity, cash, value)
        await self._persist_paper()
        await self.check_limits()
        await self.bus.publish("portfolio.updated", {"equity_usd": round(equity, 2), "cash_usd": round(cash, 2)})

    # --- Steuerung -----------------------------------------------------------------------
    async def kill(self, reason: str) -> None:
        await self.risk.kill(reason)
        await self.bus.publish("risk.changed", {"status": "KILLED", "message": self.risk.reason})

    async def resume(self) -> None:
        await self.risk.resume()
        await self.bus.publish("risk.changed", {"status": self.risk.status().value, "message": self.risk.reason})

    async def close_position(self, pid: str) -> Any:
        if pid not in self.positions.positions:
            raise ControlError("Position nicht gefunden", 404)
        pos = await self.positions.close(pid, 1.0, "manuell geschlossen")
        await self._persist_paper()
        return pos

    async def close_all(self, reason: str = "manuell: alle schließen") -> int:
        n = await self.positions.close_all(reason)
        await self._persist_paper()
        return n

    async def decide_proposal(self, pid: str, approve: bool):
        prop = next((p for p in await self.repo.proposals() if p.id == pid), None)
        if prop is None:
            raise ControlError("Vorschlag nicht gefunden", 404)
        if prop.status != "pending":
            raise ControlError(f"Vorschlag ist bereits {prop.status}")
        if approve:
            if self.broker.mode != "paper":
                raise ControlError("Im Live-Modus werden Strategie-Änderungen nicht übernommen – "
                                   "erst im Paper-Modus validieren")
            apply_params(self.s, prop.params)
            await self.repo.set_kv(PARAMS_KV, {"id": prop.id, "params": prop.params,
                                               "approved_at": utcnow().isoformat()})
        prop.status = "approved" if approve else "rejected"
        await self.repo.save_proposal(prop)
        await self.bus.publish("strategy.proposal", {"id": prop.id, "status": prop.status, "params": prop.params})
        return prop

    # --- Zustand für API/Dashboard -------------------------------------------------------
    async def state(self) -> dict[str, Any]:
        eur = self.market.state.eur_usd or self.s.eur_usd_fallback
        equity, cash, value = await self.positions.equity()
        start = self.start_state["start_usd"]
        closed = await self.repo.closed_positions(limit=1000)
        realized = sum(p.pnl_usd for p in closed)
        unrealized = sum(p.pnl_usd for p in self.positions.positions.values())
        curve = await self.repo.equity_curve(limit=2000)
        peak = max([start] + [r["equity_usd"] for r in curve])
        agents = []
        for a in self.suite.all_agents:
            last = self._agent_last.get(a.name, {})
            agents.append({"name": a.name, "title": a.title, "status": "aktiv" if self.running else "bereit", **last})
        return {
            "mode": self.broker.mode, "running": self.running, "started_at": self.started_at.isoformat(),
            "market": self.market.state.model_dump(mode="json"),
            "risk": {**self.risk.snapshot(), "limits": {
                "max_trade_eur": self.s.risk.max_trade_eur, "max_open_positions": self.s.risk.max_open_positions,
                "reserve_eur": self.s.risk.reserve_eur, "daily_loss_limit_eur": self.s.risk.daily_loss_limit_eur,
                "total_loss_kill_eur": self.s.risk.total_loss_kill_eur, "loss_streak": self.s.risk.loss_streak}},
            "portfolio": {"equity_usd": round(equity, 4), "cash_usd": round(cash, 4), "positions_usd": round(value, 4),
                          "start_usd": start, "equity_eur": round(equity / eur, 2), "eur_usd": eur,
                          "realized_pnl_usd": round(realized, 4), "unrealized_pnl_usd": round(unrealized, 4),
                          "total_return_pct": round((equity / start - 1) * 100, 2) if start else 0,
                          "drawdown_pct": round((1 - equity / peak) * 100, 2) if peak else 0,
                          "open_positions": len(self.positions.positions), "closed_trades": len(closed),
                          "win_rate": round(sum(1 for p in closed if p.pnl_usd > 0) / len(closed), 3) if closed else None},
            "nursery": {"size": len(self.nursery.entries), "dropped": len(self.nursery.dropped)},
            "agents": agents,
            "sources": getattr(getattr(self.sources, "http", None), "stats", {}),
            "counters": self.counters,
        }
