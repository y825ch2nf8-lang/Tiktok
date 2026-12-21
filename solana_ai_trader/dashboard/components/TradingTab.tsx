"use client";
import { useApi, type Control } from "@/lib/api";
import { dateTime, num, pct, price, time, usd } from "@/lib/format";
import type { Fill, Positions, State } from "@/lib/types";
import { Badge, Card, Empty, ErrorNote } from "./ui";

function pnlPct(pnl: number, cost: number): number | null {
  return cost > 0 ? (pnl / cost) * 100 : null;
}

export function TradingTab({ state, tick, control, onOpenToken }: { state: State; tick: number; control: Control; onOpenToken: (mint: string) => void }) {
  const pos = useApi<Positions>("/api/positions?closed_limit=50", tick);
  const fills = useApi<Fill[]>("/api/trades?limit=100", tick);
  const open = pos.data?.open ?? [];
  const lim = state.risk.limits;

  return (
    <div className="stack">
      <p className="note">
        Regeln: höchstens {num(lim.max_open_positions)} Positionen, je max. {num(lim.max_trade_eur)} €, {num(lim.reserve_eur)} € bleiben immer frei.
        Stop-Loss und Take-Profit laufen automatisch.
      </p>
      <Card
        title={`Offene Positionen (${open.length})`}
        action={
          open.length > 0 ? (
            <button
              className="btn btn-danger"
              onClick={() => void control("/api/positions/close-all", {}, `Alle ${open.length} offenen Positionen sofort zum Marktpreis verkaufen?`)}
            >
              Alle schließen
            </button>
          ) : undefined
        }
      >
        <ErrorNote error={pos.error} />
        {pos.data && open.length === 0 && <Empty>Keine offenen Positionen. Der Bot kauft nur, wenn Sicherheit, Datenqualität und Score passen.</Empty>}
        {open.length > 0 && (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Token</th>
                  <th className="num">Einstieg</th>
                  <th className="num">Aktuell</th>
                  <th className="num">Gewinn/Verlust</th>
                  <th className="num">Stop</th>
                  <th>Take-Profit</th>
                  <th className="num">Einsatz</th>
                  <th>Seit</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {open.map((p) => {
                  const pp = pnlPct(p.pnl_usd, p.cost_usd);
                  return (
                    <tr key={p.id}>
                      <td>
                        <button className="link" onClick={() => onOpenToken(p.mint)}>
                          {p.symbol}
                        </button>
                        {p.mode === "live" && <Badge status="serious">LIVE</Badge>}
                      </td>
                      <td className="num">{price(p.entry_price)}</td>
                      <td className="num">{price(p.last_price)}</td>
                      <td className={`num ${p.pnl_usd >= 0 ? "up" : "down"}`}>
                        {usd(p.pnl_usd)} <span className="small">({pct(pp)})</span>
                      </td>
                      <td className="num">{price(p.stop_price)}</td>
                      <td>
                        {p.tp_levels.map(([px, frac, hit], i) => (
                          <span key={i} className="small tp">
                            {hit ? "✓ " : ""}
                            {price(px)} ({num(frac * 100)} %)
                          </span>
                        ))}
                        <span className="small muted">Trailing {num(p.trail_pct)} %</span>
                      </td>
                      <td className="num">{usd(p.size_usd)}</td>
                      <td>{time(p.opened_at)}</td>
                      <td>
                        <button
                          className="btn"
                          onClick={() => void control(`/api/positions/${encodeURIComponent(p.id)}/close`, {}, `${p.symbol} jetzt komplett verkaufen?`)}
                        >
                          Schließen
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Wartende Limit-Orders" subtitle="Bei „Beobachten“ kauft der Bot nur, wenn der Preis auf das Limit zurückkommt">
        {pos.data && pos.data.pending_orders.length === 0 && <Empty>Keine wartenden Orders.</Empty>}
        {pos.data && pos.data.pending_orders.length > 0 && (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Token</th>
                  <th className="num">Limit</th>
                  <th className="num">Betrag</th>
                  <th>Läuft ab</th>
                  <th>Grund</th>
                </tr>
              </thead>
              <tbody>
                {pos.data.pending_orders.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <button className="link" onClick={() => onOpenToken(o.mint)}>
                        {o.symbol ?? o.mint.slice(0, 6)}
                      </button>
                    </td>
                    <td className="num">{price(o.limit_price)}</td>
                    <td className="num">{usd(o.size_usd)}</td>
                    <td>{time(o.expires_at)}</td>
                    <td className="reasons-cell">{o.reason ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid-2">
        <Card title="Geschlossene Positionen">
          {pos.data && pos.data.closed.length === 0 && <Empty>Noch keine abgeschlossenen Trades.</Empty>}
          {pos.data && pos.data.closed.length > 0 && (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Geschlossen</th>
                    <th>Grund</th>
                    <th className="num">Ergebnis</th>
                  </tr>
                </thead>
                <tbody>
                  {pos.data.closed.map((p) => (
                    <tr key={p.id}>
                      <td>{p.symbol}</td>
                      <td>{dateTime(p.closed_at)}</td>
                      <td className="reasons-cell">{p.close_reason ?? "–"}</td>
                      <td className={`num ${p.pnl_usd >= 0 ? "up" : "down"}`}>
                        {usd(p.pnl_usd)} <span className="small">({pct(pnlPct(p.pnl_usd, p.cost_usd))})</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Ausführungen" subtitle="Jeder Kauf und Verkauf inklusive Gebühren">
          <ErrorNote error={fills.error} />
          {fills.data && fills.data.length === 0 && <Empty>Noch keine Ausführungen.</Empty>}
          {fills.data && fills.data.length > 0 && (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Zeit</th>
                    <th>Seite</th>
                    <th className="num">Preis</th>
                    <th className="num">Betrag</th>
                    <th className="num">Gebühren</th>
                    <th>Grund</th>
                  </tr>
                </thead>
                <tbody>
                  {fills.data.map((f, i) => (
                    <tr key={`${f.position_id}-${f.ts}-${i}`}>
                      <td>{time(f.ts)}</td>
                      <td>{f.side === "buy" ? "Kauf" : "Verkauf"}</td>
                      <td className="num">{price(f.price)}</td>
                      <td className="num">{usd(f.usd_gross)}</td>
                      <td className="num">{usd(f.fees_usd, 3)}</td>
                      <td className="reasons-cell">{f.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
