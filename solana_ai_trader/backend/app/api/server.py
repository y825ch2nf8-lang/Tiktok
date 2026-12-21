"""FastAPI-App: REST unter /api, WebSocket /ws, Prometheus /metrics."""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.api import routes, ws
from app.metrics import Metrics


def create_app(orch, manage_lifecycle: bool = True, start_loops: bool = True) -> FastAPI:
    """manage_lifecycle: App startet/stoppt den Orchestrator selbst. start_loops: Schleifen laufen lassen."""

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if manage_lifecycle:
            await (orch.start() if start_loops else orch.setup())
        try:
            yield
        finally:
            if manage_lifecycle:
                await orch.shutdown()

    app = FastAPI(title="Solana AI Trader", version="1.0", lifespan=lifespan,
                  description="Paper-Trading-Bot mit 16 Agenten. Keine Anlageberatung.")
    app.state.orch = orch
    app.state.metrics = Metrics()
    app.add_middleware(CORSMiddleware, allow_origins=orch.s.api.cors_origins, allow_methods=["GET", "POST"],
                       allow_headers=["Authorization", "Content-Type"])
    app.include_router(routes.router)
    app.include_router(ws.router)

    @app.get("/metrics", include_in_schema=False)
    async def metrics(request: Request) -> Response:
        body, ctype = await request.app.state.metrics.render(request.app.state.orch)
        return Response(body, media_type=ctype)

    return app
