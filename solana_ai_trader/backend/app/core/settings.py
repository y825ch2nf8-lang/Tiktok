"""Einstellungen: config.yaml + Umgebungsvariablen (Geheimnisse nur aus der Umgebung)."""
from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, Field

DEFAULT_CONFIG = Path(__file__).resolve().parents[2] / "config.yaml"


class Loop(BaseModel):
    scan_interval_s: float = 30
    monitor_interval_s: float = 12
    market_interval_s: float = 300
    analyze_concurrency: int = 2


class Scanner(BaseModel):
    new_pool_pages: int = 3
    trending_durations: list[str] = ["5m", "1h"]
    use_dexscreener_lists: bool = True
    graduated_dexes: list[str] = ["pumpswap", "raydium", "raydium-clmm", "raydium-cpmm", "meteora",
                                  "meteora-damm-v2", "meteora-dlmm", "orca"]
    skip_symbols: list[str] = []


class Nursery(BaseModel):
    min_age_min: float = 45
    max_age_h: float = 72
    min_liquidity_usd: float = 20000
    recheck_min: float = 5
    max_checks: int = 12
    max_size: int = 400


class Risk(BaseModel):
    start_capital_eur: float = 100
    max_trade_eur: float = 20
    max_open_positions: int = 3
    reserve_eur: float = 20
    min_trade_eur: float = 5
    risk_per_trade_pct: float = 3.0
    daily_loss_limit_eur: float = 10
    total_loss_kill_eur: float = 30
    loss_streak: int = 3
    loss_streak_pause_h: float = 2
    timezone: str = "Europe/Berlin"


class Exits(BaseModel):
    stop_loss_pct: float = 15
    min_stop_loss_pct: float = 6
    atr_mult: float = 2.5
    take_profit_pct: float = 30
    take_profit_fraction: float = 0.5
    trailing_pct: float = 12
    time_stop_h: float = 6
    time_stop_min_gain_pct: float = 5
    liquidity_drop_exit_pct: float = 30
    rug_liquidity_drop_pct: float = 50


class Entry(BaseModel):
    max_rsi_5m: float = 80
    max_vwap_premium_pct: float = 25
    max_m5_pump_pct: float = 25
    limit_order_ttl_min: float = 20


class Liquidity(BaseModel):
    min_liquidity_usd: float = 20000
    max_entry_impact_pct: float = 2.0
    max_exit_impact_pct: float = 3.0
    max_roundtrip_cost_pct: float = 8.0


class Security(BaseModel):
    top1_pct: dict[str, float] = {"critical": 20, "high": 10, "medium": 5}
    top10_pct: dict[str, float] = {"critical": 50, "high": 35, "medium": 25}
    creator_pct: dict[str, float] = {"critical": 10, "high": 5, "medium": 2}
    insider_pct: dict[str, float] = {"critical": 25, "high": 10}
    lp_locked_pct: dict[str, float] = {"critical": 50, "high": 80, "medium": 95}
    max_rug_risk: float = 60


class Fees(BaseModel):
    base_fee_sol: float = 0.000005
    priority_fee_sol: float = 0.0001
    ata_rent_sol: float = 0.00203928
    latency_slippage_pct: float = 0.5
    pool_fee_pct: dict[str, float] = {"default": 0.5}

    def pool_fee(self, dex_id: str | None) -> float:
        return self.pool_fee_pct.get(dex_id or "", self.pool_fee_pct.get("default", 0.5))


class Decision(BaseModel):
    min_data_quality: float = 0.6
    buy_threshold: float = 65
    watch_threshold: float = 50
    min_confidence: float = 0.55
    weights: dict[str, float] = {}


class RegimeProfile(BaseModel):
    size_mult: float = 1.0
    threshold_add: float = 0
    trailing_pct: float = 12


class RegimeCfg(BaseModel):
    profiles: dict[str, RegimeProfile] = {}

    def profile(self, regime: str) -> RegimeProfile:
        return self.profiles.get(regime, RegimeProfile())


class Live(BaseModel):
    enabled: bool = False
    max_capital_eur: float = 100
    quote: str = "USDC"
    min_paper_days: float = 14
    min_paper_trades: int = 30
    min_profit_factor: float = 1.2
    max_drawdown_pct: float = 25
    max_slippage_bps: int = 300
    priority_fee_max_lamports: int = 200000
    confirm_timeout_s: float = 75
    max_attempts: int = 3


class BacktestCfg(BaseModel):
    """Backtests: vereinfachte Kerzen-Einstiegsregel (Sicherheits-/Wallet-Daten gibt es historisch nicht)."""
    lookback: int = 60
    ema_fast: int = 9
    ema_slow: int = 21
    rsi_min: float = 50
    min_momentum_pct: float = 3
    max_momentum_pct: float = 60
    volume_mult: float = 1.2
    rug_prob: float = 0.05
    rug_price_mult: float = 0.1
    rug_liquidity_mult: float = 0.1
    rug_max_delay: int = 6
    sol_price_usd: float = 60
    folds: int = 4
    min_trades: int = 30
    mc_paths: int = 5000
    grid: dict[str, list[float]] = {"exits.stop_loss_pct": [10, 15, 20],
                                    "exits.take_profit_pct": [20, 30, 50],
                                    "exits.trailing_pct": [8, 12, 18]}


