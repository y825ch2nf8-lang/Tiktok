"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AgentsTab } from "@/components/AgentsTab";
import { Header } from "@/components/Header";
import { MarketTab } from "@/components/MarketTab";
import { PortfolioTab } from "@/components/PortfolioTab";
import { SecurityTab } from "@/components/SecurityTab";
import { StrategyTab } from "@/components/StrategyTab";
import { TokenDetail } from "@/components/TokenDetail";
import { TokenDialog } from "@/components/TokenDialog";
import { TradingTab } from "@/components/TradingTab";
import { Card, Empty, Mono } from "@/components/ui";
import { ApiError, apiBase, getToken, postJSON, setToken, useApi, useLive, type Control } from "@/lib/api";
import { time } from "@/lib/format";
import type { Health } from "@/lib/types";

const TABS = [
  { id: "markt", label: "Markt" },
  { id: "agenten", label: "Agenten" },
  { id: "trading", label: "Trading" },
  { id: "sicherheit", label: "Sicherheit" },
  { id: "portfolio", label: "Portfolio" },
  { id: "strategie", label: "Strategie" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const EVENT_DE: Record<string, string> = {
  "system.started": "Bot gestartet",
  "market.updated": "Markt aktualisiert",
  "candidate.found": "Neuer Kandidat",
  "decision.made": "Entscheidung",
  "order.limit_placed": "Limit-Order gesetzt",
  "order.rejected": "Order abgelehnt",
  "order.failed": "Order fehlgeschlagen",
  "position.opened": "Position eröffnet",
  "position.reduced": "Teilverkauf",
  "position.closed": "Position geschlossen",
  "portfolio.updated": "Portfolio aktualisiert",
  "risk.changed": "Risiko-Status geändert",
  "strategy.proposal": "Strategie-Vorschlag",
  alert: "Alarm",
  "system.error": "Fehler",
};

function eventText(data: Record<string, unknown>): string {
  const parts = [data.symbol, data.action, data.message, data.reason].filter((x) => typeof x === "string" && x);
  return parts.join(" · ");
}

export default function Page() {
  const live = useLive();
  const health = useApi<Health>("/api/health", 0);
  const [tab, setTab] = useState<TabId>("markt");
  const [token, setOpenToken] = useState<string | null>(null);
  const [ask, setAsk] = useState<((t: string | null) => void) | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  // Reiter in der Adresse (#trading), damit Links und Neuladen den Reiter behalten.
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.replace("#", "");
      if (TABS.some((t) => t.id === h)) setTab(h as TabId);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const choose = (id: TabId) => {
    setTab(id);
    window.history.replaceState(null, "", `#${id}`);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const askToken = useCallback(() => new Promise<string | null>((resolve) => setAsk(() => resolve)), []);
  const { reload } = live;

  const control: Control = useCallback(
    async (path, body, confirmText) => {
      if (confirmText && !window.confirm(confirmText)) return null;
      for (let attempt = 0; attempt < 2; attempt++) {
        let t = getToken();
        if (!t) {
          t = await askToken();
          if (!t) return null;
          setToken(t);
        }
        try {
          const res = await postJSON(path, body ?? {}, t);
          setToast({ ok: true, text: "Erledigt." });
          reload();
          return res as never;
        } catch (e) {
          if (e instanceof ApiError && e.status === 401 && attempt === 0) continue; // Token falsch → neu fragen
          setToast({ ok: false, text: e instanceof Error ? e.message : String(e) });
          return null;
        }
      }
      return null;
    },
    [askToken, reload],
  );

  const titles = useMemo(() => Object.fromEntries((live.state?.agents ?? []).map((a) => [a.name, a.title])), [live.state?.agents]);
  const st = live.state;

  return (
    <>
      <Header state={st} connected={live.connected} demo={!!health.data?.demo} control={control} />
      <nav className="tabs" role="tablist" aria-label="Bereiche">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab ${tab === t.id ? "tab-on" : ""}`} onClick={() => choose(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      <main className="content" role="tabpanel">
        {!st && live.error && (
          <Card title="Keine Verbindung zum Bot">
            <p>{live.error}</p>
            <p className="small">
              Backend starten, zum Beispiel im Demo-Modus: <Mono>cd backend && python -m app demo</Mono> (läuft auf {apiBase()}).
            </p>
          </Card>
        )}
        {!st && !live.error && <Empty>Lädt …</Empty>}
        {st && (
          <>
            {st.risk.status === "KILLED" && (
              <p className="banner banner-critical" role="alert">
                <strong>Not-Aus aktiv</strong>
                {st.risk.reason ? ` (${st.risk.reason.replace(/^Not-Aus:\s*/, "")})` : ""} – der Bot kauft nichts mehr. Offene Positionen
                werden weiter überwacht.
              </p>
            )}
            {tab === "markt" && <MarketTab state={st} tick={live.tick} onOpenToken={setOpenToken} />}
            {tab === "agenten" && <AgentsTab state={st} tick={live.tick} onOpenToken={setOpenToken} />}
            {tab === "trading" && <TradingTab state={st} tick={live.tick} control={control} onOpenToken={setOpenToken} />}
            {tab === "sicherheit" && <SecurityTab tick={live.tick} onOpenToken={setOpenToken} />}
            {tab === "portfolio" && <PortfolioTab tick={live.tick} />}
            {tab === "strategie" && <StrategyTab tick={live.tick} control={control} mode={st.mode} />}

            <details className="card feed">
              <summary>Live-Ereignisse ({live.events.length})</summary>
              <ul className="events">
                {live.events.map((e, i) => (
                  <li key={`${e.ts}-${i}`}>
                    <span className="muted small">{time(e.ts)}</span>
                    <strong>{EVENT_DE[e.type] ?? e.type}</strong>
                    <span>{eventText(e.data)}</span>
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
      </main>
      <footer className="foot muted small">
        Kein Anlagerat. Memecoins können in Minuten wertlos werden. Erst Paper-Trading, Live nur nach bestandenem Live-Tor.
      </footer>
      {token && <TokenDetail mint={token} titles={titles} tick={live.tick} onClose={() => setOpenToken(null)} />}
      {ask && (
        <TokenDialog
          onDone={(t) => {
            const resolve = ask;
            setAsk(null);
            resolve(t);
          }}
        />
      )}
      {toast && (
        <div className={`toast ${toast.ok ? "toast-ok" : "toast-bad"}`} role="status">
          <span aria-hidden="true">{toast.ok ? "✓ " : "✕ "}</span>
          {toast.text}
        </div>
      )}
    </>
  );
}
