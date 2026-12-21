"use client";
import { useApi } from "@/lib/api";
import { num, share, time, timeAgo, usd } from "@/lib/format";
import type { Analysis, State } from "@/lib/types";
import { ActionBadge, Badge, Card, Empty, ErrorNote, Meter, SignalText } from "./ui";

export function AgentsTab({ state, tick, onOpenToken }: { state: State; tick: number; onOpenToken: (mint: string) => void }) {
  const decisions = useApi<Analysis[]>("/api/decisions?limit=40", tick);
  const titles = Object.fromEntries(state.agents.map((a) => [a.name, a.title]));

  return (
    <div className="stack">
      <Card title={`Agenten (${state.agents.length})`} subtitle="Letzter Bericht jedes Agenten. Score 0–100: höher = besser für einen Kauf.">
        <div className="agents">
          {state.agents.map((a) => (
            <article key={a.name} className="agent">
              <header>
                <h3>{a.title}</h3>
                {a.status === "aktiv" ? <Badge status="good">aktiv</Badge> : <Badge status="neutral">{a.status}</Badge>}
              </header>
              <div className="agent-score">
                <span className="agent-num">{a.score == null ? "–" : num(a.score)}</span>
                <SignalText signal={a.signal} />
              </div>
              <Meter value={a.score} label={`Score ${a.title}`} />
              <p className="agent-summary">{a.summary ?? "Noch kein Bericht."}</p>
              <footer className="muted small">
                {a.symbol ? `${a.symbol} · ` : ""}Sicherheit {share(a.confidence)} · {timeAgo(a.at)}
              </footer>
            </article>
          ))}
        </div>
      </Card>

      <Card title="Entscheidungen" subtitle="Jede Analyse mit Begründung. Klick auf einen Token zeigt alle Agenten-Belege.">
        <ErrorNote error={decisions.error} />
        {decisions.data && decisions.data.length === 0 && <Empty>Noch keine Analysen – neue Token müssen erst 45 Minuten alt sein.</Empty>}
        {decisions.data && decisions.data.length > 0 && (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Zeit</th>
                  <th>Token</th>
                  <th>Entscheidung</th>
                  <th className="num">Score</th>
                  <th className="num">Datenqualität</th>
                  <th className="num">Größe</th>
                  <th>Begründung</th>
                </tr>
              </thead>
              <tbody>
                {decisions.data.map((d) => (
                  <tr key={d.id}>
                    <td>{time(d.created_at)}</td>
                    <td>
                      <button className="link" onClick={() => onOpenToken(d.mint)}>
                        {d.symbol || d.mint.slice(0, 6)}
                      </button>
                    </td>
                    <td>
                      <ActionBadge action={d.action} blocked={d.blocked_by.length > 0} />
                    </td>
                    <td className="num">{num(d.score, 1)}</td>
                    <td className="num">{share(d.data_quality)}</td>
                    <td className="num">{d.size_usd ? usd(d.size_usd) : "–"}</td>
                    <td className="reasons-cell">
                      {d.reasons.slice(0, 2).join(" · ")}
                      {d.blocked_by.length > 0 && (
                        <div className="small">Blockiert durch: {d.blocked_by.map((b) => titles[b] ?? b).join(", ")}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
