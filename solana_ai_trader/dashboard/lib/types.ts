// Spiegelt die JSON-Antworten der Backend-API (solana_ai_trader/backend/app/api/routes.py).
// Felder, die das Backend als null liefern kann, sind hier ausdrücklich `| null`.

export type Mode = "paper" | "live";
export type RiskStatus = "NORMAL" | "CAUTION" | "PAUSED" | "KILLED";
export type Action = "BUY" | "WATCH" | "REJECT";
export type Signal = "bullish" | "neutral" | "bearish" | "block";
export type EvidenceKind = "fact" | "suspicion" | "missing";
export type Severity = "info" | "low" | "medium" | "high" | "critical";

export interface Health {
  ok: boolean;
  mode: Mode;
  running: boolean;
  time: string;
  demo: boolean;
}

export interface Regime {
  regime: string;
  confidence: number;
  metrics: Record<string, number | null>;
  profile: { size_mult: number; threshold_add: number; trailing_pct: number };
  summary: string;
}

export interface TrendingToken {
  symbol: string;
  mint: string;
  pool: string | null;
  h1: number | null;
  h24: number | null;
  liquidity_usd: number | null;
  volume_h24: number | null;
  dex_id: string | null;
}

export interface Market {
  sol_price: number | null;
  sol_change_24h: number | null;
  sol_volume_24h: number | null;
  sol_vol_daily_pct: number | null;
  btc_price: number | null;
  btc_change_24h: number | null;
  eur_usd: number;
  breadth: number | null;
  regime: Regime | null;
  trending: TrendingToken[];
  narratives: Record<string, number>;
  sol_candles: { ts: number; c: number }[];
  updated_at: string | null;
}

export interface RiskLimits {
  max_trade_eur: number;
  max_open_positions: number;
  reserve_eur: number;
  daily_loss_limit_eur: number;
  total_loss_kill_eur: number;
  loss_streak: number;
}

export interface Risk {
  status: RiskStatus;
  reason: string;
  paused_until: string | null;
  pause_kind: string | null;
  day: string;
  day_start_equity: number;
  start_equity: number;
  loss_streak: number;
  limits: RiskLimits;
}

export interface Portfolio {
  equity_usd: number;
  cash_usd: number;
  positions_usd: number;
  start_usd: number;
  equity_eur: number;
  eur_usd: number;
  realized_pnl_usd: number;
  unrealized_pnl_usd: number;
  total_return_pct: number;
  drawdown_pct: number;
  open_positions: number;
  closed_trades: number;
  win_rate: number | null;
}

export interface AgentStatus {
  name: string;
  title: string;
  status: string;
  at: string | null;
  symbol: string | null;
  score: number | null;
  confidence: number | null;
  signal: Signal | null;
  summary: string | null;
}

export interface SourceStat {
  ok: number;
  errors: number;
  last_error: string | null;
  last_ok: string | null;
}

export interface State {
  mode: Mode;
  running: boolean;
  started_at: string | null;
  market: Market;
  risk: Risk;
  portfolio: Portfolio;
  nursery: { size: number; dropped: number };
  agents: AgentStatus[];
  sources: Record<string, SourceStat>;
  counters: Record<string, number>;
}

export interface NurseryEntry {
  mint: string;
  symbol: string;
  age_min: number;
  checks: number;
  found_via: string[];
  last_action: Action | null;
  liquidity_usd: number;
}

export interface Candidates {
  nursery: NurseryEntry[];
  dropped: { mint: string; reason: string }[];
}

export interface SourceStatus {
  ok: boolean;
  fetched_at: string;
  error: string | null;
}

export interface AnalysisContext {
  price_usd?: number;
  liquidity_usd?: number;
  fdv_usd?: number | null;
  age_min?: number;
  dex_id?: string | null;
  pool?: string | null;
  volume?: Record<string, number>;
  price_change?: Record<string, number>;
  found_via?: string[];
  sources?: Record<string, SourceStatus>;
}

export interface Analysis {
  id: number;
  mint: string;
  symbol: string;
  created_at: string;
  action: Action;
  score: number;
  confidence: number;
  data_quality: number;
  reasons: string[];
  blocked_by: string[];
  size_usd: number;
  context: AnalysisContext;
}

export interface Evidence {
  kind: EvidenceKind;
  code: string;
  message: string;
  value: unknown;
  source: string;
  severity: Severity;
}

export interface AgentReport {
  agent: string;
  score: number;
  confidence: number;
  data_quality: number;
  signal: Signal;
  evidence: Evidence[];
  metrics: Record<string, unknown>;
  summary: string;
  created_at: string;
}

