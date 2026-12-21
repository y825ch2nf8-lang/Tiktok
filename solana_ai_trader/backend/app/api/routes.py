"""REST-Endpunkte unter /api. Lesen ist offen (nur localhost), Steuern braucht den API-Token."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel

from app.api.auth import require_token
from app.core.models import utcnow
from app.engine.orchestrator import PARAMS_KV, ControlError

router = APIRouter(prefix="/api")


def orch_of(request: Request):
    return request.app.state.orch


class KillBody(BaseModel):
    active: bool = True
    reason: str = ""


def _control(e: ControlError) -> HTTPException:
    return HTTPException(e.status, str(e))


# --- Lesen ---------------------------------------------------------------------------------
@router.get("/health")
async def health(request: Request):
    o = orch_of(request)
    return {"ok": True, "mode": getattr(o.broker, "mode", "paper"), "running": o.running,
            "time": utcnow().isoformat(), "demo": type(o.sources).__name__ == "DemoSources"}


@router.get("/state")
async def state(request: Request):
    return await orch_of(request).state()


@router.get("/candidates")
async def candidates(request: Request):
    o = orch_of(request)
    dropped = [{"mint": m, "reason": r} for m, r in list(o.nursery.dropped.items())[-100:]][::-1]
    return {"nursery": o.nursery.snapshot(), "dropped": dropped}


@router.get("/tokens/{mint}")
async def token(mint: str, request: Request):
    o = orch_of(request)
    analysis = await o.repo.latest_analysis(mint)
    if analysis is None:
        raise HTTPException(404, "Zu diesem Token gibt es noch keine Analyse")
    snaps = await o.repo.snapshots(mint, limit=300)
    pos = next((p.model_dump(mode="json") for p in o.positions.positions.values() if p.mint == mint), None)
    return {"analysis": analysis, "snapshots": [x.model_dump(mode="json") for x in snaps], "position": pos}


@router.get("/decisions")
async def decisions(request: Request, limit: int = Query(50, ge=1, le=500), action: str | None = None):
    return await orch_of(request).repo.recent_analyses(limit=limit, action=action)


@router.get("/positions")
async def positions(request: Request, closed_limit: int = Query(100, ge=0, le=1000)):
    o = orch_of(request)
    return {"open": [p.model_dump(mode="json") | {"pnl_usd": p.pnl_usd, "market_value_usd": p.market_value_usd}
                     for p in o.positions.positions.values()],
            "closed": [p.model_dump(mode="json") | {"pnl_usd": p.pnl_usd}
                       for p in await o.repo.closed_positions(limit=closed_limit)],
            "pending_orders": await o.repo.orders("pending")}


@router.get("/trades")
async def trades(request: Request, limit: int = Query(200, ge=1, le=2000)):
    return await orch_of(request).repo.fills(limit=limit)


@router.get("/portfolio")
async def portfolio(request: Request):
    o = orch_of(request)
    st = await o.state()
    return {**st["portfolio"], "equity_curve": await o.repo.equity_curve(limit=2000),
            "risk": st["risk"], "risk_events": await o.repo.risk_events(limit=100)}


@router.get("/security")
async def security(request: Request, limit: int = Query(50, ge=1, le=300)):
    rows = await orch_of(request).repo.recent_analyses(limit=limit, full=True)
    out = []
    for r in rows:
        rug = (r.get("reports") or {}).get("rug_detector") or {}
        man = (r.get("reports") or {}).get("manipulation") or {}
        out.append({"mint": r["mint"], "symbol": r["symbol"], "created_at": r["created_at"],
                    "action": r["action"], "rug_risk": (rug.get("metrics") or {}).get("rug_risk"),
                    "blocked": "rug_detector" in r["blocked_by"], "data_quality": r["data_quality"],
                    "manipulation_score": man.get("score"),
                    "findings": [e for e in rug.get("evidence") or [] if e.get("kind") != "fact"
                                 or e.get("severity") in ("medium", "high", "critical")][:12],
                    "facts": [e for e in rug.get("evidence") or [] if e.get("kind") == "fact"][:12]})
    return out


@router.get("/strategy/proposals")
async def proposals(request: Request):
    o = orch_of(request)
    return {"proposals": [p.model_dump(mode="json") for p in await o.repo.proposals()],
            "active_params": await o.repo.get_kv(PARAMS_KV),
            "last_backtest": await o.repo.get_kv("last_backtest")}


@router.get("/live/gate")
async def live_gate(request: Request):
    from app.engine.live_gate import LiveGate
    o = orch_of(request)
    res = await LiveGate(o.s, o.repo).check()
    return {**res.model_dump(), "mode": getattr(o.broker, "mode", "paper"),
            "max_capital_eur": o.s.live.max_capital_eur}


# --- Steuern (Token nötig) -------------------------------------------------------------------
@router.post("/killswitch", dependencies=[Depends(require_token)])
async def killswitch(body: KillBody, request: Request):
    o = orch_of(request)
    if body.active:
        await o.kill(body.reason or "Not-Aus über Dashboard")
    else:
        await o.resume()
    return o.risk.snapshot()


@router.post("/positions/close-all", dependencies=[Depends(require_token)])
async def close_all(request: Request):
    return {"closed": await orch_of(request).close_all()}


@router.post("/positions/{pid}/close", dependencies=[Depends(require_token)])
async def close_position(pid: str, request: Request):
    try:
        pos = await orch_of(request).close_position(pid)
    except ControlError as e:
        raise _control(e)
    return pos.model_dump(mode="json") if pos else {"closed": False}


@router.post("/strategy/proposals/{pid}/{verb}", dependencies=[Depends(require_token)])
async def decide_proposal(pid: str, verb: Literal["approve", "reject"], request: Request):
    try:
        prop = await orch_of(request).decide_proposal(pid, approve=verb == "approve")
    except ControlError as e:
        raise _control(e)
    return prop.model_dump(mode="json")
