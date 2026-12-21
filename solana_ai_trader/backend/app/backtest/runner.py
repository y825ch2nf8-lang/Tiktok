"""Kompletter Backtest-Lauf: Simulation mit Rug-Szenario, Monte Carlo, Walk-forward, ggf. Vorschlag zur Freigabe."""
from __future__ import annotations

from app.agents.strategy_learner import StrategyLearner
from app.backtest.data import TokenSeries
from app.backtest.montecarlo import monte_carlo
from app.backtest.simulator import Simulator
from app.backtest.walkforward import walk_forward
from app.core.models import utcnow
from app.core.settings import Settings

HONEST_NOTES = [
    "Backtests zeigen Vergangenheit, keine Zukunft. Memecoins verhalten sich morgen anders als gestern.",
    "Sicherheits- und Wallet-Daten gibt es historisch nicht – der Backtest-Einstieg ist eine vereinfachte Kerzen-Regel.",
    "GeckoTerminal-Kerzen enthalten nur Coins, die heute noch existieren (Survivorship-Bias) → eher zu optimistisch.",
    "Maßgeblich sind die eigenen Recorder-Daten und das Paper-Trading.",
]


async def run_backtest(settings: Settings, series: list[TokenSeries], repo=None, rug_prob: float | None = None,
                       seed: int = 0, mc_paths: int | None = None, folds: int | None = None,
                       grid: dict | None = None) -> dict:
    b = settings.backtest
    rug = b.rug_prob if rug_prob is None else rug_prob
    eur = settings.eur_usd_fallback
    start = settings.risk.start_capital_eur * eur
    res = Simulator(settings).run(series, rug_prob=rug, seed=seed)
    mc = monte_carlo([t.pnl_usd for t in res.trades], start, n_paths=mc_paths or b.mc_paths,
                     kill_loss=settings.risk.total_loss_kill_eur * eur, seed=seed)
    wf = walk_forward(series, grid or b.grid, folds=folds or b.folds, settings=settings, rug_prob=rug, seed=seed)
    proposal = None
    if wf.stable:
        proposal = StrategyLearner().propose(wf.model_dump(), wf.baseline_oos_metrics)
        if proposal and repo is not None:
            await repo.save_proposal(proposal)
    report = {
        "created_at": utcnow().isoformat(), "series": len(series), "rug_prob": rug,
        "sources": sorted({s.source for s in series if s.source}),
        "metrics": res.metrics, "start_equity_usd": start,
        "equity_curve": res.equity_curve[-500:],
        "trades": [t.to_dict() for t in res.trades[-200:]],
        "monte_carlo": mc,
        "walk_forward": {"stable": wf.stable, "reason": wf.reason, "best_params": wf.best_params,
                         "oos_metrics": wf.oos_metrics, "baseline_oos_metrics": wf.baseline_oos_metrics,
                         "folds": [{k: f[k] for k in ("fold", "train_start", "train_end", "test_start", "test_end",
                                                      "best_params", "test_metrics")} for f in wf.per_fold]},
        "proposal": proposal.model_dump(mode="json") if proposal else None,
        "notes": HONEST_NOTES + res.notes,
    }
    if repo is not None:
        await repo.set_kv("last_backtest", report)
    return report
