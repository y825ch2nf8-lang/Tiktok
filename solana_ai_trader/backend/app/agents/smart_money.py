"""Agent 5 – Smart Money: zählt Käufe von Wallets mit nachgewiesen profitabler Historie (eigene Datenbank)."""
from __future__ import annotations

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, TokenContext


class SmartMoneyAnalyst(Agent):
    name = "smart_money"
    title = "Smart Money Analyst"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        ev = Ev("wallet_book")
        book = board.wallet_book
        smart = set(book.smart_wallets()) if book is not None else set()
        if not smart:
            ev.missing("WALLET_HISTORY", "Noch keine Wallet-Historie – der Bot lernt profitable Wallets aus "
                                         "beobachteten Trades (braucht Tage)", severity="low")
            return self.report(50, 0.15, 0.2, ev=ev, metrics={"smart_buyers": 0, "smart_sellers": 0, "known": 0},
                               summary="Smart Money: noch keine Daten")
        buyers = {t.wallet for t in ctx.trades if t.kind == "buy" and t.wallet in smart}
        sellers = {t.wallet for t in ctx.trades if t.kind == "sell" and t.wallet in smart}
        score = 50 + 10 * len(buyers) - 12 * len(sellers)
        if buyers:
            ev.fact("SMART_BUYERS", f"{len(buyers)} profitable Wallets haben gekauft")
        if sellers:
            ev.fact("SMART_SELLERS", f"{len(sellers)} profitable Wallets haben verkauft", severity="medium")
        if not ctx.trades:
            ev.missing("TRADES", "Keine Trades für den Abgleich", severity="medium")
        conf = min(0.75, 0.3 + 0.05 * len(smart) ** 0.5 + 0.1 * (len(buyers) + len(sellers)))
        return self.report(score, conf, 1.0 if ctx.trades else 0.3, ev=ev,
                           metrics={"smart_buyers": len(buyers), "smart_sellers": len(sellers), "known": len(smart)},
                           summary=f"{len(buyers)} Smart-Money-Käufer, {len(sellers)} Verkäufer (von {len(smart)} bekannten)")
