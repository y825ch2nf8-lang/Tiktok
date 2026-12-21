"""Prometheus-Metriken – werden beim Abruf von /metrics aus dem aktuellen Zustand berechnet."""
from __future__ import annotations

from prometheus_client import CONTENT_TYPE_LATEST, CollectorRegistry, Gauge, generate_latest

from app.core.models import RiskStatus


class Metrics:
    def __init__(self):
        self.registry = CollectorRegistry()
        g = lambda name, doc, labels=(): Gauge(name, doc, labels, registry=self.registry)  # noqa: E731
        self.equity = g("trader_equity_usd", "Gesamtwert (Cash + Positionen) in USD")
        self.cash = g("trader_cash_usd", "Freies Cash in USD")
        self.open_positions = g("trader_open_positions", "Offene Positionen")
        self.drawdown = g("trader_drawdown_pct", "Drawdown vom Höchststand in Prozent")
        self.risk = g("trader_risk_status", "Risiko-Status (1 = aktiv)", ("status",))
        self.nursery = g("trader_nursery_size", "Coins in der Kinderstube")
        self.counter = g("trader_counter", "Zähler seit Start", ("kind",))
        self.source_ok = g("trader_source_ok", "Erfolgreiche Abrufe je Quelle", ("host",))
        self.source_err = g("trader_source_errors", "Fehlgeschlagene Abrufe je Quelle", ("host",))

    async def render(self, orch) -> tuple[bytes, str]:
        st = await orch.state()
        pf = st["portfolio"]
        self.equity.set(pf["equity_usd"])
        self.cash.set(pf["cash_usd"])
        self.open_positions.set(pf["open_positions"])
        self.drawdown.set(pf["drawdown_pct"])
        for s in RiskStatus:
            self.risk.labels(status=s.value).set(1 if st["risk"]["status"] == s.value else 0)
        self.nursery.set(st["nursery"]["size"])
        for k, v in st["counters"].items():
            self.counter.labels(kind=k).set(v)
        for host, v in (st.get("sources") or {}).items():
            self.source_ok.labels(host=host).set(v.get("ok", 0))
            self.source_err.labels(host=host).set(v.get("errors", 0))
        return generate_latest(self.registry), CONTENT_TYPE_LATEST
