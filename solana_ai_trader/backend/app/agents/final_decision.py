"""Agent 16 – Final Decision: harte Sicherheitstore, gewichteter Score, Begründung. Kein Kauf ohne Freigabe."""
from __future__ import annotations

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import Action, AgentReport, Decision, Regime, Signal, TokenContext


class FinalDecision(Agent):
    name = "final_decision"
    title = "Final Decision AI"

    def decide(self, ctx: TokenContext, board: Blackboard) -> Decision:
        s, R = board.settings, board.reports
        sym = ctx.symbol or ctx.mint[:6]
        regime = board.regime.regime.value

        def reject(blocker: str | None, reasons: list[str], action: Action = Action.REJECT) -> Decision:
            return Decision(mint=ctx.mint, symbol=sym, action=action, reasons=reasons,
                            blocked_by=[blocker] if blocker else [], regime=regime)

        def crit(name: str) -> list[str]:
            rep = R.get(name)
            return [e.message for e in rep.evidence if e.severity == "critical"] if rep else []

        # 1) harte Tore – Reihenfolge = Priorität (Kapitalschutz > Sicherheit > Datenqualität > Risiko)
        rug = R.get("rug_detector")
        if rug is None or rug.blocked:
            return reject("rug_detector", ["Sicherheitsprüfung nicht bestanden: " +
                                           ("; ".join(crit("rug_detector")[:3]) or "keine Freigabe")])
        dq = ctx.data_quality()
        if dq < s.decision.min_data_quality:
            missing = [k for k, v in ctx.sources.items() if not v.ok]
            return reject(None, [f"Datenqualität {dq:.0%} < {s.decision.min_data_quality:.0%} "
                                 f"(fehlt: {', '.join(missing) or 'unbekannt'})"])
        for name, label in (("liquidity", "Liquidität"), ("manipulation", "Manipulation")):
            rep = R.get(name)
            if rep and rep.blocked:
                return reject(name, [f"{label}: " + ("; ".join(crit(name)[:2]) or rep.summary)])
        risk = R.get("risk_manager")
        if risk and risk.blocked:
            return reject("risk_manager", [risk.summary])
        # 2) gewichteter Score
        weights = s.decision.weights
        num = den = wsum = 0.0
        parts = []
        for name, w in weights.items():
            rep = R.get(name)
            if not rep or w <= 0:
                continue
            num += w * rep.confidence * rep.score
            den += w * rep.confidence
            wsum += w
            parts.append((rep.score - 50) * w * rep.confidence)
        score = num / den if den else 0.0
        confidence = (den / wsum if wsum else 0.0) * dq
        reasons = []
        gates = {"liquidity", "manipulation"}
        ranked = sorted(((R[n], w) for n, w in weights.items() if n in R and n not in gates),
                        key=lambda x: -(x[0].score - 50) * x[1])
        pos = [r.summary for r, _ in ranked if r.score >= 60][:3]
        neg = [r.summary for r, _ in reversed(ranked) if r.score <= 40][:2]
        if pos:
            reasons.append("Pro: " + " | ".join(pos))
        if neg:
            reasons.append("Contra: " + " | ".join(neg))
        reasons.append("Sicherheit: " + " | ".join(R[n].summary for n in ("rug_detector", "liquidity", "manipulation")
                                                   if n in R))
        threshold = s.decision.buy_threshold + board.regime.profile.threshold_add
        entry = (R.get("entry_optimizer").metrics.get("entry") if R.get("entry_optimizer") else "no")
        limit = R.get("entry_optimizer").metrics.get("limit_price") if R.get("entry_optimizer") else None
        pm = R.get("portfolio_manager")
        size = float(pm.metrics.get("max_size_usd") or 0.0) if pm else 0.0
        size *= float(risk.metrics.get("size_mult") or 1.0) if risk else 1.0
        base = dict(mint=ctx.mint, symbol=sym, score=round(score, 1), confidence=round(confidence, 3), regime=regime)
        if board.regime.regime == Regime.RISK_OFF:
            return Decision(**base, action=Action.WATCH,
                            reasons=reasons + [f"Markt im Risk-Off ({board.regime.summary}) – keine neuen Käufe"])
        if score >= threshold and confidence >= s.decision.min_confidence and size > 0:
            if entry == "now":
                return Decision(**base, action=Action.BUY, size_usd=round(size, 2),
                                reasons=[f"Score {score:.0f} ≥ {threshold:.0f}, Sicherheit bestanden, "
                                         f"Confidence {confidence:.0%}"] + reasons)
            if entry == "wait":
                return Decision(**base, action=Action.WATCH, size_usd=round(size, 2), limit_price=limit,
                                reasons=[f"Score {score:.0f} gut, aber Einstieg erst bei Rücksetzer "
                                         f"(Limit {limit:.8g})" if limit else "Auf besseren Einstieg warten"] + reasons)
            return Decision(**base, action=Action.WATCH,
                            reasons=["Score gut, aber kein Kauf in einen extremen Pump"] + reasons)
        if score >= threshold and size <= 0:
            return Decision(**base, action=Action.WATCH, reasons=["Score gut, aber kein Kapital/Größe frei"] + reasons)
        if score >= threshold:
            return Decision(**base, action=Action.WATCH,
                            reasons=[f"Score gut, Confidence {confidence:.0%} < {s.decision.min_confidence:.0%}"] + reasons)
        if score >= s.decision.watch_threshold:
            return Decision(**base, action=Action.WATCH, reasons=[f"Score {score:.0f} < {threshold:.0f} – beobachten"] + reasons)
        return Decision(**base, action=Action.REJECT, reasons=[f"Score {score:.0f} zu niedrig"] + reasons)

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        d = self.decide(ctx, board)
        ev = Ev("final")
        for r in d.reasons:
            ev.fact("REASON", r)
        sig = Signal.BULLISH if d.action == Action.BUY else Signal.BLOCK if d.blocked_by else Signal.NEUTRAL
        return self.report(d.score if d.score else (0 if d.blocked_by else 50), d.confidence, ctx.data_quality(), sig,
                           ev, {"decision": d.model_dump(mode="json")}, f"{d.action.value}: {d.reasons[0]}")
