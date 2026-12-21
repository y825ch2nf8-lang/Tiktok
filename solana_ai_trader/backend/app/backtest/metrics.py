"""Kennzahlen eines Backtests."""
from __future__ import annotations


def max_drawdown_pct(values: list[float]) -> float:
    peak, dd = None, 0.0
    for v in values:
        peak = v if peak is None or v > peak else peak
        if peak and peak > 0:
            dd = max(dd, (peak - v) / peak * 100)
    return dd


def metrics(trades, equity) -> dict:
    """trades: Objekte mit pnl_usd und return_pct; equity: [(ts, wert), ...]."""
    n = len(trades)
    pnls = [t.pnl_usd for t in trades]
    gross_win = sum(p for p in pnls if p > 0)
    gross_loss = -sum(p for p in pnls if p < 0)
    if gross_loss > 0:
        pf = gross_win / gross_loss
    else:
        pf = 99.0 if gross_win > 0 else None      # keine Verluste: gedeckelt, damit JSON-tauglich
    vals = [v for _, v in equity]
    total = (vals[-1] / vals[0] - 1) * 100 if len(vals) >= 2 and vals[0] > 0 else 0.0
    wins = [t.return_pct for t in trades if t.pnl_usd > 0]
    losses = [t.return_pct for t in trades if t.pnl_usd <= 0]
    return {
        "n_trades": n,
        "total_return": round(total, 4),
        "pnl_usd": round(sum(pnls), 4),
        "win_rate": round(len(wins) / n, 4) if n else None,
        "profit_factor": round(pf, 4) if pf is not None else None,
        "max_drawdown": round(max_drawdown_pct(vals), 4),
        "expectancy": round(sum(t.return_pct for t in trades) / n, 4) if n else 0.0,
        "avg_win_pct": round(sum(wins) / len(wins), 4) if wins else None,
        "avg_loss_pct": round(sum(losses) / len(losses), 4) if losses else None,
    }
