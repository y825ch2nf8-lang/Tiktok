"""Repository: alle Lese-/Schreibzugriffe an einer Stelle."""
from __future__ import annotations

from typing import Any

from sqlalchemy import delete, desc, select
from sqlalchemy.exc import IntegrityError

from app.core.models import Decision, Position, Snapshot, StrategyProposal, TokenContext, utcnow
from app.storage.db import Database
from app.storage.tables import (AnalysisRow, EquityRow, FillRow, KvRow, OrderRow, PositionRow, ProposalRow,
                                RiskEventRow, SnapshotRow, TokenRow, WalletStatRow)


def _ctx_summary(ctx: TokenContext) -> dict:
    return {"price_usd": ctx.price_usd, "liquidity_usd": ctx.liquidity_usd, "fdv_usd": ctx.fdv_usd,
            "age_min": round(ctx.age_min, 1), "dex_id": ctx.dex_id, "pool": ctx.pool, "volume": ctx.volume,
            "price_change": ctx.price_change, "found_via": ctx.found_via,
            "sources": {k: v.model_dump(mode="json") for k, v in ctx.sources.items()}}


class Repo:
    def __init__(self, db: Database):
        self.db = db

    # --- Token & Analysen -------------------------------------------------------------
    async def save_token(self, mint: str, symbol: str = "", name: str = "", pool: str | None = None,
                         dex_id: str | None = None, found_via: list[str] | None = None) -> None:
        async with self.db.session() as s, s.begin():
            row = await s.get(TokenRow, mint)
            now = utcnow()
            if row is None:
                s.add(TokenRow(mint=mint, symbol=symbol, name=name, pool=pool, dex_id=dex_id, first_seen=now,
                               last_seen=now, found_via=sorted(found_via or [])))
            else:
                row.last_seen = now
                row.symbol = symbol or row.symbol
                row.pool = pool or row.pool
                row.found_via = sorted(set(row.found_via or []) | set(found_via or []))

    async def save_analysis(self, ctx: TokenContext, reports: dict, decision: Decision) -> int:
        async with self.db.session() as s, s.begin():
            row = AnalysisRow(mint=ctx.mint, symbol=decision.symbol, created_at=decision.created_at,
                              action=decision.action.value, score=decision.score, confidence=decision.confidence,
                              data_quality=ctx.data_quality(), decision=decision.model_dump(mode="json"),
                              reports={k: v.model_dump(mode="json") for k, v in reports.items()},
                              context=_ctx_summary(ctx))
            s.add(row)
            await s.flush()
            return row.id

    def _analysis_dict(self, r: AnalysisRow, full: bool = False) -> dict:
        d = {"id": r.id, "mint": r.mint, "symbol": r.symbol, "created_at": r.created_at.isoformat(),
             "action": r.action, "score": r.score, "confidence": r.confidence, "data_quality": r.data_quality,
             "reasons": (r.decision or {}).get("reasons", []), "blocked_by": (r.decision or {}).get("blocked_by", []),
             "size_usd": (r.decision or {}).get("size_usd", 0), "context": r.context or {}}
        if full:
            d["reports"] = r.reports
            d["decision"] = r.decision
        return d

    async def recent_analyses(self, limit: int = 50, action: str | None = None, full: bool = False) -> list[dict]:
        q = select(AnalysisRow).order_by(desc(AnalysisRow.created_at), desc(AnalysisRow.id)).limit(limit)
        if action:
            q = q.where(AnalysisRow.action == action)
        async with self.db.session() as s:
            return [self._analysis_dict(r, full) for r in (await s.scalars(q)).all()]

    async def latest_analysis(self, mint: str) -> dict | None:
        q = select(AnalysisRow).where(AnalysisRow.mint == mint).order_by(desc(AnalysisRow.id)).limit(1)
        async with self.db.session() as s:
            r = (await s.scalars(q)).first()
            return self._analysis_dict(r, full=True) if r else None

    # --- Snapshots ------------------------------------------------------------------------
    async def add_snapshot(self, mint: str, snap: Snapshot) -> None:
        async with self.db.session() as s, s.begin():
            s.add(SnapshotRow(mint=mint, **snap.model_dump()))

    async def snapshots(self, mint: str, limit: int = 500) -> list[Snapshot]:
        q = select(SnapshotRow).where(SnapshotRow.mint == mint).order_by(desc(SnapshotRow.ts)).limit(limit)
        async with self.db.session() as s:
            rows = list((await s.scalars(q)).all())
        return [Snapshot(ts=r.ts, price_usd=r.price_usd, liquidity_usd=r.liquidity_usd, volume_h1=r.volume_h1,
                         buys_h1=r.buys_h1, sells_h1=r.sells_h1, top10_pct=r.top10_pct) for r in reversed(rows)]

    async def snapshot_mints(self) -> list[str]:
        async with self.db.session() as s:
            return list((await s.scalars(select(SnapshotRow.mint).distinct())).all())

    # --- Positionen & Fills --------------------------------------------------------------
    async def upsert_position(self, p: Position) -> None:
        async with self.db.session() as s, s.begin():
            row = await s.get(PositionRow, p.id)
            data = p.model_dump(mode="json")
            if row is None:
                s.add(PositionRow(id=p.id, mint=p.mint, status=p.status, mode=p.mode, opened_at=p.opened_at,
                                  closed_at=p.closed_at, data=data))
            else:
                row.status, row.closed_at, row.data = p.status, p.closed_at, data

    async def _positions(self, status: str | None, limit: int = 500) -> list[Position]:
        q = select(PositionRow).order_by(desc(PositionRow.opened_at)).limit(limit)
        if status:
            q = q.where(PositionRow.status == status)
        async with self.db.session() as s:
            return [Position.model_validate(r.data) for r in (await s.scalars(q)).all()]

    async def open_positions(self) -> list[Position]:
        return await self._positions("open")

    async def closed_positions(self, limit: int = 500) -> list[Position]:
        return await self._positions("closed", limit)

    async def get_position(self, pid: str) -> Position | None:
        async with self.db.session() as s:
            r = await s.get(PositionRow, pid)
            return Position.model_validate(r.data) if r else None

    async def add_fill(self, fill: dict[str, Any]) -> bool:
        try:
            async with self.db.session() as s, s.begin():
                s.add(FillRow(ts=fill.get("ts") or utcnow(), **{k: v for k, v in fill.items() if k != "ts"}))
            return True
        except IntegrityError:
            return False

    async def fills(self, limit: int = 200) -> list[dict]:
        q = select(FillRow).order_by(desc(FillRow.ts), desc(FillRow.id)).limit(limit)
        async with self.db.session() as s:
            return [{"position_id": r.position_id, "mint": r.mint, "side": r.side, "ts": r.ts.isoformat(),
                     "qty": r.qty, "price": r.price, "usd_gross": r.usd_gross, "fees_usd": r.fees_usd,
                     "reason": r.reason, "mode": r.mode, "tx_sig": r.tx_sig, "client_order_id": r.client_order_id}
                    for r in (await s.scalars(q)).all()]

    # --- Orders (synthetische Limits, Live-Status) ----------------------------------------
    async def upsert_order(self, oid: str, mint: str, side: str, status: str, data: dict) -> None:
        async with self.db.session() as s, s.begin():
            row = await s.get(OrderRow, oid)
            if row is None:
                s.add(OrderRow(id=oid, mint=mint, side=side, status=status, created_at=utcnow(), data=data))
            else:
                row.status, row.data = status, data

    async def orders(self, status: str | None = None) -> list[dict]:
        q = select(OrderRow).order_by(desc(OrderRow.created_at))
        if status:
            q = q.where(OrderRow.status == status)
        async with self.db.session() as s:
            return [{"id": r.id, "mint": r.mint, "side": r.side, "status": r.status,
                     "created_at": r.created_at.isoformat(), **(r.data or {})} for r in (await s.scalars(q)).all()]

    # --- Equity, Risiko, Vorschläge, KV --------------------------------------------------
    async def record_equity(self, equity_usd: float, cash_usd: float, positions_usd: float) -> None:
        async with self.db.session() as s, s.begin():
            s.add(EquityRow(ts=utcnow(), equity_usd=equity_usd, cash_usd=cash_usd, positions_usd=positions_usd))

    async def equity_curve(self, limit: int = 2000) -> list[dict]:
        q = select(EquityRow).order_by(desc(EquityRow.ts)).limit(limit)
        async with self.db.session() as s:
            rows = list((await s.scalars(q)).all())
        return [{"ts": r.ts.isoformat(), "equity_usd": r.equity_usd, "cash_usd": r.cash_usd,
                 "positions_usd": r.positions_usd} for r in reversed(rows)]

    async def add_risk_event(self, kind: str, message: str, data: dict | None = None) -> None:
        async with self.db.session() as s, s.begin():
            s.add(RiskEventRow(ts=utcnow(), kind=kind, message=message, data=data or {}))

    async def risk_events(self, limit: int = 100) -> list[dict]:
        q = select(RiskEventRow).order_by(desc(RiskEventRow.ts)).limit(limit)
        async with self.db.session() as s:
            return [{"ts": r.ts.isoformat(), "kind": r.kind, "message": r.message, "data": r.data}
                    for r in (await s.scalars(q)).all()]

    async def save_proposal(self, p: StrategyProposal) -> None:
        async with self.db.session() as s, s.begin():
            row = await s.get(ProposalRow, p.id)
            if row is None:
                s.add(ProposalRow(id=p.id, created_at=p.created_at, status=p.status, data=p.model_dump(mode="json")))
            else:
                row.status, row.data = p.status, p.model_dump(mode="json")

    async def proposals(self, status: str | None = None) -> list[StrategyProposal]:
        q = select(ProposalRow).order_by(desc(ProposalRow.created_at))
        if status:
            q = q.where(ProposalRow.status == status)
        async with self.db.session() as s:
            return [StrategyProposal.model_validate(r.data) for r in (await s.scalars(q)).all()]

    async def get_kv(self, key: str, default: Any = None) -> Any:
        async with self.db.session() as s:
            row = await s.get(KvRow, key)
            return row.value if row else default

    async def set_kv(self, key: str, value: Any) -> None:
        async with self.db.session() as s, s.begin():
            row = await s.get(KvRow, key)
            if row is None:
                s.add(KvRow(key=key, value=value))
            else:
                row.value = value

    # --- Wallet-Statistik -----------------------------------------------------------------
    async def save_wallet_stats(self, stats: dict[str, dict]) -> None:
        async with self.db.session() as s, s.begin():
            for w, st in stats.items():
                row = await s.get(WalletStatRow, w)
                vals = dict(realized_pnl_usd=st["realized_pnl_usd"], closed=st["closed"], wins=st["wins"],
                            updated_at=utcnow(), data=st)
                if row is None:
                    s.add(WalletStatRow(wallet=w, **vals))
                else:
                    for k, v in vals.items():
                        setattr(row, k, v)

    async def load_wallet_stats(self) -> dict[str, dict]:
        async with self.db.session() as s:
            return {r.wallet: dict(r.data or {}) for r in (await s.scalars(select(WalletStatRow))).all()}

    async def prune_snapshots(self, before) -> None:
        async with self.db.session() as s, s.begin():
            await s.execute(delete(SnapshotRow).where(SnapshotRow.ts < before))
