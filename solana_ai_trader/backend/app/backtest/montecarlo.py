"""Monte Carlo: Trade-Ergebnisse tausendfach neu mischen → Verteilung von Endkapital, Drawdown, Not-Aus-Risiko."""
from __future__ import annotations

import numpy as np


def monte_carlo(trade_returns: list[float], start_equity: float, n_paths: int = 5000, kill_loss: float = 30,
                seed: int = 0, n_trades: int | None = None) -> dict:
    """trade_returns: Gewinn/Verlust je Trade in derselben Währung wie start_equity.
    Ein Pfad endet, sobald der Verlust kill_loss erreicht (der Not-Aus stoppt den Bot)."""
    r = np.asarray(trade_returns, dtype=float)
    if r.size == 0:
        return {"p5": start_equity, "p50": start_equity, "p95": start_equity, "ruin_prob": 0.0, "dd_p95": 0.0,
                "n_paths": 0, "n_trades": 0}
    n = n_trades or r.size
    rng = np.random.default_rng(seed)
    paths = start_equity + np.cumsum(rng.choice(r, size=(n_paths, n), replace=True), axis=1)
    floor = start_equity - kill_loss
    hit = paths <= floor
    ruined = hit.any(axis=1)
    first = np.where(ruined, hit.argmax(axis=1), n - 1)
    final = paths[np.arange(n_paths), first]
    # nach dem Not-Aus bleibt das Kapital stehen
    idx = np.arange(n)[None, :]
    frozen = np.where(idx <= first[:, None], paths, final[:, None])
    full = np.concatenate([np.full((n_paths, 1), start_equity), frozen], axis=1)
    peaks = np.maximum.accumulate(full, axis=1)
    dd = ((peaks - full) / np.where(peaks > 0, peaks, 1)).max(axis=1) * 100
    p5, p50, p95 = np.percentile(final, [5, 50, 95])
    return {"p5": round(float(p5), 2), "p50": round(float(p50), 2), "p95": round(float(p95), 2),
            "ruin_prob": round(float(ruined.mean()), 4), "dd_p95": round(float(np.percentile(dd, 95)), 2),
            "n_paths": int(n_paths), "n_trades": int(n)}
