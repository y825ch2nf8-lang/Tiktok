// Zahlen- und Zeitformate (deutsch). Alle Funktionen vertragen null/undefined/NaN und zeigen dann „–“.

const DASH = "–";
// Der Bot rechnet Tagesgrenzen in Europe/Berlin – das Dashboard zeigt alle Uhrzeiten ebenfalls so.
const TZ = "Europe/Berlin";

function ok(n: number | null | undefined): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

export function eur(n: number | null | undefined, digits = 2): string {
  if (!ok(n)) return DASH;
  return n.toLocaleString("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function usd(n: number | null | undefined, digits = 2): string {
  if (!ok(n)) return DASH;
  return n.toLocaleString("de-DE", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Memecoin-Preise sind oft winzig (0,0000142 $) – vier gültige Stellen statt fester Nachkommastellen. */
export function price(n: number | null | undefined): string {
  if (!ok(n)) return DASH;
  if (n === 0) return "0 $";
  if (Math.abs(n) >= 1) return usd(n, n >= 1000 ? 0 : 2);
  return n.toLocaleString("de-DE", { maximumSignificantDigits: 4 }) + " $";
}

export function pct(n: number | null | undefined, digits = 1, signed = true): string {
  if (!ok(n)) return DASH;
  const s = n.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (signed && n > 0 ? "+" : "") + s + " %";
}

/** Anteil 0..1 als Prozent. */
export function share(n: number | null | undefined, digits = 0): string {
  return ok(n) ? pct(n * 100, digits, false) : DASH;
}

export function num(n: number | null | undefined, digits = 0): string {
  if (!ok(n)) return DASH;
  return n.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function compactUsd(n: number | null | undefined): string {
  if (!ok(n)) return DASH;
  return n.toLocaleString("de-DE", { notation: "compact", maximumFractionDigits: 1 }) + " $";
}

/** Das Backend liefert manche Zeiten ohne Zeitzone (SQLite, UTC). Ohne Angabe gilt UTC. */
export function parseTs(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const hasZone = /([zZ]|[+-]\d\d:?\d\d)$/.test(iso);
  const d = new Date(hasZone ? iso : iso + "Z");
  return Number.isNaN(d.getTime()) ? null : d;
}

export function time(iso: string | null | undefined): string {
  const d = parseTs(iso);
  return d ? d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: TZ }) : DASH;
}

export function dateTime(iso: string | null | undefined): string {
  const d = parseTs(iso);
  return d ? d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: TZ }) : DASH;
}

export function timeAgo(iso: string | null | undefined, now: number = Date.now()): string {
  const d = parseTs(iso);
  if (!d) return DASH;
  const s = Math.max(0, Math.round((now - d.getTime()) / 1000));
  if (s < 60) return `vor ${s} s`;
  if (s < 3600) return `vor ${Math.round(s / 60)} min`;
  if (s < 86400) return `vor ${Math.round(s / 3600)} h`;
  return `vor ${Math.round(s / 86400)} T`;
}

export function shortMint(m: string | null | undefined): string {
  if (!m) return DASH;
  return m.length > 12 ? `${m.slice(0, 4)}…${m.slice(-4)}` : m;
}

export const ACTION_DE: Record<string, string> = { BUY: "Kaufen", WATCH: "Beobachten", REJECT: "Ablehnen" };
export const KIND_DE: Record<string, string> = { fact: "Fakt", suspicion: "Verdacht", missing: "Fehlt" };
export const SIGNAL_DE: Record<string, string> = { bullish: "positiv", neutral: "neutral", bearish: "negativ", block: "blockiert" };
export const REGIME_DE: Record<string, string> = {
  BULLISH: "Bullisch",
  BEARISH: "Bärisch",
  SIDEWAYS: "Seitwärts",
  HIGH_VOL: "Hohe Volatilität",
  RISK_OFF: "Risiko aus",
  MOMENTUM: "Momentum",
};
export const RISK_DE: Record<string, string> = { NORMAL: "Normal", CAUTION: "Vorsicht", PAUSED: "Pause", KILLED: "Not-Aus" };
export const RISK_EVENT_DE: Record<string, string> = {
  kill_switch: "Not-Aus",
  daily_limit: "Tageslimit",
  loss_streak: "Verlustserie",
  resume: "Fortgesetzt",
  live_gate: "Live-Tor",
  live_mode: "Live-Modus",
};
export const SEVERITY_DE: Record<string, string> = { info: "Info", low: "niedrig", medium: "mittel", high: "hoch", critical: "kritisch" };
