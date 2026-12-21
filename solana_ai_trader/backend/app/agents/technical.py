"""Agent 8 – Technische Analyse über 1m/5m/15m: EMA, RSI, MACD, VWAP, Bollinger, Pivots, Breakouts."""
from __future__ import annotations

from app.agents import indicators as ind
from app.agents.base import Agent, Blackboard, Ev
from app.core.models import AgentReport, Candle, TokenContext

TF_WEIGHT = {"1m": 0.2, "5m": 0.5, "15m": 0.3}


def analyze_tf(candles: list[Candle]) -> dict | None:
    if len(candles) < 5:
        return None
    closes = [c.c for c in candles]
    last = closes[-1]
    e9, e21, e50 = ind.ema(closes, 9)[-1], ind.ema(closes, 21)[-1], ind.ema(closes, 50)[-1]
    r = ind.rsi(closes)
    m = ind.macd(closes)
    bb = ind.bollinger(closes)
    vw = ind.vwap(candles[-60:])
    sup, res = ind.pivots(candles[-60:])
    prev_high = max((c.h for c in candles[-21:-1]), default=None)
    score = 50.0
    score += 10 if e9 > e21 else -10
    if len(closes) >= 50:
        score += 6 if e21 > e50 else -6
    if r is not None:
        score += 6 if 50 <= r <= 70 else (-4 if r > 80 else -6 if r < 40 else 0)
    if m is not None:
        score += 6 if m[2] > 0 else -6
    if vw:
        score += 5 if last > vw else -5
    breakout = bool(prev_high and last > prev_high and candles[-1].v > (sum(c.v for c in candles[-21:-1]) / 20) * 1.3)
    if breakout:
        score += 6
    hh = len(res) >= 2 and res[-1] > res[-2]
    hl = len(sup) >= 2 and sup[-1] > sup[-2]
    if hh and hl:
        score += 6
    elif len(sup) >= 2 and sup[-1] < sup[-2]:
        score -= 6
    bb_pos = (last - bb[2]) / (bb[1] - bb[2]) if bb and bb[1] > bb[2] else None
    support = max((s for s in sup if s < last), default=None)
    resistance = min((x for x in res if x > last), default=None)
    return {"score": max(0.0, min(100.0, score)), "n": len(candles), "rsi": r, "ema9": e9, "ema21": e21,
            "macd_hist": m[2] if m else None, "vwap": vw, "bb_pos": bb_pos, "breakout": breakout,
            "structure": "aufwärts" if hh and hl else "abwärts" if len(sup) >= 2 and sup[-1] < sup[-2] else "unklar",
            "support": support, "resistance": resistance, "atr": ind.atr(candles), "last": last}


class TechnicalAnalyst(Agent):
    name = "technical"
    title = "Technical Analysis"

    async def analyze(self, ctx: TokenContext, board: Blackboard) -> AgentReport:
        ev = Ev("geckoterminal")
        tfs = {k: analyze_tf(ctx.candles.get(k) or []) for k in TF_WEIGHT}
        avail = {k: v for k, v in tfs.items() if v}
        if not avail:
            ev.missing("CANDLES", "Keine Kerzendaten", severity="high")
            return self.report(50, 0.1, 0.0, ev=ev, summary="Technik unbekannt – keine Kerzen")
        wsum = sum(TF_WEIGHT[k] for k in avail)
        score = sum(TF_WEIGHT[k] * v["score"] for k, v in avail.items()) / wsum
        bull = [k for k, v in avail.items() if v["score"] >= 60]
        if len(avail) >= 2 and len(bull) == len(avail):
            score += 5
            ev.fact("MTF_ALIGNED", f"Alle Zeitebenen bullish ({', '.join(avail)})")
        five = avail.get("5m") or next(iter(avail.values()))
        if five["breakout"]:
            ev.fact("BREAKOUT", "Ausbruch über das 20-Kerzen-Hoch mit erhöhtem Volumen")
        if five["rsi"] is not None and five["rsi"] > 80:
            ev.fact("RSI_OVERBOUGHT", f"RSI {five['rsi']:.0f} – überkauft", severity="medium")
        ev.fact("STRUCTURE", f"Trendstruktur (5m): {five['structure']}")
        n5 = len(ctx.candles.get("5m") or [])
        conf = 0.8 if n5 >= 50 else 0.5 if n5 >= 20 else 0.3
        missing = [k for k in TF_WEIGHT if k not in avail]
        if missing:
            ev.missing("TIMEFRAMES", f"Zeitebenen fehlen: {', '.join(missing)}", severity="low")
        metrics = {"rsi_5m": five["rsi"], "vwap_5m": five["vwap"], "ema9_5m": five["ema9"], "ema21_5m": five["ema21"],
                   "macd_hist_5m": five["macd_hist"], "bb_pos_5m": five["bb_pos"], "support": five["support"],
                   "resistance": five["resistance"], "atr_5m": five["atr"], "last": five["last"],
                   "tf_scores": {k: round(v["score"], 1) for k, v in avail.items()}}
        return self.report(score, conf, len(avail) / len(TF_WEIGHT), ev=ev, metrics=metrics,
                           summary=f"Technik {score:.0f}: Struktur {five['structure']}, RSI "
                                   f"{five['rsi']:.0f}" if five["rsi"] is not None else f"Technik {score:.0f}")
