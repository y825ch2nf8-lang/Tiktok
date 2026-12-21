"""Live-Tor: echtes Geld erst, wenn ALLE Bedingungen erfüllt sind. Jede Prüfung mit deutscher Begründung."""
from __future__ import annotations

from datetime import datetime, timezone

from pydantic import BaseModel

from app.backtest.metrics import max_drawdown_pct
from app.core.models import utcnow
from app.core.settings import LIVE_CONFIRM_PHRASE, Settings
from app.data import jupiter
from app.engine.keys import KeyLoadError, file_is_private, load_keypair


class GateCheck(BaseModel):
    name: str
    ok: bool
    detail: str


class GateResult(BaseModel):
    passed: bool
    checks: list[GateCheck]
    checked_at: str = ""

    def failed(self) -> list[GateCheck]:
        return [c for c in self.checks if not c.ok]


class LiveGate:
    def __init__(self, settings: Settings, repo):
        self.s, self.repo = settings, repo

    async def check(self, now: datetime | None = None) -> GateResult:
        now = now or utcnow()
        lv = self.s.live
        checks: list[GateCheck] = []

        def add(name: str, ok: bool, yes: str, no: str) -> None:
            checks.append(GateCheck(name=name, ok=bool(ok), detail=yes if ok else no))

        add("Config", lv.enabled, "live.enabled ist true", "live.enabled ist false (config.yaml) – Live ist aus")
        add("Bestätigung", self.s.live_confirmed, "LIVE_TRADING_CONFIRM ist korrekt gesetzt",
            f'LIVE_TRADING_CONFIRM fehlt oder ist falsch – genauer Satz: "{LIVE_CONFIRM_PHRASE}"')

        paper = await self.repo.get_kv("paper_wallet") or {}
        started = paper.get("started_at")
        days = 0.0
        if started:
            dt = datetime.fromisoformat(started)
            dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
            days = (now - dt).total_seconds() / 86400
        add("Paper-Dauer", days >= lv.min_paper_days, f"{days:.1f} Tage Paper-Trading",
            f"erst {days:.1f} von {lv.min_paper_days:.0f} Tagen Paper-Trading")

        closed = [p for p in await self.repo.closed_positions(limit=100_000) if p.mode == "paper"]
        add("Paper-Trades", len(closed) >= lv.min_paper_trades, f"{len(closed)} abgeschlossene Paper-Trades",
            f"erst {len(closed)} von {lv.min_paper_trades} abgeschlossenen Paper-Trades")
        pnls = [p.pnl_usd for p in closed]
        total = sum(pnls)
        add("Gewinn", total > 0, f"Paper-Gewinn {total:+.2f} $", f"Paper-Ergebnis {total:+.2f} $ – muss positiv sein")
        wins, losses = sum(x for x in pnls if x > 0), -sum(x for x in pnls if x < 0)
        pf = wins / losses if losses > 0 else (99.0 if wins > 0 else 0.0)
        add("Profit-Faktor", pf >= lv.min_profit_factor, f"Profit-Faktor {pf:.2f}",
            f"Profit-Faktor {pf:.2f} < {lv.min_profit_factor}")
        curve = [r["equity_usd"] for r in await self.repo.equity_curve(limit=100_000)]
        start = paper.get("start_usd")
        dd = max_drawdown_pct(([start] if start else []) + curve)
        add("Drawdown", curve and dd < lv.max_drawdown_pct, f"max. Drawdown {dd:.1f} %",
            f"max. Drawdown {dd:.1f} % (Grenze {lv.max_drawdown_pct:.0f} %)" if curve else "keine Equity-Daten")
        open_paper = [p for p in await self.repo.open_positions() if p.mode == "paper"]
        add("Paper-Positionen", not open_paper, "keine offenen Paper-Positionen",
            f"{len(open_paper)} offene Paper-Positionen – erst schließen, sonst würde Live sie verwalten")

        path = self.s.keypair_path
        if not path:
            add("Schlüssel", False, "", "SOLANA_KEYPAIR_PATH ist nicht gesetzt")
        else:
            try:
                kp = load_keypair(path)
                pk = str(kp.pubkey)
                del kp
                if file_is_private(path):
                    add("Schlüssel", True, f"Wallet {pk[:4]}…{pk[-4:]} geladen, Datei nur für dich lesbar", "")
                else:
                    add("Schlüssel", False, "", "Schlüsseldatei ist für andere Benutzer lesbar – erst "
                        "`chmod 600` auf die Datei, dann erneut prüfen")
            except KeyLoadError as e:
                add("Schlüssel", False, "", str(e))
        add("Jupiter-API-Key", bool(self.s.jupiter_api_key), "JUPITER_API_KEY gesetzt",
            "JUPITER_API_KEY fehlt (kostenlos über portal.jup.ag)")
        add("Jupiter-Endpunkte", jupiter.ENDPOINTS_VERIFIED, f"geprüft: {jupiter.VERIFIED_SOURCE}",
            "Jupiter-Endpunkte nicht gegen die Doku geprüft")
        cap = lv.max_capital_eur
        add("Kapitaldeckel", 0 < cap <= self.s.risk.start_capital_eur * 10,
            f"höchstens {cap:.0f} € werden genutzt, Rest im Wallet wird ignoriert", "live.max_capital_eur ungültig")
        return GateResult(passed=all(c.ok for c in checks), checks=checks, checked_at=now.isoformat())
