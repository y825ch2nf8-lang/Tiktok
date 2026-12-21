"""Backtest-Simulator: dieselben Ausstiegsregeln, Gebühren und Verlustgrenzen wie im Paper-Trading.

Regeln gegen Selbstbetrug:
- Entscheidung bei Kerze i sieht nur Kerzen ≤ i; Kauf frühestens zum Open von Kerze i+1.
- Berühren Stop und Take-Profit dieselbe Kerze, zählt der Stop (pessimistisch).
- Trailing-Stop greift erst ab der Kerze nach dem Take-Profit (Reihenfolge innerhalb einer Kerze ist unbekannt).
- Gap unter den Stop → Verkauf zum (schlechteren) Open.
- Rug-Szenario: mit Wahrscheinlichkeit p fällt der Kurs 1–N Kerzen nach dem Kauf auf 10 %, Liquidität auf 10 %.
"""
from __future__ import annotations

import random
from dataclasses import dataclass, field
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from app.agents import indicators as ind
from app.agents.exit_optimizer import ExitOptimizer
from app.backtest.data import TokenSeries
from app.backtest.metrics import metrics
from app.core.models import TokenContext
from app.core.settings import Settings, apply_params
from app.engine.fees import FeeModel, price_impact

STEP = 300


@dataclass
class BtTrade:
    mint: str
    entry_ts: int
    exit_ts: int
    entry_price: float
    exit_price: float
    size_usd: float
    pnl_usd: float
    return_pct: float
    fees_usd: float
    reason: str
    rugged: bool = False
    partial_exits: int = 0

    def to_dict(self) -> dict:
        return self.__dict__.copy()


@dataclass
class BacktestResult:
    trades: list[BtTrade]
    equity_curve: list[tuple[int, float]]
    metrics: dict
    params: dict = field(default_factory=dict)
    notes: list[str] = field(default_factory=list)


@dataclass
class _Pos:
    k: int
    mint: str
    entry_idx: int
    entry_ts: int
    entry_price: float
    qty: float
    remaining: float
    size_usd: float
    cash_out: float
    rent: float
    fees: float
    stop: float
    tp_price: float
    tp_frac: float
    trail_pct: float
    entry_liq: float
    rug_idx: int | None
    proceeds: float = 0.0
    tp_hit: bool = False
    high: float = 0.0
    partials: int = 0
    sold_qty_value: float = 0.0


class TechnicalSignal:
    """Vereinfachte Einstiegsregel nur aus Kerzen: Trend, RSI, Momentum ohne extremen Pump, steigendes Volumen."""

    def __init__(self, s: Settings):
        self.b, self.max_rsi = s.backtest, s.entry.max_rsi_5m
        self.min_liq, self.max_rug = s.liquidity.min_liquidity_usd, s.security.max_rug_risk

    def key(self) -> tuple:
        return (tuple(sorted(self.b.model_dump(exclude={"grid"}).items())), self.max_rsi, self.min_liq, self.max_rug)

    def __call__(self, cs, liq: float, series: TokenSeries) -> bool:
        b = self.b
        if len(cs) < max(b.ema_slow + 2, 31):
            return False
        if liq and liq < self.min_liq:
            return False
        risk = (series.security or {}).get("rug_risk")
        if risk is not None and risk > self.max_rug:
            return False
        closes = [c.c for c in cs]
        last = closes[-1]
        if last <= 0:
            return False
        fast, slow = ind.ema(closes, b.ema_fast)[-1], ind.ema(closes, b.ema_slow)[-1]
        r = ind.rsi(closes)
        mom = ind.pct_change(last, closes[-13])
        vols = [c.v for c in cs]
        recent, base = sum(vols[-6:]) / 6, sum(vols[-30:-6]) / 24
        return (last > fast > slow and r is not None and b.rsi_min <= r <= self.max_rsi and mom is not None
                and b.min_momentum_pct <= mom <= b.max_momentum_pct and (base <= 0 or recent >= base * b.volume_mult))


class _RiskTracker:
    """Not-Aus, Tagesverlust (Europe/Berlin) und Verlustserie – wie die Risk-Engine im Bot."""

    def __init__(self, s: Settings, start_equity: float):
        eur = s.eur_usd_fallback
        self.r, self.start = s.risk, start_equity
        self.kill_usd, self.daily_usd = s.risk.total_loss_kill_eur * eur, s.risk.daily_loss_limit_eur * eur
        self.tz = ZoneInfo(s.risk.timezone)
        self.day, self.day_start, self.paused_day = None, start_equity, None
        self.streak, self.pause_until, self.killed = 0, 0, False

    def update(self, ts: int, equity: float) -> None:
        day = datetime.fromtimestamp(ts, timezone.utc).astimezone(self.tz).date()
        if day != self.day:
            self.day, self.day_start = day, equity
        if equity <= self.start - self.kill_usd:
            self.killed = True
        if equity <= self.day_start - self.daily_usd:
            self.paused_day = day

    def on_close(self, ts: int, pnl: float) -> None:
        self.streak = self.streak + 1 if pnl < 0 else 0
        if self.streak >= self.r.loss_streak:
            self.pause_until, self.streak = ts + int(self.r.loss_streak_pause_h * 3600), 0

    def can_open(self, ts: int) -> bool:
        return not self.killed and self.paused_day != self.day and ts >= self.pause_until


