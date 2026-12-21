"""Agent 3 – Rug Pull Detector: Sicherheitsprüfung nach Risikomatrix. Kritisch = automatischer Kauf-Block."""
from __future__ import annotations

from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, Signal, TokenContext

EXCLUDED_ACCOUNT_TYPES = {"AMM", "LOCKER", "BURN"}
BURN_ADDRESSES = {"1nc1nerator11111111111111111111111111111111"}
SEV_POINTS = {"critical": 100, "high": 20, "medium": 8, "low": 3}


def _num(x, default=0.0) -> float:
    try:
        return float(x)
    except (TypeError, ValueError):
        return default


def _level(value: float, th: dict[str, float], higher_is_worse: bool = True) -> str | None:
    for sev in ("critical", "high", "medium"):
        if sev in th and ((value > th[sev]) if higher_is_worse else (value < th[sev])):
            return sev
    return None


class RugDetector(Agent):
    name = "rug_detector"
    title = "Rug Pull Detector"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        sec = board.settings.security
        ev = Ev("rugcheck")
        rc = ctx.rugcheck
        chain = ctx.onchain_mint
        m: dict = {}

        if not rc and not chain:
            ev.missing("RUGCHECK_MISSING", "Keine Sicherheitsdaten (RugCheck und RPC nicht erreichbar) – kein Kauf",
                       severity="critical")
            return self._finish(ctx, ev, m, 0.0, sec.max_rug_risk)
        if not rc:
            ev.missing("RUGCHECK_MISSING", "RugCheck-Bericht fehlt – Holder/LP nicht prüfbar", severity="critical")

        # 1) Mint/Freeze Authority – On-Chain-Daten haben Vorrang vor RugCheck
        for key, code, label in (("mintAuthority", "MINT_AUTHORITY", "Mint Authority"),
                                 ("freezeAuthority", "FREEZE_AUTHORITY", "Freeze Authority")):
            if chain is not None and key in chain:
                val, src = chain.get(key), "solana_rpc"
            elif rc is not None:
                val, src = rc.get(key, (rc.get("token") or {}).get(key)), "rugcheck"
            else:
                ev.missing(code, f"{label} unbekannt", severity="critical")
                continue
            m[key] = val
            if val:
                ev.fact(code, f"{label} ist aktiv ({str(val)[:8]}…) – Entwickler kann "
                              f"{'neue Token erzeugen' if code == 'MINT_AUTHORITY' else 'Wallets einfrieren'}",
                        value=val, severity="critical", source=src)
            else:
                ev.fact(code, f"{label} widerrufen", severity="info", source=src)

        if rc:
            self._extensions(rc, ev, chain)
            self._holders(rc, ev, m, sec)
            self._liquidity_lock(rc, ev, m, sec)
            if rc.get("rugged"):
                ev.fact("RUGGED", "RugCheck markiert den Token als bereits gerugged", severity="critical")
            for r in rc.get("risks") or []:
                lvl = (r.get("level") or "").lower()
                if lvl == "danger":
                    ev.suspicion("RC_" + str(r.get("name", "risk")).upper().replace(" ", "_")[:40],
                                 f"RugCheck: {r.get('name')} – {r.get('description', '')}", severity="high")
                elif lvl == "warn":
                    ev.suspicion("RC_" + str(r.get("name", "risk")).upper().replace(" ", "_")[:40],
                                 f"RugCheck-Hinweis: {r.get('name')}", severity="low")
            m["holders"] = rc.get("totalHolders")
        self._sells(ctx, ev, m)
        quality = (0.7 if rc else 0.3) + (0.2 if chain else 0) + (0.1 if ctx.trades else 0)
        return self._finish(ctx, ev, m, quality, sec.max_rug_risk)

    def _extensions(self, rc: dict, ev: Ev, chain: dict | None) -> None:
        ext = rc.get("token_extensions") or {}
        if ext.get("permanentDelegate"):
            ev.fact("PERMANENT_DELEGATE", "Token-2022 Permanent Delegate: jemand kann Token aus jeder Wallet bewegen",
                    severity="critical")
        if ext.get("nonTransferable"):
            ev.fact("NON_TRANSFERABLE", "Token ist nicht übertragbar", severity="critical")
        das = ext.get("defaultAccountState")
        if das and "frozen" in str(das).lower():
            ev.fact("DEFAULT_FROZEN", "Neue Token-Konten starten eingefroren", severity="critical")
        if ext.get("transferHook"):
            ev.fact("TRANSFER_HOOK", "Transfer Hook aktiv: eigenes Programm kann Verkäufe blockieren",
                    severity="critical")
        fee = _num((rc.get("transferFee") or {}).get("pct"))
        if fee > 0 or ext.get("transferFeeConfig"):
            ev.fact("TRANSFER_FEE", f"Transfer-Gebühr {fee:.1f} % bei jeder Übertragung", value=fee, severity="high")

    def _holders(self, rc: dict, ev: Ev, m: dict, sec) -> None:
        known = rc.get("knownAccounts") or {}
        markets = {mk.get("pubkey") for mk in rc.get("markets") or []}
        holders = []
        for h in rc.get("topHolders") or []:
            owner, addr = h.get("owner"), h.get("address")
            typ = (known.get(owner) or known.get(addr) or {}).get("type", "")
            if typ.upper() in EXCLUDED_ACCOUNT_TYPES or owner in markets or owner in BURN_ADDRESSES:
                continue
            holders.append(h)
        if not rc.get("topHolders"):
            ev.missing("HOLDERS", "Keine Holder-Liste verfügbar", severity="critical")
            return
        top1 = _num(holders[0].get("pct")) if holders else 0.0
        top10 = sum(_num(h.get("pct")) for h in holders[:10])
        m["top1_pct"], m["top10_pct"] = round(top1, 2), round(top10, 2)
        for val, th, code, label in ((top1, sec.top1_pct, "TOP1_CONCENTRATION", "größte Wallet"),
                                     (top10, sec.top10_pct, "TOP10_CONCENTRATION", "Top-10-Wallets")):
            lvl = _level(val, th)
            if lvl:
                ev.fact(code, f"{label} hält {val:.1f} % (ohne Pools)", value=round(val, 2), severity=lvl)
        supply = _num((rc.get("token") or {}).get("supply"))
        creator_pct = _num(rc.get("creatorBalance")) / supply * 100 if supply > 0 else 0.0
        m["creator_pct"] = round(creator_pct, 3)
        lvl = _level(creator_pct, sec.creator_pct)
        if lvl:
            ev.fact("CREATOR_HOLDING", f"Ersteller hält noch {creator_pct:.1f} %", value=creator_pct, severity=lvl)
        insider_pct = sum(_num(h.get("pct")) for h in holders if h.get("insider"))
        for n in rc.get("insiderNetworks") or []:
            if int(n.get("size") or 0) <= 50 and supply > 0:
                insider_pct = max(insider_pct, _num(n.get("currentHolding")) / supply * 100)
        m["insider_pct"] = round(insider_pct, 2)
        lvl = _level(insider_pct, sec.insider_pct)
        if lvl:
            ev.suspicion("INSIDER_NETWORK", f"Verbundene Insider-Wallets halten {insider_pct:.1f} %",
                         value=insider_pct, severity=lvl)
        elif int(rc.get("graphInsidersDetected") or 0) > 0:
            ev.suspicion("INSIDERS_DETECTED", f"{rc['graphInsidersDetected']} Insider-Wallets im Transfer-Graph",
                         severity="medium")

    def _liquidity_lock(self, rc: dict, ev: Ev, m: dict, sec) -> None:
        mk = [x for x in rc.get("markets") or [] if x.get("lp")]
        if not mk:
            ev.missing("LP_STATUS", "LP-Status unbekannt (kein Markt im RugCheck-Bericht)", severity="critical")
            return
        best = max(mk, key=lambda x: _num((x["lp"]).get("quoteUSD")) + _num(x["lp"].get("baseUSD")))
        locked = _num(best["lp"].get("lpLockedPct"))
        m["lp_locked_pct"] = round(locked, 1)
        lvl = _level(locked, sec.lp_locked_pct, higher_is_worse=False)
        if lvl:
            ev.fact("LP_UNLOCKED", f"Nur {locked:.0f} % der Liquidität gesperrt/verbrannt", value=locked, severity=lvl)
        else:
            ev.fact("LP_LOCKED", f"{locked:.0f} % der Liquidität gesperrt/verbrannt", value=locked)

    def _sells(self, ctx: TokenContext, ev: Ev, m: dict) -> None:
        buys, sells = ctx.tx("h1", "buys"), ctx.tx("h1", "sells")
        sell_trades = [t for t in ctx.trades if t.kind == "sell"]
        sellers = {t.wallet for t in sell_trades}
        buyers = {t.wallet for t in ctx.trades if t.kind == "buy"}
        m["unique_sellers"] = len(sellers)
        if buys > 20 and sells == 0 and not sell_trades:
            ev.suspicion("NO_SELLS", f"{buys} Käufe, aber kein Verkauf in 1 h – Verkauf evtl. blockiert (Honeypot)",
                         severity="critical", source="dexscreener")
        elif ctx.trades and len(buyers) > 30 and len(sellers) < 3:
            ev.suspicion("FEW_SELLERS", f"Nur {len(sellers)} verschiedene Verkäufer bei {len(buyers)} Käufern",
                         severity="high", source="geckoterminal")
        elif sell_trades:
            ev.fact("SELLS_OBSERVED", f"{len(sellers)} verschiedene Wallets haben verkauft", source="geckoterminal")
        else:
            ev.missing("SELLS", "Keine Trade-Daten, Verkaufbarkeit nicht beobachtet", severity="low")

    def _finish(self, ctx: TokenContext, ev: Ev, m: dict, quality: float, max_risk: float) -> AgentReport:
        risk = min(100.0, sum(SEV_POINTS.get(e.severity, 0) for e in ev.items if e.kind.value != "missing")
                   + sum(100 if e.severity == "critical" else 10 for e in ev.items if e.kind.value == "missing"))
        m["rug_risk"] = round(risk, 1)
        criticals = [e for e in ev.items if e.severity == "critical"]
        blocked = bool(criticals)
        if risk > max_risk:
            blocked = True
        summary = (f"Rug-Risiko {risk:.0f}/100 – BLOCK: " + "; ".join(e.message for e in criticals[:2])
                   if blocked else f"Rug-Risiko {risk:.0f}/100 – keine kritischen Befunde")
        conf = 0.95 if (ctx.rugcheck and ctx.onchain_mint) else 0.8 if ctx.rugcheck else 0.4
        return self.report(100 - risk, conf, quality, Signal.BLOCK if blocked else None, ev, m, summary)