class Api(BaseModel):
    host: str = "127.0.0.1"
    port: int = 8000
    cors_origins: list[str] = ["http://localhost:3000"]


class LoggingCfg(BaseModel):
    level: str = "INFO"
    json_format: bool = Field(True, alias="json")
    file: str | None = "data/trader.log"


LIVE_CONFIRM_PHRASE = "ICH KENNE DAS RISIKO"


class Settings(BaseModel):
    model_config = {"populate_by_name": True}

    mode: str = "paper"
    loop: Loop = Loop()
    scanner: Scanner = Scanner()
    nursery: Nursery = Nursery()
    risk: Risk = Risk()
    exits: Exits = Exits()
    entry: Entry = Entry()
    liquidity: Liquidity = Liquidity()
    security: Security = Security()
    fees: Fees = Fees()
    decision: Decision = Decision()
    regime: RegimeCfg = RegimeCfg()
    live: Live = Live()
    backtest: BacktestCfg = BacktestCfg()
    api: Api = Api()
    logging: LoggingCfg = LoggingCfg()
    eur_usd_fallback: float = 1.07

    # aus der Umgebung (nie in config.yaml schreiben)
    database_url: str = "sqlite+aiosqlite:///./data/trader.db"
    redis_url: str | None = None
    api_token: str | None = None
    solana_rpc_url: str = "https://api.mainnet-beta.solana.com"
    jupiter_api_key: str | None = None
    jupiter_base_url: str = "https://api.jup.ag/swap/v1"
    live_confirm: str | None = None
    keypair_path: str | None = None
    telegram_bot_token: str | None = None
    telegram_chat_id: str | None = None

    @property
    def live_confirmed(self) -> bool:
        return (self.live_confirm or "").strip() == LIVE_CONFIRM_PHRASE


ENV_MAP = {
    "DATABASE_URL": "database_url",
    "REDIS_URL": "redis_url",
    "API_TOKEN": "api_token",
    "SOLANA_RPC_URL": "solana_rpc_url",
    "JUPITER_API_KEY": "jupiter_api_key",
    "JUPITER_BASE_URL": "jupiter_base_url",
    "LIVE_TRADING_CONFIRM": "live_confirm",
    "SOLANA_KEYPAIR_PATH": "keypair_path",
    "TELEGRAM_BOT_TOKEN": "telegram_bot_token",
    "TELEGRAM_CHAT_ID": "telegram_chat_id",
    "TRADER_MODE": "mode",
}

# verschachtelte Werte aus der Umgebung (z. B. Docker: Backend lauscht im Container auf 0.0.0.0)
NESTED_ENV_MAP = {
    "API_HOST": ("api", "host"),
    "API_PORT": ("api", "port"),
    "API_CORS_ORIGINS": ("api", "cors_origins"),   # Komma-getrennt
}


def apply_params(settings: Settings, params: dict[str, Any]) -> list[str]:
    """Setzt Parameter wie {"exits.stop_loss_pct": 12} auf Settings – alle oder keiner (ValueError)."""
    plan = []
    for path, value in params.items():
        target, parts = settings, path.split(".")
        for part in parts[:-1]:
            target = getattr(target, part, None)
            if target is None:
                break
        if target is None or not isinstance(target, BaseModel) or parts[-1] not in type(target).model_fields:
            raise ValueError(f"Unbekannter Parameter: {path}")
        current = getattr(target, parts[-1])
        if isinstance(current, (int, float)) and not isinstance(current, bool):
            value = type(current)(value)
        plan.append((target, parts[-1], value))
    for target, attr, value in plan:
        setattr(target, attr, value)
    return list(params)


def load_settings(path: str | os.PathLike | None = None, **overrides: Any) -> Settings:
    cfg_path = Path(path or os.environ.get("TRADER_CONFIG") or DEFAULT_CONFIG)
    data: dict[str, Any] = {}
    if cfg_path.exists():
        data = yaml.safe_load(cfg_path.read_text(encoding="utf-8")) or {}
    for env, key in ENV_MAP.items():
        val = os.environ.get(env)
        if val not in (None, ""):
            data[key] = val
    for env, (section, key) in NESTED_ENV_MAP.items():
        val = os.environ.get(env)
        if val not in (None, ""):
            parsed: Any = [x.strip() for x in val.split(",") if x.strip()] if key == "cors_origins" else val
            data.setdefault(section, {})[key] = parsed
    data.update(overrides)
    return Settings.model_validate(data)
