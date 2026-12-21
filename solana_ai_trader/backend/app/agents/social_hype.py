"""Agent 6 – Social Hype: nur frei verfügbare Signale (Links, Profil, Boosts). Engagement-Zahlen fehlen ehrlich."""
from __future__ import annotations

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, TokenContext


class SocialHypeAnalyst(Agent):
    name = "social_hype"
    title = "Social Hype Analyst"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        ev = Ev("dexscreener")
        types = {str(s.get("type", "")).lower() for s in ctx.socials}
        score = 40.0
        if types & {"twitter", "x"}:
            score += 10
            ev.fact("TWITTER", "X/Twitter-Konto verlinkt")
        if "telegram" in types:
            score += 10
            ev.fact("TELEGRAM", "Telegram-Gruppe verlinkt")
        if "discord" in types:
            score += 5
            ev.fact("DISCORD", "Discord verlinkt")
        if ctx.websites:
            score += 5
            ev.fact("WEBSITE", "Website verlinkt")
        if ctx.has_profile:
            score += 5
        if not types and not ctx.websites:
            ev.missing("SOCIAL_LINKS", "Keine Social-Links – anonymes Projekt", severity="medium")
            score -= 5
        if ctx.boosts > 0:
            sev = "medium" if ctx.age_min < 360 else "low"
            ev.suspicion("PAID_BOOSTS", f"Bezahlte DexScreener-Boosts aktiv ({ctx.boosts:.0f}) – Werbung kann "
                                        "Pump-and-Dump begleiten", severity=sev)
            score -= 5
        if ctx.takeover:
            ev.fact("COMMUNITY_TAKEOVER", "Community-Takeover: Ursprungs-Entwickler hat das Projekt verlassen")
        ev.missing("ENGAGEMENT_DATA", "Follower-, Wachstums- und Engagement-Zahlen von X/Telegram/Reddit sind ohne "
                                      "bezahlte API nicht verfügbar – Fake-Engagement nicht prüfbar", severity="low")
        return self.report(min(score, 75), 0.3 if types else 0.2, 0.4, ev=ev,
                           metrics={"socials": sorted(types), "websites": len(ctx.websites), "boosts": ctx.boosts},
                           summary=f"Social: {', '.join(sorted(types)) or 'keine Links'}; Engagement-Daten fehlen")
