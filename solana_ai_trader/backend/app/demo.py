"""Demo-Markt: synthetische Coins (gute, flache, Pump & Dump, unsichere, Rug-Pulls) ohne Internet.

Gleiche Methoden wie die echten Quellen (DexScreener, GeckoTerminal, RugCheck, Solana-RPC), damit der
komplette Bot – Agenten, Risk-Engine, Paper-Broker, Dashboard – ohne Netz und ohne Geld vorgeführt werden kann.
Alle Kurse sind ZUFALL. Sie sagen nichts über echte Coins aus.
"""
from __future__ import annotations

import math
import random
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from app.core.models import Candle, Trade, utcnow

SOL = "So11111111111111111111111111111111111111112"
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
CBBTC = "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij"
EURC = "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr"
# Schwankung je Stunde (log) und Trend der Vorgeschichte – EUR/USD bewegt sich wie eine Währung, nicht wie ein Coin
MARKET_VOL = {SOL: 0.012, CBBTC: 0.006, EURC: 0.0005}
MARKET_DRIFT = {SOL: 0.0012, CBBTC: 0.0006, EURC: 0.0}
B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
SUPPLY = 1_000_000_000

# Art → (Drift pro Minute, Volatilität pro Minute, Volumen-Faktor)
KINDS = {
    "gem": (0.0010, 0.010, 1.0),
    "flat": (0.0, 0.004, 0.25),
    "bleed": (-0.0020, 0.010, 0.6),
    "pump_dump": (0.0, 0.020, 1.6),
    "unsafe": (0.0010, 0.012, 0.9),
    "rug": (0.0010, 0.010, 1.0),
}
KIND_MIX = ["gem", "gem", "flat", "bleed", "pump_dump", "unsafe", "rug", "gem", "flat", "rug"]
WORDS = ["Cat", "Dog", "Frog", "Pepe", "Moon", "AI", "Agent", "Trump", "Bonk", "Wif", "Chad", "Doge", "Sol",
         "Pixel", "Turbo", "Meme", "Ape", "Rocket", "Neko", "Giga", "Based", "Elon", "Zen", "Bull"]


def _addr(rnd: random.Random, suffix: str = "") -> str:
    return "".join(rnd.choice(B58) for _ in range(44 - len(suffix))) + suffix


@dataclass
class DemoToken:
    mint: str
    pool: str
    symbol: str
    name: str
    kind: str
    dex_id: str
    created_at: datetime
    p0: float
    base_liq: float
    rug_after: int = 0                     # Rug nach so vielen Demo-Minuten ab Start (nur kind == "rug")
    minutes: list[list[float]] = field(default_factory=list)   # [o, h, l, c, v_usd]
    buy_share: list[float] = field(default_factory=list)
    liq: float = 0.0
    rugged: bool = False
    profile: bool = False
    seed: int = 0

    @property
    def price(self) -> float:
        return self.minutes[-1][3] if self.minutes else self.p0


