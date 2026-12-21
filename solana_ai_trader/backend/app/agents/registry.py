"""Agenten-Suite: Phase 1 Analysten parallel, Phase 2 Entry→Exit→Portfolio→Risk, Phase 3 Learner + Final."""
from __future__ import annotations

import asyncio
import logging

from app.agents.base import Agent, Blackboard
from app.agents.entry_optimizer import EntryOptimizer
from app.agents.exit_optimizer import ExitOptimizer
from app.agents.final_decision import FinalDecision
from app.agents.liquidity import LiquidityAnalyst
from app.agents.manipulation import ManipulationDetector
from app.agents.portfolio_manager import PortfolioManager
from app.agents.risk_manager import RiskManager
from app.agents.rug_detector import RugDetector
from app.agents.scanner import ScannerAgent
from app.agents.smart_money import SmartMoneyAnalyst
from app.agents.social_hype import SocialHypeAnalyst
from app.agents.strategy_learner import StrategyLearner
from app.agents.technical import TechnicalAnalyst
from app.agents.trend_radar import TrendRadar
from app.agents.volume_intel import VolumeIntelligence
from app.agents.whale_tracker import WhaleTracker
from app.core.models import AgentReport, Decision, Signal, TokenContext
from app.core.settings import Settings

log = logging.getLogger(__name__)


class AgentSuite:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.scanner = ScannerAgent()
        self.phase1: list[Agent] = [self.scanner, TrendRadar(), RugDetector(), WhaleTracker(), SmartMoneyAnalyst(),
                                    SocialHypeAnalyst(), VolumeIntelligence(), TechnicalAnalyst(), LiquidityAnalyst(),
                                    ManipulationDetector()]
        self.exit = ExitOptimizer()
        self.phase2: list[Agent] = [EntryOptimizer(), self.exit, PortfolioManager(), RiskManager()]
        self.learner = StrategyLearner()
        self.final = FinalDecision()

    @property
    def all_agents(self) -> list[Agent]:
        return self.phase1 + self.phase2 + [self.learner, self.final]

    async def _safe(self, agent: Agent, ctx: TokenContext, board: Blackboard) -> AgentReport:
        try:
            return await agent.analyze(ctx, board)
        except Exception as e:  # ein defekter Agent darf nie zu einem Kauf führen
            log.exception("Agent %s fehlgeschlagen", agent.name)
            sig = Signal.BLOCK if agent.name in ("rug_detector", "liquidity", "risk_manager") else Signal.NEUTRAL
            return AgentReport(agent=agent.name, score=0 if sig == Signal.BLOCK else 50, confidence=0, data_quality=0,
                               signal=sig, summary=f"Fehler im Agenten: {type(e).__name__}")

    async def run(self, ctx: TokenContext, board: Blackboard) -> tuple[dict[str, AgentReport], Decision]:
        board.reports = {}
        for rep in await asyncio.gather(*(self._safe(a, ctx, board) for a in self.phase1)):
            board.reports[rep.agent] = rep
        for agent in self.phase2:
            board.reports[agent.name] = await self._safe(agent, ctx, board)
        board.reports[self.learner.name] = await self._safe(self.learner, ctx, board)
        decision = self.final.decide(ctx, board)
        board.reports[self.final.name] = await self._safe(self.final, ctx, board)
        return dict(board.reports), decision


def build_agents(settings: Settings) -> AgentSuite:
    return AgentSuite(settings)
