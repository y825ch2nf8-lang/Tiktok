"""Baut realistische TokenContexts für Tests (gesunder Coin, jede Eigenschaft überschreibbar)."""
from __future__ import annotations

import math
import random
from datetime import timedelta

from app.core.models import Candle, SourceStatus, Trade, TokenContext, utcnow

MINT = "Good1111111111111111111111111111111111111pump"
POOL = "Pool111111111111111111111111111111111111111"


def uptrend_candles(n=100, start=0.001, step=0.004, minutes=5, noise=0.01, seed=1, vol=500.0):
    rnd = random.Random(seed)
    now = int(utcnow().timestamp()) // 60 * 60
    out, price = [], start
    for i in range(n):
        o = price
        drift = step * (1 if i % 7 else -2.5)  # Trend mit kleinen Rücksetzern
        c = max(o * (1 + drift + rnd.uniform(-noise, noise)), 1e-12)
        h, l = max(o, c) * (1 + rnd.uniform(0, noise)), min(o, c) * (1 - rnd.uniform(0, noise))
        out.append(Candle(ts=now - (n - i) * minutes * 60, o=o, h=h, l=l, c=c, v=vol * (1 + rnd.random())))
        price = c
    return out


def flat_candles(n=100, price=0.001, minutes=5):
    now = int(utcnow().timestamp()) // 60 * 60
    return [Candle(ts=now - (n - i) * minutes * 60, o=price, h=price, l=price, c=price, v=100) for i in range(n)]


def healthy_trades(n=120, seed=2):
    rnd = random.Random(seed)
    now = utcnow()
    out = []
    for i in range(n):
        kind = "buy" if rnd.random() < 0.6 else "sell"
        out.append(Trade(ts=now - timedelta(seconds=30 * i), wallet=f"W{rnd.randint(0, 10_000)}", kind=kind,
                         usd=round(math.exp(rnd.uniform(1, 6)), 2), price_usd=0.0012, tx=f"tx{i}"))
    return out


def clean_rugcheck(mint=MINT, supply=1_000_000_000_000_000):
    holders = [{"address": "PoolTA", "owner": POOL, "pct": 18.0, "insider": False}]
    holders += [{"address": f"H{i}", "owner": f"Holder{i}", "pct": 2.0 - i * 0.1, "insider": False} for i in range(10)]
    return {
        "mint": mint, "mintAuthority": None, "freezeAuthority": None, "rugged": False,
        "creator": "Creator111", "creatorBalance": supply // 1000,  # 0,1 %
        "token": {"supply": supply, "decimals": 6, "mintAuthority": None, "freezeAuthority": None},
        "token_extensions": None, "transferFee": {"pct": 0},
        "topHolders": holders, "knownAccounts": {POOL: {"name": "Pump Fun AMM", "type": "AMM"}},
        "markets": [{"pubkey": POOL, "marketType": "pump_fun_amm",
                     "lp": {"lpLockedPct": 100, "quoteUSD": 30000, "baseUSD": 30000}}],
        "risks": [], "totalHolders": 900, "graphInsidersDetected": 0, "insiderNetworks": None,
    }


def make_ctx(**overrides) -> TokenContext:
    base = dict(
        mint=MINT, symbol="GOOD", name="Good Cat AI", pool=POOL, dex_id="pumpswap",
        quote_mint="So11111111111111111111111111111111111111112", age_min=180, price_usd=0.0012,
        liquidity_usd=60000, fdv_usd=600000,
        volume={"m5": 3000, "h1": 30000, "h6": 120000, "h24": 300000},
        txns={"m5": {"buys": 40, "sells": 25}, "h1": {"buys": 400, "sells": 260},
              "h6": {"buys": 2000, "sells": 1500}, "h24": {"buys": 5000, "sells": 4000}},
        price_change={"m5": 1.5, "h1": 12.0, "h6": 35.0, "h24": 60.0},
        candles={"1m": uptrend_candles(120, minutes=1, step=0.001, seed=3),
                 "5m": uptrend_candles(100), "15m": uptrend_candles(96, minutes=15, step=0.006, seed=4)},
        trades=healthy_trades(), rugcheck=clean_rugcheck(),
        socials=[{"type": "twitter", "url": "https://x.com/good"}, {"type": "telegram", "url": "https://t.me/good"}],
        websites=[{"label": "Website", "url": "https://good.example"}], has_profile=True,
        sol_price_usd=57.0,
    )
    base.update(overrides)
    ctx = TokenContext(**base)
    if "sources" not in overrides:
        for k in ("dexscreener", "ohlcv_1m", "ohlcv_5m", "ohlcv_15m", "trades", "rugcheck"):
            ctx.sources[k] = SourceStatus(ok=True)
    return ctx
