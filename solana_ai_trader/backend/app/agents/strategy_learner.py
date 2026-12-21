"""Agent 15 – Strategy Learner: schlägt Parameter nur nach Backtest/Walk-forward vor. Nie automatisch live."""
from __future__ import annotations

import uuid

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, StrategyProposal, TokenContext

MIN_IMPROVEMENT_PCT = 10.0
MIN_OOS_TRADES = 30


class StrategyLearner(Agent):
    name = "strategy_learner"
    title = "AI Strategy Learner"

    def __init__(self, params_version: str = "config.yaml", pending: int = 0):
        self.params_version, self.pending = params_version, pending

    def propose(self, wf_result: dict, baseline: dict) -> StrategyProposal | None:
        oos = wf_result.get("oos_metrics") or {}
        n = int(oos.get("n_trades") or 0)
        if not wf_result.get("stable") or n < MIN_OOS_TRADES:
            return None
        base_exp = float(baseline.get("expectancy") or 0.0)
        new_exp = float(oos.get("expectancy") or 0.0)
        if new_exp <= 0:
            return None
        improvement = (new_exp - base_exp) / abs(base_exp) * 100 if base_exp else 100.0
        if improvement < MIN_IMPROVEMENT_PCT:
            return None
        return StrategyProposal(id=uuid.uuid4().hex[:12], params=dict(wf_result.get("best_params") or {}),
                                baseline=baseline, candidate=oos, improvement_pct=round(improvement, 1),
                                n_oos_trades=n, note="Walk-forward Out-of-Sample besser – wartet auf deine Freigabe")

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        ev = Ev("learner")
        ev.fact("PARAMS", f"Aktive Parameter: {self.params_version}; Änderungen nur nach Backtest und Freigabe")
        if self.pending:
            ev.fact("PENDING", f"{self.pending} Strategie-Vorschlag/Vorschläge warten auf Freigabe")
        return self.report(50, 1.0, 1.0, ev=ev, metrics={"params_version": self.params_version, "pending": self.pending},
                           summary="Lernt nur aus Backtests und Paper-Trades; keine Live-Änderungen ohne Freigabe")
