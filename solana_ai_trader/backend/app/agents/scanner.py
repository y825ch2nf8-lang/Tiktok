"""Agent 1 – New Token Scanner: findet graduierte Pools und Token aus Trend-/Profil-Listen."""
from __future__ import annotations

import logging

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, Candidate, TokenContext, utcnow
from app.core.settings import Settings

log = logging.getLogger(__name__)
QUOTES = {"So11111111111111111111111111111111111111112", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"}


class ScannerAgent(Agent):
    name = "scanner"
    title = "New Token Scanner"

    async def discover(self, sources, s: Settings) -> list[Candidate]:
        found: dict[str, Candidate] = {}
        skip = {x.upper() for x in s.scanner.skip_symbols}
        min_liq = s.nursery.min_liquidity_usd * 0.25
        max_age_min = s.nursery.max_age_h * 60

        def add(p: dict, via: str) -> None:
            mint = p.get("base_mint")
            if not mint or p.get("dex_id") not in s.scanner.graduated_dexes:
                return
            if p.get("quote_mint") and p["quote_mint"] not in QUOTES:
                return
            if (p.get("symbol") or "").upper() in skip or (p.get("liquidity_usd") or 0) < min_liq:
                return
            created = p.get("created_at")
            if created and (utcnow() - created).total_seconds() / 60 > max_age_min:
                return
            c = found.get(mint) or Candidate(mint=mint, symbol=p.get("symbol") or "", pool=p.get("pool"),
                                             dex_id=p.get("dex_id"), created_at=created,
                                             liquidity_usd=p.get("liquidity_usd") or 0.0)
            c.found_via.add(via)
            found[mint] = c

        for page in range(1, s.scanner.new_pool_pages + 1):
            try:
                for p in await sources.gt.new_pools(page):
                    add(p, "new_pool")
            except Exception as e:
                log.warning("new_pools Seite %d: %s", page, e)
        for dur in s.scanner.trending_durations:
            try:
                for p in await sources.gt.trending(dur, 1):
                    add(p, f"trending_{dur}")
            except Exception as e:
                log.warning("trending %s: %s", dur, e)
        if s.scanner.use_dexscreener_lists:
            for via, fn in (("profile", sources.dex.profiles_latest), ("boost", sources.dex.boosts_latest),
                            ("takeover", sources.dex.takeovers_latest)):
                try:
                    for x in await fn():
                        mint = x.get("tokenAddress")
                        if not mint:
                            continue
                        c = found.get(mint) or Candidate(mint=mint)
                        c.found_via.add(via)
                        found[mint] = c
                except Exception as e:
                    log.warning("DexScreener %s: %s", via, e)
        return list(found.values())

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        ev = Ev("scanner")
        n = len(ctx.found_via)
        s = board.settings.nursery
        score = 50 + min(20, 10 * max(0, n - 1))
        if s.min_age_min <= ctx.age_min <= 180:
            score += 10
            ev.fact("EARLY", f"Früh: {ctx.age_min:.0f} min alt und schon geprüft")
        elif ctx.age_min > 24 * 60:
            score -= 10
            ev.fact("LATE", f"Schon {ctx.age_min / 60:.0f} h alt – nicht mehr früh")
        if n:
            ev.fact("FOUND_VIA", f"Gefunden über: {', '.join(ctx.found_via)}")
        else:
            ev.missing("FOUND_VIA", "Manuell geprüft (nicht vom Scanner gefunden)", severity="info")
        return self.report(score, 0.6, 1.0, ev=ev, metrics={"age_min": round(ctx.age_min, 1), "found_via": ctx.found_via,
                                                            "dex": ctx.dex_id},
                           summary=f"{ctx.symbol or ctx.mint[:6]}: {ctx.age_min:.0f} min alt, {n} Quelle(n)")