class Simulator:
    def __init__(self, settings: Settings, params: dict | None = None, signal=None, cache: dict | None = None):
        self.s = settings.model_copy(deep=True)
        self.params = dict(params or {})
        if self.params:
            apply_params(self.s, self.params)
        self.signal = signal or TechnicalSignal(self.s)
        self.fees = FeeModel(self.s)
        self.exit = ExitOptimizer()
        self.cache = cache if cache is not None else {}
        self.sol = self.s.backtest.sol_price_usd

    # --- Signale (nur Vergangenheit) ---------------------------------------------------------
    def _signals(self, ser: TokenSeries) -> list[bool]:
        key = (id(ser), self.signal.key()) if isinstance(self.signal, TechnicalSignal) else None
        if key is not None and key in self.cache:
            return self.cache[key]
        lb = max(self.s.backtest.lookback, 31)
        cs = ser.candles_5m
        out = [bool(self.signal(cs[max(0, i - lb + 1):i + 1], ser.liquidity[i], ser)) for i in range(len(cs))]
        if key is not None:
            self.cache[key] = out
        return out

    # --- Ausführung (gleiches Modell wie der Paper-Broker) ------------------------------------
    def _sell(self, pos: _Pos, qty: float, price: float, liq: float, dex: str | None) -> float:
        gross = qty * price
        c = self.fees.sell_cost(gross, liq, self.sol, dex)
        proceeds = max(0.0, gross - c.pool_fee_usd - c.impact_usd - c.latency_usd) - c.network_usd
        pos.fees += c.pool_fee_usd + c.impact_usd + c.latency_usd + c.network_usd
        pos.remaining -= qty
        pos.proceeds += proceeds
        pos.sold_qty_value += qty * price
        return proceeds

    def run(self, series_list: list[TokenSeries], rug_prob: float = 0.0, seed: int = 0,
            start_ts: int | None = None, end_ts: int | None = None) -> BacktestResult:
        s, rng = self.s, random.Random(seed)
        eur = s.eur_usd_fallback
        start_eq = cash = s.risk.start_capital_eur * eur
        max_trade, reserve = s.risk.max_trade_eur * eur, s.risk.reserve_eur * eur
        min_trade = s.risk.min_trade_eur * eur
        b = s.backtest
        risk = _RiskTracker(s, start_eq)
        sigs = [self._signals(ser) for ser in series_list]
        events = sorted((c.ts, k, i) for k, ser in enumerate(series_list) for i, c in enumerate(ser.candles_5m)
                        if (start_ts is None or c.ts >= start_ts) and (end_ts is None or c.ts < end_ts))
        pending: set[int] = set()
        open_pos: dict[int, _Pos] = {}
        last_close: dict[int, float] = {}
        last_idx: dict[int, int] = {}
        trades: list[BtTrade] = []
        curve: list[tuple[int, float]] = []

        def equity() -> float:
            return cash + sum(p.remaining * last_close.get(p.k, p.entry_price) for p in open_pos.values())

        def close(pos: _Pos, ts: int, price: float, liq: float, reason: str, rugged: bool = False) -> None:
            nonlocal cash
            ser = series_list[pos.k]
            cash += self._sell(pos, pos.remaining, max(price, 1e-15), liq, ser.dex_id) + pos.rent
            pnl = pos.proceeds + pos.rent - pos.cash_out
            trades.append(BtTrade(mint=pos.mint, entry_ts=pos.entry_ts, exit_ts=ts, entry_price=pos.entry_price,
                                  exit_price=pos.sold_qty_value / pos.qty if pos.qty else 0.0, size_usd=pos.size_usd,
                                  pnl_usd=pnl, return_pct=pnl / pos.size_usd * 100, fees_usd=pos.fees,
                                  reason=reason, rugged=rugged, partial_exits=pos.partials))
            del open_pos[pos.k]
            risk.on_close(ts, pnl)

        def open_(k: int, i: int, ts: int) -> None:
            nonlocal cash
            ser = series_list[k]
            c, liq = ser.candles_5m[i], ser.liquidity[i]
            if len(open_pos) >= s.risk.max_open_positions or not risk.can_open(ts) or c.o <= 0:
                return
            size = min(max_trade, cash - reserve)
            if size < min_trade:
                return
            if liq > 0:
                if price_impact(size, liq) * 100 > s.liquidity.max_entry_impact_pct:
                    return
                if self.fees.roundtrip_pct(size, liq, self.sol, ser.dex_id) > s.liquidity.max_roundtrip_cost_pct:
                    return
            cost = self.fees.buy_cost(size, liq, self.sol, ser.dex_id, new_account=True)
            cash_out = size + cost.network_usd + cost.rent_usd
            qty = (size - cost.pool_fee_usd - cost.impact_usd - cost.latency_usd) / c.o
            if qty <= 0 or cash_out > cash:
                return
            hist = ser.candles_5m[max(0, i - 60):i]     # nur Vergangenheit für die ATR
            plan = self.exit.plan(TokenContext(mint=ser.mint, candles={"5m": hist}), size / qty, s,
                                  self.fees.roundtrip_pct(size, liq, self.sol, ser.dex_id))
            rug_idx = i + rng.randint(1, max(1, b.rug_max_delay)) if rng.random() < rug_prob else None
            cash -= cash_out
            open_pos[k] = _Pos(k=k, mint=ser.mint, entry_idx=i, entry_ts=ts, entry_price=size / qty, qty=qty,
                               remaining=qty, size_usd=size, cash_out=cash_out, rent=cost.rent_usd,
                               fees=cost.pool_fee_usd + cost.impact_usd + cost.latency_usd + cost.network_usd,
                               stop=plan.stop_price, tp_price=plan.tp_levels[0][0], tp_frac=plan.tp_levels[0][1],
                               trail_pct=plan.trail_pct, entry_liq=liq, rug_idx=rug_idx, high=c.o)

        def manage(pos: _Pos, i: int, ts: int) -> None:
            nonlocal cash
            ser = series_list[pos.k]
            c, liq = ser.candles_5m[i], ser.liquidity[i]
            dex = ser.dex_id
            if pos.rug_idx is not None and i >= pos.rug_idx:
                close(pos, ts, c.o * b.rug_price_mult, liq * b.rug_liquidity_mult,
                      "Rug-Szenario: Liquidität abgezogen, Verkauf zum Gap-Preis", rugged=True)
                return
            if pos.entry_liq > 0 and liq > 0:
                drop = (1 - liq / pos.entry_liq) * 100
                if drop >= s.exits.liquidity_drop_exit_pct:
                    close(pos, ts, c.c, liq, f"Liquidität −{drop:.0f} % seit Einstieg")
                    return
            if c.o <= pos.stop:
                close(pos, ts, c.o, liq, "Stop-Loss (Kurslücke, Verkauf zum Open)")
                return
            if c.l <= pos.stop:
                close(pos, ts, pos.stop, liq, "Stop-Loss")
                return
            if pos.tp_hit:
                level = pos.high * (1 - pos.trail_pct / 100)
                if c.o <= level or c.l <= level:
                    close(pos, ts, min(c.o, level), liq, f"Trailing-Stop {pos.trail_pct:.0f} % unter dem Hoch")
                    return
                pos.high = max(pos.high, c.h)
            elif c.h >= pos.tp_price:
                cash += self._sell(pos, pos.remaining * pos.tp_frac, pos.tp_price, liq, dex)
                pos.tp_hit, pos.partials = True, pos.partials + 1
                pos.high = max(pos.tp_price, c.c)
            held_min = (ts + STEP - pos.entry_ts) / 60
            gain = (c.c / pos.entry_price - 1) * 100
            if held_min >= s.exits.time_stop_h * 60 and gain < s.exits.time_stop_min_gain_pct:
                close(pos, ts, c.c, liq, f"Zeit-Stop nach {s.exits.time_stop_h:.0f} h ohne genug Gewinn")

        prev_ts = None
        for ts, k, i in events:
            if prev_ts is not None and ts != prev_ts:
                risk.update(prev_ts, equity())
                curve.append((prev_ts, equity()))
            prev_ts = ts
            ser = series_list[k]
            if k in pending:
                pending.discard(k)
                open_(k, i, ts)
            if k in open_pos and open_pos[k].entry_idx <= i:
                manage(open_pos[k], i, ts)
            last_close[k], last_idx[k] = ser.candles_5m[i].c, i
            if k not in open_pos and sigs[k][i]:
                pending.add(k)
        if prev_ts is not None:
            for k, pos in list(open_pos.items()):
                ser = series_list[k]
                j = last_idx[k]
                close(pos, ser.candles_5m[j].ts, ser.candles_5m[j].c, ser.liquidity[j], "Ende des Testzeitraums")
            curve.append((prev_ts, equity()))
        notes = ["Momentum-Exit (Kauf-/Verkaufsdruck) wird mangels Transaktionsdaten nicht simuliert."]
        return BacktestResult(trades=trades, equity_curve=curve, metrics=metrics(trades, [(0, start_eq)] + curve),
                              params=self.params, notes=notes)
