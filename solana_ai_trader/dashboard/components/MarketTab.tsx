"use client";
import { useApi } from "@/lib/api";
import { ACTION_DE, compactUsd, dateTime, num, pct, REGIME_DE, share, shortMint, time, timeAgo, usd } from "@/lib/format";
import type { Candidates, State } from "@/lib/types";
import { LineChart } from "./LineChart";
import { ActionBadge, Badge, Card, Empty, ErrorNote, Mono, Stat } from "./ui";

export function MarketTab({ state, tick, onOpenToken }: { state: State; tick: number; onOpenToken: (mint: string) => void }) {
  const m = state.market;
  const cand = useApi<Candidates>("/api/candidates", tick);
  const r = m.regime;
  const solPoints = m.sol_candles.map((c) => ({ x: c.ts * 1000, y: c.c }));

  return (
    <div className="stack">
      <div className="stats">
        <Stat label="SOL-Preis" value={usd(m.sol_price)} delta={`${pct(m.sol_change_24h)} in 24 h`} deltaGood={m.sol_change_24h == null ? null : m.sol_change_24h >= 0} />
        <Stat label="BTC-Preis" value={usd(m.btc_price, 0)} delta={`${pct(m.btc_change_24h)} in 24 h`} deltaGood={m.btc_change_24h == null ? null : m.btc_change_24h >= 0} />
        <Stat label="Marktbreite (steigende Top-Token)" value={share(m.breadth)} />
        <Stat label="SOL-Schwankung pro Tag" value={pct(m.sol_vol_daily_pct, 1, false)} />
        <Stat label="EUR/USD" value={num(m.eur_usd, 4)} />
      </div>

      <div className="grid-2">
        <Card title="Marktlage" subtitle={m.updated_at ? `aktualisiert ${timeAgo(m.updated_at)}` : "noch keine Marktdaten"}>
          {r ? (
            <div className="regime">
              <div className="regime-name">{REGIME_DE[r.regime] ?? r.regime}</div>
              <p>{r.summary}</p>
              <dl className="kv">
                <dt>Sicherheit der Einschätzung</dt>
                <dd>{share(r.confidence)}</dd>
                <dt>Positionsgröße</dt>
                <dd>× {num(r.profile.size_mult, 2)}</dd>
                <dt>Kauf-Schwelle</dt>
                <dd>{r.profile.threshold_add >= 0 ? "+" : ""}{num(r.profile.threshold_add)} Punkte</dd>
                <dt>Trailing-Stop</dt>
                <dd>{pct(r.profile.trailing_pct, 0, false)}</dd>
              </dl>
              {Object.keys(m.narratives).length > 0 && (
                <div className="chips" aria-label="Narrative im Trend">
                  {Object.entries(m.narratives)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => (
                      <span key={k} className="chip">
                        {k} <span className="muted">{num(v, 0)}</span>
                      </span>
                    ))}
                </div>
              )}
            </div>
          ) : (
            <Empty>Marktlage wird noch ermittelt.</Empty>
          )}
        </Card>
        <Card title="SOL-Kurs, letzte 48 Stunden" subtitle="Stundenkerzen (Schlusskurs, USD)">
          <LineChart
            series={[{ name: "SOL", points: solPoints }]}
            yFormat={(v) => usd(v)}
            xFormat={(v) => dateTime(new Date(v).toISOString())}
            xTick={(v) => time(new Date(v).toISOString())}
            ariaLabel="SOL-Kurs der letzten 48 Stunden"
          />
        </Card>
      </div>

      <Card title="Trend-Token" subtitle="Top-Pools nach GeckoTerminal-Trend (nur zur Marktlage, keine Kaufliste)">
        {m.trending.length === 0 ? (
          <Empty>Keine Trend-Daten.</Empty>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Token</th>
                  <th className="num">1 h</th>
                  <th className="num">24 h</th>
                  <th className="num">Liquidität</th>
                  <th className="num">Volumen 24 h</th>
                  <th>DEX</th>
                </tr>
              </thead>
              <tbody>
                {m.trending.map((t) => (
                  <tr key={t.mint + (t.pool ?? "")}>
                    <td>
                      <strong>{t.symbol}</strong> <Mono title={t.mint}>{shortMint(t.mint)}</Mono>
                    </td>
                    <td className="num">{pct(t.h1)}</td>
                    <td className="num">{pct(t.h24)}</td>
                    <td className="num">{compactUsd(t.liquidity_usd)}</td>
                    <td className="num">{compactUsd(t.volume_h24)}</td>
                    <td>{t.dex_id ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid-2">
        <Card
          title={`Kinderstube (${state.nursery.size})`}
          subtitle="Neue Token warten hier mindestens 45 Minuten und werden alle 5 Minuten neu geprüft"
        >
          <ErrorNote error={cand.error} />
          {cand.data && cand.data.nursery.length === 0 && <Empty>Gerade keine Kandidaten.</Empty>}
          {cand.data && cand.data.nursery.length > 0 && (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Token</th>
                    <th className="num">Alter</th>
                    <th className="num">Prüfungen</th>
                    <th className="num">Liquidität</th>
                    <th>Letzte Entscheidung</th>
                  </tr>
                </thead>
                <tbody>
                  {cand.data.nursery.map((n) => (
                    <tr key={n.mint}>
                      <td>
                        <button className="link" onClick={() => onOpenToken(n.mint)}>
                          {n.symbol || shortMint(n.mint)}
                        </button>
                        <div className="muted small">{n.found_via.join(", ")}</div>
                      </td>
                      <td className="num">{num(n.age_min)} min</td>
                      <td className="num">{n.checks}</td>
                      <td className="num">{compactUsd(n.liquidity_usd)}</td>
                      <td>{n.last_action ? <ActionBadge action={n.last_action} /> : <span className="muted">wartet</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {cand.data && cand.data.dropped.length > 0 && (
            <details className="dropped">
              <summary>Aussortiert ({cand.data.dropped.length})</summary>
              <ul>
                {cand.data.dropped.map((d) => (
                  <li key={d.mint}>
                    <Mono title={d.mint}>{shortMint(d.mint)}</Mono> – {d.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Card>

        <Card title="Datenquellen" subtitle="Erfolgreiche und fehlgeschlagene Abrufe seit Start">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Quelle</th>
                  <th>Zustand</th>
                  <th className="num">OK</th>
                  <th className="num">Fehler</th>
                  <th>Zuletzt OK</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(state.sources).map(([host, s]) => {
                  const bad = s.errors > 0 && (!s.last_ok || s.errors > s.ok);
                  return (
                    <tr key={host}>
                      <td>{host}</td>
                      <td>
                        {bad ? (
                          <Badge status="serious" title={s.last_error ?? undefined}>Gestört</Badge>
                        ) : s.errors > 0 ? (
                          <Badge status="warning" title={s.last_error ?? undefined}>Teilweise</Badge>
                        ) : (
                          <Badge status="good">OK</Badge>
                        )}
                      </td>
                      <td className="num">{s.ok}</td>
                      <td className="num">{s.errors}</td>
                      <td>{timeAgo(s.last_ok)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <dl className="kv compact">
            {Object.entries(state.counters).map(([k, v]) => (
              <span key={k} className="kv-pair">
                <dt>{COUNTER_DE[k] ?? k}</dt>
                <dd>{num(v)}</dd>
              </span>
            ))}
          </dl>
        </Card>
      </div>
      <p className="muted small">Letzte Entscheidungen: {ACTION_DE.BUY} = kaufen, {ACTION_DE.WATCH} = Limit-Order auf Rücksetzer, {ACTION_DE.REJECT} = nicht kaufen.</p>
    </div>
  );
}

const COUNTER_DE: Record<string, string> = {
  scans: "Scans",
  candidates: "Kandidaten",
  analyses: "Analysen",
  buys: "Käufe",
  errors: "Fehler",
};