class DemoMarket:
    """Hält alle synthetischen Kurse. seconds_per_step=None → nur manuell weiter mit step()."""

    def __init__(self, seed: int = 42, seconds_per_step: float | None = 5.0, n_tokens: int = 10,
                 clock=time.monotonic):
        self.rnd = random.Random(seed)
        self.seed = seed
        self.sps = seconds_per_step
        self.clock = clock
        self.last = clock()
        self.minute = 0
        self.tokens: dict[str, DemoToken] = {}
        self.by_pool: dict[str, DemoToken] = {}
        self.pro_wallets = [_addr(random.Random(seed * 100 + i), "pro") for i in range(6)]
        self.market = {  # Basis-Kurse grob nach echten Werten vom 21.12.2026, danach Zufall
            SOL: {"symbol": "SOL", "price": 57.7, "pool": _addr(self.rnd), "liq": 8_000_000, "hours": []},
            CBBTC: {"symbol": "cbBTC", "price": 45_100.0, "pool": _addr(self.rnd), "liq": 5_000_000, "hours": []},
            EURC: {"symbol": "EURC", "price": 1.071, "pool": _addr(self.rnd), "liq": 2_000_000, "hours": []},
        }
        self._init_market_history()
        kinds = list(KIND_MIX)
        self.rnd.shuffle(kinds)
        for i in range(n_tokens):
            self.spawn(kinds[i % len(kinds)], age_min=self.rnd.randint(70, 600))

    # --- Erzeugung -----------------------------------------------------------------------
    def _init_market_history(self) -> None:
        for mint, m in self.market.items():
            vol, drift = MARKET_VOL[mint], MARKET_DRIFT[mint]
            p = m["price"] / math.exp(drift * 48)
            for _ in range(60):
                o = p
                p = p * math.exp(drift + self.rnd.gauss(0, vol))
                m["hours"].append([o, max(o, p) * (1 + abs(self.rnd.gauss(0, vol / 3))),
                                   min(o, p) * (1 - abs(self.rnd.gauss(0, vol / 3))), p, m["liq"] * 0.2])
            m["price"] = p

    def spawn(self, kind: str, age_min: int) -> DemoToken:
        rnd = random.Random(self.rnd.random())
        w1, w2 = rnd.sample(WORDS, 2)
        symbol = (w1 + w2).upper()[:10]
        t = DemoToken(mint=_addr(rnd, "pump"), pool=_addr(rnd), symbol=symbol, name=f"{w1} {w2}", kind=kind,
                      dex_id=rnd.choice(["pumpswap", "pumpswap", "raydium-cpmm", "meteora-damm-v2"]),
                      created_at=utcnow() - timedelta(minutes=age_min), p0=10 ** rnd.uniform(-5, -2.3),
                      base_liq=rnd.uniform(28_000, 160_000), profile=rnd.random() < 0.6,
                      seed=rnd.randint(0, 10**9))
        if kind == "rug":
            t.rug_after = rnd.randint(25, 90)
        t.liq = t.base_liq
        # Vorgeschichte: eine Kerze pro Lebensminute (max. 24 h)
        for i in range(min(age_min, 1440)):
            self._advance_token(t, i, history=True)
        self.tokens[t.mint] = t
        self.by_pool[t.pool] = t
        return t

    def _advance_token(self, t: DemoToken, i: int, history: bool = False) -> None:
        drift, vol, vf = KINDS[t.kind]
        rnd = random.Random(t.seed + len(t.minutes))
        age = len(t.minutes)
        if t.kind == "pump_dump":  # 40 min steil hoch, danach Abverkauf
            drift = 0.02 if (age % 240) < 40 else -0.006
        o = t.price
        r = drift + rnd.gauss(0, vol)
        if t.kind == "rug" and not history and not t.rugged and self.minute >= t.rug_after:
            t.rugged = True
            r = math.log(0.08)               # Kurs −92 % in einer Minute
            t.base_liq *= 0.12               # Liquidität abgezogen
        c = max(o * math.exp(r), 1e-12)
        h = max(o, c) * (1 + abs(rnd.gauss(0, vol / 2)))
        l_ = min(o, c) * (1 - abs(rnd.gauss(0, vol / 2)))
        v = t.base_liq * 0.02 * vf * (1 + abs(r) * 40) * math.exp(rnd.gauss(0, 0.4))
        if t.rugged and r < -1:
            v *= 25
        t.minutes.append([o, h, l_, c, v])
        t.buy_share.append(min(0.85, max(0.15, 0.5 + r * 12 + rnd.gauss(0, 0.05))))
        t.liq = t.base_liq * math.sqrt(max(c / t.p0, 1e-6)) if not t.rugged else t.base_liq * math.sqrt(max(c / t.p0, 1e-6)) * 0.3

    def step(self, n: int = 1) -> None:
        for _ in range(n):
            self.minute += 1
            for t in list(self.tokens.values()):
                self._advance_token(t, self.minute)
            for mint, m in self.market.items():
                if self.minute % 60 == 0:
                    o = m["price"]
                    p = o * math.exp(self.rnd.gauss(0.0, MARKET_VOL[mint]))
                    m["hours"].append([o, max(o, p), min(o, p), p, m["liq"] * 0.2])
                    m["price"] = p
            if self.minute % 20 == 0 and len(self.tokens) < 30:
                self.spawn(self.rnd.choice(KIND_MIX), age_min=self.rnd.randint(20, 150))

    def advance(self) -> None:
        """Wanduhr → Demo-Minuten (höchstens 60 auf einmal, damit nach Pausen nichts hängt)."""
        if not self.sps:
            return
        now = self.clock()
        n = int((now - self.last) / self.sps)
        if n > 0:
            self.last += n * self.sps
            self.step(min(n, 60))

    # --- Ansichten im Format der echten APIs -----------------------------------------------
    def _window(self, t: DemoToken, minutes: int) -> tuple[float, float, int, int]:
        rows = t.minutes[-minutes:]
        shares = t.buy_share[-minutes:]
        vol = sum(r[4] for r in rows)
        avg_trade = 180.0
        n = int(vol / avg_trade)
        buys = int(sum(r[4] * s for r, s in zip(rows, shares)) / avg_trade)
        base = rows[0][0] if rows else t.price
        change = (t.price / base - 1) * 100 if base else 0.0
        return vol, change, buys, max(0, n - buys)

    def ds_pair(self, t: DemoToken) -> dict:
        win = {k: self._window(t, m) for k, m in (("m5", 5), ("h1", 60), ("h6", 360), ("h24", 1440))}
        sol = self.market[SOL]["price"]
        pair = {
            "chainId": "solana", "dexId": t.dex_id, "url": "", "pairAddress": t.pool,
            "baseToken": {"address": t.mint, "name": t.name, "symbol": t.symbol},
            "quoteToken": {"address": SOL, "name": "Wrapped SOL", "symbol": "SOL"},
            "priceNative": f"{t.price / sol:.12g}", "priceUsd": f"{t.price:.12g}",
            "txns": {k: {"buys": w[2], "sells": w[3]} for k, w in win.items()},
            "volume": {k: round(w[0], 2) for k, w in win.items()},
            "priceChange": {k: round(w[1], 2) for k, w in win.items()},
            "liquidity": {"usd": round(t.liq, 2), "base": 0, "quote": round(t.liq / 2 / sol, 4)},
            "fdv": round(t.price * SUPPLY), "marketCap": round(t.price * SUPPLY),
            "pairCreatedAt": int(t.created_at.timestamp() * 1000),
        }
        if t.profile:
            pair["info"] = {"socials": [{"type": "twitter", "url": f"https://x.com/{t.symbol.lower()}"},
                                        {"type": "telegram", "url": f"https://t.me/{t.symbol.lower()}"}],
                            "websites": [{"label": "Website", "url": f"https://{t.symbol.lower()}.example"}]}
        return pair

    def market_pair(self, mint: str) -> dict:
        m = self.market[mint]
        hours = m["hours"]
        ch = (m["price"] / hours[-24][0] - 1) * 100 if len(hours) >= 24 else 0.0
        return {"chainId": "solana", "dexId": "orca", "pairAddress": m["pool"],
                "baseToken": {"address": mint, "name": m["symbol"], "symbol": m["symbol"]},
                "quoteToken": {"address": USDC, "name": "USD Coin", "symbol": "USDC"},
                "priceUsd": f"{m['price']:.8g}", "priceNative": f"{m['price']:.8g}",
                "liquidity": {"usd": m["liq"]}, "volume": {"h24": m["liq"] * 4}, "priceChange": {"h24": round(ch, 2)},
                "txns": {}, "pairCreatedAt": 1600000000000}

    def gt_pool(self, t: DemoToken) -> dict:
        p = self.ds_pair(t)
        return {"pool": t.pool, "name": f"{t.symbol} / SOL", "symbol": t.symbol, "dex_id": t.dex_id,
                "base_mint": t.mint, "quote_mint": SOL, "created_at": t.created_at, "price_usd": t.price,
                "liquidity_usd": t.liq, "fdv_usd": t.price * SUPPLY, "volume": p["volume"],
                "price_change": p["priceChange"],
                "txns": {k: {**v, "buyers": v["buys"] // 3, "sellers": v["sells"] // 3} for k, v in p["txns"].items()},
                "source": "demo"}

    def candles(self, rows: list[list[float]], minutes_per_row: int, aggregate: int, limit: int) -> list[Candle]:
        now = int(datetime.now(timezone.utc).timestamp()) // 60 * 60
        n = len(rows)
        out: list[Candle] = []
        for end in range(n, 0, -aggregate):
            chunk = rows[max(0, end - aggregate):end]
            ts = now - (n - end) * minutes_per_row * 60 - (len(chunk) - 1) * minutes_per_row * 60
            out.append(Candle(ts=ts, o=chunk[0][0], h=max(r[1] for r in chunk), l=min(r[2] for r in chunk),
                              c=chunk[-1][3], v=sum(r[4] for r in chunk)))
            if len(out) >= limit:
                break
        return list(reversed(out))

    def trades(self, t: DemoToken, limit: int = 300) -> list[Trade]:
        now = utcnow()
        out: list[Trade] = []
        wash = t.kind == "pump_dump"
        for back in range(min(len(t.minutes), 120)):
            idx = len(t.minutes) - 1 - back
            o, h, l_, c, v = t.minutes[idx]
            rnd = random.Random(t.seed * 7 + idx)
            n = max(1, min(12, int(v / 400)))
            for j in range(n):
                if wash and rnd.random() < 0.5:
                    wallet = f"Wash{rnd.randint(0, 2)}{t.mint[:6]}"
                elif t.kind == "gem" and rnd.random() < 0.08:
                    wallet = rnd.choice(self.pro_wallets)
                else:
                    wallet = _addr(random.Random(t.seed + rnd.randint(0, 400)))
                kind = "buy" if rnd.random() < t.buy_share[idx] else "sell"
                usd = round(math.exp(rnd.uniform(2.5, 6.5)), 2)
                out.append(Trade(ts=now - timedelta(minutes=back, seconds=j * 3), wallet=wallet, kind=kind,
                                 usd=usd, price_usd=rnd.uniform(l_, h), tx=f"demo{t.mint[:8]}{idx}x{j}"))
                if len(out) >= limit:
                    return out
        return out

    def rugcheck(self, t: DemoToken) -> dict:
        rnd = random.Random(t.seed + 99)
        decimals = 6
        supply = SUPPLY * 10**decimals
        holders = [{"address": _addr(rnd), "owner": t.pool, "pct": rnd.uniform(12, 25), "insider": False}]
        top_spread = {"pump_dump": (9.0, 4.0), "unsafe": (3.0, 1.0)}.get(t.kind, (2.2, 0.6))
        for i in range(10):
            holders.append({"address": _addr(rnd), "owner": _addr(rnd),
                            "pct": max(0.2, rnd.gauss(*top_spread)), "insider": t.kind == "pump_dump" and i < 4})
        creator_pct = {"pump_dump": 6.0, "rug": 3.0}.get(t.kind, rnd.uniform(0, 0.8))
        report = {
            "mint": t.mint, "rugged": False, "creator": _addr(rnd),
            "creatorBalance": int(supply * creator_pct / 100),
            "mintAuthority": _addr(rnd) if t.kind == "unsafe" else None,
            "freezeAuthority": None,
            "token": {"supply": supply, "decimals": decimals,
                      "mintAuthority": _addr(rnd) if t.kind == "unsafe" else None, "freezeAuthority": None},
            "token_extensions": None, "transferFee": {"pct": 0},
            "topHolders": holders, "knownAccounts": {t.pool: {"name": "AMM", "type": "AMM"}},
            "markets": [{"pubkey": t.pool, "marketType": t.dex_id,
                         "lp": {"lpLockedPct": 100 if t.dex_id == "pumpswap" or rnd.random() > 0.3 else 0,
                                "quoteUSD": t.liq / 2, "baseUSD": t.liq / 2}}],
            "risks": [], "totalHolders": rnd.randint(300, 4000),
            "graphInsidersDetected": 6 if t.kind == "pump_dump" else 0, "insiderNetworks": None,
        }
        if t.kind == "unsafe":
            report["risks"].append({"name": "Mint Authority still enabled", "level": "danger", "score": 9000,
                                    "description": "Es können weitere Token erzeugt werden"})
        return report

    def mint_info(self, t: DemoToken) -> dict:
        rc = self.rugcheck(t)
        return {"mintAuthority": rc["mintAuthority"], "freezeAuthority": None, "decimals": 6,
                "supply": str(rc["token"]["supply"]), "isInitialized": True, "program": "spl-token"}


# --- Quellen-Fassaden mit denselben Methoden wie die echten Clients ------------------------------
class _DemoDex:
    def __init__(self, m: DemoMarket, stats: dict):
        self.m, self.stats = m, stats

    def _hit(self):
        self.m.advance()
        self.stats["demo"]["ok"] += 1
        self.stats["demo"]["last_ok"] = utcnow().isoformat()

    async def tokens(self, addresses, ttl=10):
        self._hit()
        out = []
        for a in addresses:
            if a in self.m.market:
                out.append(self.m.market_pair(a))
            elif a in self.m.tokens:
                out.append(self.m.ds_pair(self.m.tokens[a]))
        return out

    async def pair(self, addr, ttl=10):
        self._hit()
        t = self.m.by_pool.get(addr)
        return self.m.ds_pair(t) if t else None

    async def profiles_latest(self):
        self._hit()
        return [{"tokenAddress": t.mint, "chainId": "solana"} for t in self.m.tokens.values() if t.profile][:10]

    async def boosts_latest(self):
        self._hit()
        return []

    async def takeovers_latest(self):
        self._hit()
        return []


class _DemoGT:
    def __init__(self, m: DemoMarket, stats: dict):
        self.m, self.stats = m, stats

    async def new_pools(self, page=1):
        self.m.advance()
        self.stats["demo"]["ok"] += 1
        if page != 1:
            return []
        return [self.m.gt_pool(t) for t in sorted(self.m.tokens.values(), key=lambda x: x.created_at, reverse=True)]

    async def trending(self, duration="1h", page=1):
        self.m.advance()
        if page != 1:
            return []
        key = {"5m": "m5", "1h": "h1", "6h": "h6", "24h": "h24"}.get(duration, "h1")
        pools = [self.m.gt_pool(t) for t in self.m.tokens.values() if not t.rugged]
        return sorted(pools, key=lambda p: p["price_change"].get(key, 0), reverse=True)[:10]

    async def ohlcv(self, pool, timeframe="minute", aggregate=5, limit=100, before=None, ttl=30):
        self.m.advance()
        self.stats["demo"]["ok"] += 1
        for m in self.m.market.values():
            if m["pool"] == pool:
                return self.m.candles(m["hours"], 60, max(1, aggregate if timeframe == "hour" else 1), limit)
        t = self.m.by_pool.get(pool)
        if not t:
            return []
        agg = aggregate * (60 if timeframe == "hour" else 1440 if timeframe == "day" else 1)
        return self.m.candles(t.minutes, 1, agg, limit)

    async def trades(self, pool, min_usd=0, ttl=20):
        self.m.advance()
        t = self.m.by_pool.get(pool)
        return [x for x in self.m.trades(t) if x.usd >= min_usd] if t else []

    async def pool(self, pool):
        t = self.m.by_pool.get(pool)
        return self.m.gt_pool(t) if t else None

    async def token_prices(self, mints):
        return {m: self.m.tokens[m].price for m in mints if m in self.m.tokens}


class _DemoRug:
    def __init__(self, m: DemoMarket):
        self.m = m

    async def report(self, mint):
        t = self.m.tokens.get(mint)
        return self.m.rugcheck(t) if t else None


class _DemoRpc:
    def __init__(self, m: DemoMarket):
        self.m = m

    async def get_mint_info(self, mint):
        t = self.m.tokens.get(mint)
        return self.m.mint_info(t) if t else None


class _DemoHttp:
    def __init__(self):
        self.stats = {"demo": {"ok": 0, "errors": 0, "last_error": None, "last_ok": None}}

    async def post_json(self, url, payload, headers=None):
        return None  # Demo verschickt nie etwas nach außen


class DemoSources:
    """Ersetzt `Sources` – gleiche Attribute dex, gt, rugcheck, rpc, http."""

    def __init__(self, seed: int = 42, seconds_per_step: float | None = 5.0, n_tokens: int = 10):
        self.market = DemoMarket(seed, seconds_per_step, n_tokens)
        self.http = _DemoHttp()
        self.dex = _DemoDex(self.market, self.http.stats)
        self.gt = _DemoGT(self.market, self.http.stats)
        self.rugcheck = _DemoRug(self.market)
        self.rpc = _DemoRpc(self.market)

    async def aclose(self) -> None:
        return None