export interface AnalysisFull extends Analysis {
  reports: Record<string, AgentReport>;
  decision: Record<string, unknown>;
}

export interface Snapshot {
  ts: string;
  price_usd: number;
  liquidity_usd: number;
  volume_h1?: number | null;
}

export interface Position {
  id: string;
  mint: string;
  symbol: string;
  name: string;
  pool: string | null;
  dex_id: string | null;
  status: "open" | "closed";
  mode: Mode;
  opened_at: string;
  closed_at: string | null;
  entry_price: number;
  qty: number;
  remaining_qty: number;
  size_usd: number;
  cost_usd: number;
  stop_price: number;
  tp_levels: [number, number, boolean][];
  trail_pct: number;
  high_water: number;
  entry_liquidity: number;
  realized_usd: number;
  fees_usd: number;
  rent_usd: number;
  last_price: number;
  last_liquidity: number;
  narrative: string[];
  decision_score: number;
  close_reason: string | null;
  pnl_usd: number;
  market_value_usd?: number;
}

export interface TokenDetail {
  analysis: AnalysisFull;
  snapshots: Snapshot[];
  position: Position | null;
}

export interface PendingOrder {
  id: string;
  mint: string;
  side: "buy" | "sell";
  status: string;
  created_at: string;
  symbol?: string;
  limit_price?: number;
  size_usd?: number;
  pool?: string;
  expires_at?: string;
  reason?: string;
}

export interface Positions {
  open: Position[];
  closed: Position[];
  pending_orders: PendingOrder[];
}

export interface Fill {
  position_id: string;
  mint: string;
  side: "buy" | "sell";
  ts: string;
  qty: number;
  price: number;
  usd_gross: number;
  fees_usd: number;
  reason: string;
  mode: Mode;
  tx_sig: string | null;
  client_order_id: string | null;
}

export interface RiskEvent {
  ts: string;
  kind: string;
  message: string;
  data: unknown;
}

export interface PortfolioResp extends Portfolio {
  equity_curve: { ts: string; equity_usd: number; cash_usd: number; positions_usd: number }[];
  risk: Risk;
  risk_events: RiskEvent[];
}

export interface SecurityRow {
  mint: string;
  symbol: string;
  created_at: string;
  action: Action;
  rug_risk: number | null;
  blocked: boolean;
  data_quality: number;
  manipulation_score: number | null;
  findings: Evidence[];
  facts: Evidence[];
}

export interface StrategyProposal {
  id: string;
  created_at: string;
  params: Record<string, unknown>;
  baseline: Record<string, number>;
  candidate: Record<string, number>;
  improvement_pct: number;
  n_oos_trades: number;
  status: "pending" | "approved" | "rejected";
  note: string;
}

/** Prozentwerte (total_return, max_drawdown, expectancy, avg_*_pct) sind schon in %, win_rate ist 0..1. */
export interface BtMetrics {
  n_trades: number;
  total_return: number;
  pnl_usd: number;
  win_rate: number | null;
  profit_factor: number | null;
  max_drawdown: number;
  expectancy: number;
  avg_win_pct: number | null;
  avg_loss_pct: number | null;
}

export interface BtTrade {
  mint: string;
  entry_ts: number;
  exit_ts: number;
  entry_price: number;
  exit_price: number;
  size_usd: number;
  pnl_usd: number;
  return_pct: number;
  fees_usd: number;
  reason: string;
  rugged: boolean;
  partial_exits: number;
}

export interface BacktestReport {
  created_at: string;
  series: number;
  rug_prob: number;
  sources: string[];
  metrics: Partial<BtMetrics>;
  start_equity_usd: number;
  /** [Unix-Sekunden, Kapital in USD] */
  equity_curve: [number, number][];
  trades: BtTrade[];
  monte_carlo: { p5: number; p50: number; p95: number; ruin_prob: number; dd_p95: number; n_paths: number; n_trades: number };
  walk_forward: {
    stable: boolean;
    reason: string;
    best_params: Record<string, unknown> | null;
    oos_metrics: Partial<BtMetrics> | null;
    baseline_oos_metrics: Partial<BtMetrics> | null;
    folds: unknown[];
  };
  proposal: StrategyProposal | null;
  notes: string[];
}

export interface ProposalsResp {
  proposals: StrategyProposal[];
  active_params: Record<string, unknown> | null;
  last_backtest: BacktestReport | null;
}

export interface GateCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface GateResp {
  passed: boolean;
  checks: GateCheck[];
  checked_at: string;
  mode: Mode;
  max_capital_eur: number;
}

export interface LiveEvent {
  type: string;
  data: Record<string, unknown>;
  ts: string;
  replay: boolean;
}
