"""Walk-forward: Parameter nur auf der Vergangenheit wählen, auf dem folgenden Zeitraum prüfen (gegen Overfitting)."""
from __future__ import annotations

import itertools
from collections import Counter

from pydantic import BaseModel

from app.backtest.data import TokenSeries
from app.backtest.metrics import metrics
from app.backtest.simulator import Simulator
from app.core.settings import Settings, load_settings


class WalkForwardResult(BaseModel):
    per_fold: list[dict]
    oos_metrics: dict
    baseline_oos_metrics: dict
    best_params: dict
    stable: bool
    reason: str = ""


def _objective(m: dict) -> tuple:
    # erst genug Trades, dann Erwartungswert je Trade, dann Gesamtrendite
    return (m["n_trades"] >= 3, m["expectancy"], m["total_return"])


def _oos_metrics(trades, start_equity: float) -> dict:
    eq, curve = start_equity, [(0, start_equity)]
    for t in sorted(trades, key=lambda x: x.exit_ts):
        eq += t.pnl_usd
        curve.append((t.exit_ts, eq))
    return metrics(trades, curve)


def walk_forward(series: list[TokenSeries], param_grid: dict[str, list], folds: int = 4,
                 settings: Settings | None = None, rug_prob: float = 0.0, seed: int = 0,
                 signal=None) -> WalkForwardResult:
    s = settings or load_settings()
    all_ts = [c.ts for ser in series for c in ser.candles_5m]
    if not all_ts or folds < 1:
        return WalkForwardResult(per_fold=[], oos_metrics=metrics([], []), baseline_oos_metrics=metrics([], []),
                                 best_params={}, stable=False, reason="Keine Daten")
    t0, t1 = min(all_ts), max(all_ts) + 300
    bounds = [int(t0 + (t1 - t0) * j / (folds + 1)) for j in range(folds + 2)]
    keys = list(param_grid)
    combos = [dict(zip(keys, vals)) for vals in itertools.product(*(param_grid[k] for k in keys))] or [{}]
    cache: dict = {}
    start_eq = s.risk.start_capital_eur * s.eur_usd_fallback
    per_fold, oos, base_oos, chosen = [], [], [], []
    for k in range(folds):
        tr0, tr1, te0, te1 = bounds[0], bounds[k + 1], bounds[k + 1], bounds[k + 2]
        best, best_m = combos[0], None
        for params in combos:
            m = Simulator(s, params, signal, cache).run(series, rug_prob, seed, start_ts=tr0, end_ts=tr1).metrics
            if best_m is None or _objective(m) > _objective(best_m):
                best, best_m = params, m
        test = Simulator(s, best, signal, cache).run(series, rug_prob, seed, start_ts=te0, end_ts=te1)
        base = Simulator(s, None, signal, cache).run(series, rug_prob, seed, start_ts=te0, end_ts=te1)
        oos.extend(test.trades)
        base_oos.extend(base.trades)
        chosen.append(tuple(sorted(best.items())))
        per_fold.append({"fold": k + 1, "train_start": tr0, "train_end": tr1, "test_start": te0, "test_end": te1,
                         "best_params": best, "train_metrics": best_m, "test_metrics": test.metrics,
                         "baseline_test_metrics": base.metrics})
    counts = Counter(chosen)
    top, n_top = counts.most_common(1)[0]
    if n_top == 1:
        top = chosen[-1]                     # kein Favorit: jüngste Wahl
    with_trades = [f for f in per_fold if f["test_metrics"]["n_trades"] > 0]
    positive = [f for f in with_trades if f["test_metrics"]["expectancy"] > 0]
    oos_m = _oos_metrics(oos, start_eq)
    stable = (n_top >= (folds + 1) // 2 and bool(with_trades) and len(positive) / len(with_trades) >= 0.6
              and oos_m["n_trades"] >= s.backtest.min_trades)
    reason = ("stabil: gleiche Parameter in mehreren Folds, Out-of-Sample überwiegend positiv" if stable else
              f"nicht stabil (Parameter {n_top}/{folds} gleich, positive Folds {len(positive)}/{len(with_trades)}, "
              f"OOS-Trades {oos_m['n_trades']} < {s.backtest.min_trades} nötig)"
              if oos_m["n_trades"] < s.backtest.min_trades else
              f"nicht stabil (Parameter {n_top}/{folds} gleich, positive Folds {len(positive)}/{len(with_trades)})")
    return WalkForwardResult(per_fold=per_fold, oos_metrics=oos_m, baseline_oos_metrics=_oos_metrics(base_oos, start_eq),
                             best_params=dict(top), stable=stable, reason=reason)
