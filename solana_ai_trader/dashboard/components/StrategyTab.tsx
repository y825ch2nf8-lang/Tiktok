"use client";
import { useApi, type Control } from "@/lib/api";
import { dateTime, eur, num, pct, share, usd } from "@/lib/format";
import type { BacktestReport, GateResp, ProposalsResp, StrategyProposal } from "@/lib/types";
import { LineChart } from "./LineChart";
import { Badge, Card, Empty, ErrorNote, Mono, Stat } from "./ui";

const PARAM_DE: Record<string, string> = {
  "exits.stop_loss_pct": "Stop-Loss",
  "exits.take_profit_pct": "Take-Profit",
  "exits.trailing_pct": "Trailing-Stop",
};

function Params({ params }: { params: Record<string, unknown> | null | undefined }) {
  if (!params || Object.keys(params).length === 0) return <span className="muted">Standard aus config.yaml</span>;
  return (
    <dl className="kv">
      {Object.entries(params).map(([k, v]) => (
        <span key={k} className="kv-pair">
          <dt>{PARAM_DE[k] ?? k}</dt>
          <dd>{typeof v === "number" ? `${num(v)} %` : String(v)}</dd>
        </span>
      ))}
    </dl>
  );
}

function Backtest({ bt }: { bt: BacktestReport }) {
  const m = bt.metrics;
  const mc = bt.monte_carlo;
  const wf = bt.walk_forward;
  const pts = bt.equity_curve.map(([ts, v]) => ({ x: ts * 1000, y: v }));
  return (
    <div className="stack">
      <div className="stats">
        <Stat label="Trades" value={num(m.n_trades)} />
        <Stat label="Rendite" value={pct(m.total_return)} deltaGood={(m.total_return ?? 0) >= 0} delta={usd(m.pnl_usd)} />
        <Stat label="Trefferquote" value={m.win_rate == null ? "–" : share(m.win_rate)} />
        <Stat label="Profit-Faktor" value={m.profit_factor == null ? "–" : num(m.profit_factor, 2)} />
        <Stat label="Max. Drawdown" value={pct(m.max_drawdown, 1, false)} />
        <Stat label="Not-Aus-Wahrscheinlichkeit (Monte Carlo)" value={share(mc.ruin_prob)} />
      </div>
      <LineChart
        series={[{ name: "Kapital", points: pts }]}
        yFormat={(v) => usd(v)}
        xFormat={(v) => dateTime(new Date(v).toISOString())}
        refLines={[{ y: bt.start_equity_usd, label: "Start" }]}
        ariaLabel="Kapitalverlauf im Backtest"
        emptyText="Zu wenige Trades für einen Verlauf."
      />
      <dl className="kv">
        <dt>Datenbasis</dt>
        <dd>
          {num(bt.series)} Token aus {bt.sources.join(", ") || "–"}, Rug-Szenario {share(bt.rug_prob)} je Trade
        </dd>
        <dt>Monte Carlo ({num(mc.n_paths)} Pfade)</dt>
        <dd>
          Endkapital 5 % / 50 % / 95 %: {usd(mc.p5)} / {usd(mc.p50)} / {usd(mc.p95)}
        </dd>
        <dt>Walk-forward</dt>
        <dd>
          {wf.stable ? <Badge status="good">stabil</Badge> : <Badge status="warning">nicht stabil</Badge>} {wf.reason}
        </dd>
        <dt>Erstellt</dt>
        <dd>{dateTime(bt.created_at)}</dd>
      </dl>
      <ul className="notes">
        {bt.notes.map((n, i) => (
          <li key={i}>{n}</li>
        ))}
      </ul>
    </div>
  );
}

function Proposal({ p, control, canDecide }: { p: StrategyProposal; control: Control; canDecide: boolean }) {
  const st = p.status === "approved" ? "good" : p.status === "rejected" ? "neutral" : "warning";
  const label = p.status === "approved" ? "freigegeben" : p.status === "rejected" ? "abgelehnt" : "wartet auf Freigabe";
  return (
    <article className="proposal">
      <header>
        <Badge status={st}>{label}</Badge>
        <span className="muted small">{dateTime(p.created_at)}</span>
      </header>
      <Params params={p.params} />
      <p className="small">
        {p.note} · Verbesserung Erwartungswert {pct(p.improvement_pct)} · {num(p.n_oos_trades)} Out-of-Sample-Trades
      </p>
      {p.status === "pending" && canDecide && (
        <div className="btn-row">
          <button
            className="btn btn-primary"
            onClick={() => void control(`/api/strategy/proposals/${encodeURIComponent(p.id)}/approve`, {}, "Diese Parameter für Paper-Trading übernehmen?")}
          >
            Freigeben
          </button>
          <button className="btn" onClick={() => void control(`/api/strategy/proposals/${encodeURIComponent(p.id)}/reject`, {})}>
            Ablehnen
          </button>
        </div>
      )}
    </article>
  );
}

export function StrategyTab({ tick, control, mode }: { tick: number; control: Control; mode: string }) {
  const props = useApi<ProposalsResp>("/api/strategy/proposals", tick);
  const gate = useApi<GateResp>("/api/live/gate", tick);
  const d = props.data;

  return (
    <div className="stack">
      <div className="grid-2">
        <Card title="Strategie-Parameter" subtitle="Änderungen nur nach Backtest + Walk-forward und nur mit deiner Freigabe">
          <ErrorNote error={props.error} />
          <h3>Aktiv</h3>
          <Params params={d?.active_params} />
          <h3>Vorschläge</h3>
          {d && d.proposals.length === 0 && <Empty>Keine Vorschläge. Vorschläge entstehen nur, wenn der Walk-forward-Test stabil besser ist.</Empty>}
          {d?.proposals.map((p) => (
            <Proposal key={p.id} p={p} control={control} canDecide={mode === "paper"} />
          ))}
          {mode !== "paper" && <p className="muted small">Im Live-Modus sind Parameter-Änderungen gesperrt.</p>}
        </Card>
        <Card
          title="Live-Tor"
          subtitle={gate.data ? `Live-Kapital höchstens ${eur(gate.data.max_capital_eur, 0)} · geprüft ${dateTime(gate.data.checked_at)}` : undefined}
          action={gate.data ? gate.data.passed ? <Badge status="good">bestanden</Badge> : <Badge status="critical">gesperrt</Badge> : undefined}
        >
          <ErrorNote error={gate.error} />
          <p className="small">
            Live-Trading geht nur, wenn alle Punkte erfüllt sind – zusätzlich zu <Mono>live.enabled: true</Mono> und{" "}
            <Mono>LIVE_TRADING_CONFIRM</Mono>. Das Dashboard kann Live nicht einschalten.
          </p>
          <ul className="checks">
            {gate.data?.checks.map((c) => (
              <li key={c.name}>
                <span className={`check ${c.ok ? "check-ok" : "check-bad"}`} aria-hidden="true">
                  {c.ok ? "✓" : "✕"}
                </span>
                <div>
                  <strong>{c.name}</strong> <span className="sr-only">{c.ok ? "erfüllt" : "nicht erfüllt"}</span>
                  <div className="small muted">{c.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card title="Letzter Backtest" subtitle="Ehrlich gerechnet: Gebühren, Slippage, Rug-Szenarien, Kauf erst zur nächsten Kerze">
        {d && !d.last_backtest && (
          <Empty>
            Noch kein Backtest. Starten mit <Mono>python -m app backtest --source geckoterminal</Mono>
          </Empty>
        )}
        {d?.last_backtest && <Backtest bt={d.last_backtest} />}
      </Card>
    </div>
  );
}
