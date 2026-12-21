"use client";
import { useApi } from "@/lib/api";
import { dateTime, eur, num, parseTs, pct, RISK_EVENT_DE, share, time, usd } from "@/lib/format";
import type { PortfolioResp } from "@/lib/types";
import { LineChart } from "./LineChart";
import { Card, Empty, ErrorNote, Meter, RiskBadge, Stat, type Status } from "./ui";

function usedTone(used: number, limit: number): Status {
  const r = limit > 0 ? used / limit : 0;
  if (r >= 1) return "critical";
  if (r >= 0.7) return "serious";
  if (r >= 0.4) return "warning";
  return "good";
}

export function PortfolioTab({ tick }: { tick: number }) {
  const { data: p, error } = useApi<PortfolioResp>("/api/portfolio", tick);
  if (!p) return <ErrorNote error={error} />;

  const fx = p.eur_usd || 1;
  const risk = p.risk;
  const lim = risk.limits;
  const startEur = risk.start_equity / fx;
  const killEur = startEur - lim.total_loss_kill_eur;
  const dayLossEur = Math.max(0, (risk.day_start_equity - p.equity_usd) / fx);
  const totalLossEur = Math.max(0, (risk.start_equity - p.equity_usd) / fx);
  const curve = p.equity_curve.map((e) => ({ x: parseTs(e.ts)?.getTime() ?? NaN, y: e.equity_usd / fx }));
  const pnlEur = (p.equity_usd - p.start_usd) / fx;

  return (
    <div className="stack">
      <div className="hero-row">
        <div className="hero">
          <div className="stat-label">Kapital (Paper)</div>
          <div className="hero-value">{eur(p.equity_eur)}</div>
          <div className={`stat-delta ${pnlEur >= 0 ? "up" : "down"}`}>
            {pnlEur >= 0 ? "+" : ""}
            {eur(pnlEur)} ({pct(p.total_return_pct)}) seit Start
          </div>
        </div>
        <div className="stats">
          <Stat label="Frei verfügbar" value={eur(p.cash_usd / fx)} />
          <Stat label="In Positionen" value={eur(p.positions_usd / fx)} />
          <Stat label="Realisiert" value={usd(p.realized_pnl_usd)} />
          <Stat label="Offen (unrealisiert)" value={usd(p.unrealized_pnl_usd)} />
          <Stat label="Drawdown" value={pct(p.drawdown_pct, 1, false)} />
          <Stat label="Trefferquote" value={p.win_rate == null ? "–" : share(p.win_rate)} delta={`${num(p.closed_trades)} abgeschlossene Trades`} />
        </div>
      </div>

      <Card title="Kapitalverlauf" subtitle={`in Euro, umgerechnet zum aktuellen Kurs (1 € = ${num(fx, 4)} $)`}>
        <LineChart
          series={[{ name: "Kapital", points: curve }]}
          yFormat={(v) => eur(v)}
          xFormat={(v) => dateTime(new Date(v).toISOString())}
          xTick={(v) => time(new Date(v).toISOString())}
          refLines={[
            { y: startEur, label: "Start" },
            { y: killEur, label: "Not-Aus" },
          ]}
          ariaLabel="Kapitalverlauf in Euro"
          emptyText="Der Kapitalverlauf erscheint nach den ersten Minuten."
        />
      </Card>

      <div className="grid-2">
        <Card title="Risiko-Grenzen" action={<RiskBadge status={risk.status} reason={risk.reason} />}>
          {risk.reason && <p>{risk.reason}</p>}
          {risk.paused_until && <p>Pause bis {dateTime(risk.paused_until)}</p>}
          <div className="limit">
            <div className="limit-head">
              <span>Tagesverlust</span>
              <span>
                {eur(dayLossEur)} von {eur(lim.daily_loss_limit_eur, 0)} → Pause bis morgen
              </span>
            </div>
            <Meter value={dayLossEur} max={lim.daily_loss_limit_eur} tone={usedTone(dayLossEur, lim.daily_loss_limit_eur)} label="Tagesverlust" />
          </div>
          <div className="limit">
            <div className="limit-head">
              <span>Gesamtverlust</span>
              <span>
                {eur(totalLossEur)} von {eur(lim.total_loss_kill_eur, 0)} → Not-Aus
              </span>
            </div>
            <Meter value={totalLossEur} max={lim.total_loss_kill_eur} tone={usedTone(totalLossEur, lim.total_loss_kill_eur)} label="Gesamtverlust" />
          </div>
          <div className="limit">
            <div className="limit-head">
              <span>Verluste in Folge</span>
              <span>
                {num(risk.loss_streak)} von {num(lim.loss_streak)} → 2 h Pause
              </span>
            </div>
            <Meter value={risk.loss_streak} max={lim.loss_streak} tone={usedTone(risk.loss_streak, lim.loss_streak)} label="Verluste in Folge" />
          </div>
          <dl className="kv">
            <dt>Max. pro Trade</dt>
            <dd>{eur(lim.max_trade_eur, 0)}</dd>
            <dt>Max. Positionen</dt>
            <dd>{num(lim.max_open_positions)}</dd>
            <dt>Reserve</dt>
            <dd>{eur(lim.reserve_eur, 0)}</dd>
          </dl>
        </Card>
        <Card title="Risiko-Ereignisse" subtitle="Pausen, Not-Aus, blockierte Orders">
          {p.risk_events.length === 0 ? (
            <Empty>Keine Ereignisse – alle Grenzen eingehalten.</Empty>
          ) : (
            <ul className="events">
              {p.risk_events.map((e, i) => (
                <li key={`${e.ts}-${i}`}>
                  <span className="muted small">{dateTime(e.ts)}</span>
                  <strong>{RISK_EVENT_DE[e.kind] ?? e.kind}</strong>
                  <span>{e.message}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
