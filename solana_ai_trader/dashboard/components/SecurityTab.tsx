"use client";
import { useApi } from "@/lib/api";
import { num, share, time } from "@/lib/format";
import type { SecurityRow } from "@/lib/types";
import { ActionBadge, Badge, Card, Empty, ErrorNote, KindBadge, Meter, SeverityText, type Status } from "./ui";

function rugTone(r: number | null): Status {
  if (r == null) return "serious";
  if (r > 60) return "critical"; // config.yaml security.max_rug_risk: darüber = Block
  if (r >= 40) return "serious";
  if (r >= 20) return "warning";
  return "good";
}

function rugLabel(r: number | null): string {
  if (r == null) return "unbekannt";
  if (r > 60) return "über Grenze";
  if (r >= 40) return "hoch";
  if (r >= 20) return "mittel";
  return "niedrig";
}

export function SecurityTab({ tick, onOpenToken }: { tick: number; onOpenToken: (mint: string) => void }) {
  const rows = useApi<SecurityRow[]>("/api/security?limit=40", tick);
  const blocked = rows.data?.filter((r) => r.blocked).length ?? 0;

  return (
    <div className="stack">
      <p className="note">
        Kein Kauf ohne Sicherheitsfreigabe: Mint-/Freeze-Authority, LP-Lock, Holder-Verteilung, RugCheck-Befunde und Verkaufbarkeit werden
        geprüft. Fehlen Sicherheitsdaten, gilt das als Block.
      </p>
      <Card
        title="Sicherheitsprüfungen"
        subtitle={
          rows.data
            ? `${rows.data.length} letzte Prüfungen, davon ${blocked} blockiert · Rug-Risiko: 0 = sauber, über 60 = Block · Manipulation: 100 = unauffällig`
            : undefined
        }
      >
        <ErrorNote error={rows.error} />
        {rows.data && rows.data.length === 0 && <Empty>Noch keine Prüfungen.</Empty>}
        <div className="security-list">
          {rows.data?.map((r, i) => (
            <article key={`${r.mint}-${r.created_at}-${i}`} className="security">
              <header>
                <button className="link" onClick={() => onOpenToken(r.mint)}>
                  <strong>{r.symbol || r.mint.slice(0, 6)}</strong>
                </button>
                <span className="muted small">{time(r.created_at)}</span>
                {r.blocked ? <Badge status="critical">Kauf gesperrt</Badge> : <Badge status="good">Freigegeben</Badge>}
                <ActionBadge action={r.action} />
              </header>
              <div className="security-metrics">
                <div>
                  <div className="small muted">Rug-Risiko</div>
                  <div className="security-num">
                    {r.rug_risk == null ? "–" : num(r.rug_risk)} <Badge status={rugTone(r.rug_risk)}>{rugLabel(r.rug_risk)}</Badge>
                  </div>
                  <Meter value={r.rug_risk} tone={rugTone(r.rug_risk)} label="Rug-Risiko" />
                </div>
                <div>
                  <div className="small muted">Datenqualität</div>
                  <div className="security-num">{share(r.data_quality)}</div>
                </div>
                <div>
                  <div className="small muted">Manipulation</div>
                  <div className="security-num">{r.manipulation_score == null ? "–" : num(r.manipulation_score)}</div>
                </div>
              </div>
              {r.findings.length > 0 && (
                <ul className="evidence">
                  {r.findings.map((e, j) => (
                    <li key={`${e.code}-${j}`}>
                      <KindBadge kind={e.kind} />
                      <span>{e.message}</span>
                      <SeverityText sev={e.severity} />
                    </li>
                  ))}
                </ul>
              )}
              {r.facts.length > 0 && (
                <details>
                  <summary className="small">Geprüfte Fakten ({r.facts.length})</summary>
                  <ul className="evidence">
                    {r.facts.map((e, j) => (
                      <li key={`${e.code}-${j}`}>
                        <KindBadge kind={e.kind} />
                        <span>{e.message}</span>
                        <span className="muted small">{e.source}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </article>
          ))}
        </div>
      </Card>
    </div>
  );
}
