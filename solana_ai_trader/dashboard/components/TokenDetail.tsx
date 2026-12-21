"use client";
// Seitenleiste mit der letzten Analyse eines Tokens: Entscheidung, Kursverlauf, alle Agenten-Berichte
// mit Belegen, getrennt nach Fakt / Verdacht / Fehlt.
import { useEffect } from "react";
import { useApi } from "@/lib/api";
import { compactUsd, dateTime, num, parseTs, pct, price, share, time } from "@/lib/format";
import type { AgentReport, Evidence, TokenDetail as TD } from "@/lib/types";
import { LineChart } from "./LineChart";
import { ActionBadge, Empty, ErrorNote, KindBadge, Meter, Mono, SeverityText, SignalText } from "./ui";

const KIND_ORDER: Record<string, number> = { missing: 0, suspicion: 1, fact: 2 };

function EvidenceList({ items }: { items: Evidence[] }) {
  if (items.length === 0) return <p className="muted small">Keine Belege.</p>;
  const sorted = [...items].sort((a, b) => (KIND_ORDER[a.kind] ?? 3) - (KIND_ORDER[b.kind] ?? 3));
  return (
    <ul className="evidence">
      {sorted.map((e, i) => (
        <li key={`${e.code}-${i}`}>
          <KindBadge kind={e.kind} />
          <span>{e.message}</span>
          <span className="muted small">
            {e.source && `${e.source} · `}
            <SeverityText sev={e.severity} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function ReportCard({ name, title, report }: { name: string; title: string; report: AgentReport }) {
  return (
    <details className="report">
      <summary>
        <span className="report-title">{title || name}</span>
        <span className="report-score">{num(report.score)}</span>
        <SignalText signal={report.signal} />
      </summary>
      <p>{report.summary}</p>
      <div className="report-meta muted small">
        Sicherheit {share(report.confidence)} · Datenqualität {share(report.data_quality)}
      </div>
      <EvidenceList items={report.evidence} />
    </details>
  );
}

export function TokenDetail({ mint, titles, tick, onClose }: { mint: string; titles: Record<string, string>; tick: number; onClose: () => void }) {
  const { data, error } = useApi<TD>(`/api/tokens/${encodeURIComponent(mint)}`, tick);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const a = data?.analysis;
  const ctx = a?.context ?? {};
  const pts = (data?.snapshots ?? []).map((s) => ({ x: parseTs(s.ts)?.getTime() ?? NaN, y: s.price_usd }));
  const reports = Object.entries(a?.reports ?? {});

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Token-Analyse" onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <div>
            <h2>{a?.symbol || "Token"}</h2>
            <Mono title={mint}>{mint}</Mono>
          </div>
          <button className="btn" onClick={onClose} aria-label="Schließen">
            Schließen
          </button>
        </header>
        <ErrorNote error={error} />
        {!a && !error && <Empty>Lädt …</Empty>}
        {a && (
          <div className="stack">
            <div className="decision">
              <ActionBadge action={a.action} blocked={a.blocked_by.length > 0} />
              <span>
                Score <strong>{num(a.score, 1)}</strong>
              </span>
              <span>Datenqualität {share(a.data_quality)}</span>
              <span className="muted">{dateTime(a.created_at)}</span>
            </div>
            <div className="meter-row">
              <Meter value={a.score} label="Gesamt-Score" />
            </div>
            <ul className="reasons">
              {a.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
              {a.blocked_by.length > 0 && <li>Blockiert durch: {a.blocked_by.map((b) => titles[b] ?? b).join(", ")}</li>}
            </ul>
            <dl className="kv">
              <dt>Preis</dt>
              <dd>{price(ctx.price_usd)}</dd>
              <dt>Liquidität</dt>
              <dd>{compactUsd(ctx.liquidity_usd)}</dd>
              <dt>Bewertung (FDV)</dt>
              <dd>{compactUsd(ctx.fdv_usd)}</dd>
              <dt>Alter</dt>
              <dd>{num(ctx.age_min)} min</dd>
              <dt>Kurs 1 h</dt>
              <dd>{pct(ctx.price_change?.h1)}</dd>
              <dt>DEX</dt>
              <dd>{ctx.dex_id ?? "–"}</dd>
            </dl>
            {ctx.sources && (
              <div className="chips" aria-label="Datenquellen dieser Analyse">
                {Object.entries(ctx.sources).map(([k, s]) => (
                  <span key={k} className={`chip ${s.ok ? "" : "chip-bad"}`} title={s.error ?? undefined}>
                    <span aria-hidden="true">{s.ok ? "✓" : "✕"}</span> {k}
                  </span>
                ))}
              </div>
            )}
            <div>
              <h3>Kursverlauf (Recorder)</h3>
              <LineChart
                series={[{ name: "Preis", points: pts }]}
                yFormat={(v) => price(v)}
                xFormat={(v) => dateTime(new Date(v).toISOString())}
                xTick={(v) => time(new Date(v).toISOString())}
                height={180}
                ariaLabel={`Kursverlauf ${a.symbol}`}
                emptyText="Der Recorder hat für diesen Token noch zu wenige Punkte."
              />
            </div>
            <div>
              <h3>Agenten-Berichte ({reports.length})</h3>
              <p className="muted small">Fakt = geprüft · Verdacht = Hinweis, nicht bewiesen · Fehlt = Daten nicht verfügbar (bei Sicherheit → kein Kauf)</p>
              {reports.map(([name, rep]) => (
                <ReportCard key={name} name={name} title={titles[name] ?? name} report={rep} />
              ))}
            </div>
            <a className="link" href={`https://dexscreener.com/solana/${encodeURIComponent(mint)}`} target="_blank" rel="noopener noreferrer">
              Auf DexScreener ansehen ↗
            </a>
          </div>
        )}
      </aside>
    </div>
  );
}
