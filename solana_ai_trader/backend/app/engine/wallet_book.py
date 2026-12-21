"""Wallet-Buch für den Smart-Money-Agenten: FIFO-Gewinne je Wallet aus selbst beobachteten Trades.

Ehrliche Grenze: Es zählen nur Käufe und Verkäufe, die der Bot selbst gesehen hat (GeckoTerminal liefert die
letzten 300 Trades je Pool). Verkäufe ohne beobachteten Kauf werden ignoriert.
"""
from __future__ import annotations

from collections import OrderedDict, defaultdict, deque

from app.core.models import Trade


class WalletBook:
    def __init__(self, cost_pct: float = 2.0, max_wallets: int = 50000, max_seen: int = 200000):
        self.cost_pct = cost_pct
        self.max_wallets, self.max_seen = max_wallets, max_seen
        self._lots: dict[tuple[str, str], deque] = defaultdict(deque)   # (wallet, mint) -> [(tokens, usd)]
        self._stats: OrderedDict[str, dict] = OrderedDict()
        self._seen: OrderedDict[str, None] = OrderedDict()

    def _st(self, wallet: str) -> dict:
        st = self._stats.get(wallet)
        if st is None:
            st = {"realized_pnl_usd": 0.0, "closed": 0, "wins": 0, "volume_usd": 0.0, "mints": []}
            self._stats[wallet] = st
            if len(self._stats) > self.max_wallets:
                old, _ = self._stats.popitem(last=False)
                for key in [k for k in self._lots if k[0] == old]:
                    self._lots.pop(key, None)
        else:
            self._stats.move_to_end(wallet)
        return st

    def ingest(self, mint: str, trades: list[Trade]) -> None:
        for t in sorted(trades, key=lambda x: x.ts):
            key = f"{t.tx}:{t.wallet}:{t.kind}:{mint}"
            if key in self._seen or not t.wallet or t.usd <= 0:
                continue
            self._seen[key] = None
            if len(self._seen) > self.max_seen:
                self._seen.popitem(last=False)
            price = t.price_usd or 0.0
            tokens = t.usd / price if price > 0 else 0.0
            if tokens <= 0:
                continue
            lots = self._lots[(t.wallet, mint)]
            if t.kind == "buy":
                st = self._st(t.wallet)
                st["volume_usd"] += t.usd
                if mint not in st["mints"]:
                    st["mints"] = (st["mints"] + [mint])[-50:]
                lots.append([tokens, t.usd])
                continue
            if not lots:
                continue  # Verkauf ohne beobachteten Kauf
            st = self._st(t.wallet)
            remaining, basis = tokens, 0.0
            while remaining > 1e-12 and lots:
                lot_tokens, lot_usd = lots[0]
                take = min(remaining, lot_tokens)
                basis += lot_usd * take / lot_tokens
                lot_tokens -= take
                remaining -= take
                if lot_tokens <= 1e-12:
                    lots.popleft()
                else:
                    lots[0] = [lot_tokens, lot_usd * lot_tokens / (lot_tokens + take)]
            matched = tokens - remaining
            proceeds = t.usd * matched / tokens * (1 - self.cost_pct / 100)
            pnl = proceeds - basis
            st["realized_pnl_usd"] += pnl
            st["closed"] += 1
            st["wins"] += 1 if pnl > 0 else 0
            st["volume_usd"] += t.usd

    def stats(self, wallet: str) -> dict:
        return dict(self._stats.get(wallet) or {"realized_pnl_usd": 0.0, "closed": 0, "wins": 0})

    def open_lots(self, wallet: str, mint: str) -> float:
        return sum(usd for _, usd in self._lots.get((wallet, mint), []))

    def smart_wallets(self, min_trades: int = 5, min_pnl_usd: float = 0.0, min_winrate: float = 0.55) -> set[str]:
        return {w for w, st in self._stats.items()
                if st["closed"] >= min_trades and st["realized_pnl_usd"] > min_pnl_usd
                and st["wins"] / st["closed"] >= min_winrate}

    def top(self, n: int = 20) -> list[dict]:
        rows = [{"wallet": w, **st} for w, st in self._stats.items() if st["closed"] > 0]
        return sorted(rows, key=lambda r: -r["realized_pnl_usd"])[:n]

    async def save(self, repo) -> None:
        await repo.save_wallet_stats({w: st for w, st in self._stats.items() if st["closed"] > 0})

    async def load(self, repo) -> None:
        for w, st in (await repo.load_wallet_stats()).items():
            st.setdefault("volume_usd", 0.0)
            st.setdefault("mints", [])
            self._stats[w] = st
