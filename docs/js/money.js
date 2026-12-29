// Reine Rechenlogik, ohne Oberfläche. Alle Geldbeträge in Cent.
const NB = '\u00a0';
export const euro = c => (c / 100).toLocaleString('de-DE', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + NB + '€';
export const short = c => c % 100 ? euro(c) : (c / 100).toLocaleString('de-DE') + NB + '€';

// versteht 1,29 / 1.29 / 1.000 / 1.000,50
export function num(s) {
  s = String(s ?? '').replace(/[€\s\u00a0]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? +s : NaN;
}

export const sum = items => items.reduce((a, i) => a + i.c * i.q, 0);
export const pieces = items => items.reduce((a, i) => a + i.q, 0);
export const savings = items => items.reduce((a, i) => a + (i.saved || 0) * i.q, 0);
export const plural = n => n === 1 ? '1 Teil' : n + ' Teile';

// Budgetstatus: none, safe, near (ab 80 %), full (genau erreicht), over
export function budget(total, limit) {
  if (limit === null) return {state: 'none', used: 0, left: null};
  const left = limit - total;
  return {state: left < 0 ? 'over' : left === 0 ? 'full' : total >= limit * .8 ? 'near' : 'safe', used: total / limit, left};
}
// Ganze Prozent, die nie lügen: 99 % solange noch etwas übrig ist, mindestens 101 % darüber
export const percent = ({state, used}) => state === 'none' ? null : state === 'over' ? Math.max(101, Math.round(used * 100)) : Math.floor(used * 100 + 1e-9);

// Grundpreis
export const DIMS = {
  w: {name: 'Gewicht', units: ['g', 'kg'], per: 'pro Kilo'},
  v: {name: 'Volumen', units: ['ml', 'l'], per: 'pro Liter'},
  n: {name: 'Stück', units: ['st'], per: 'pro Stück'},
};
export const UNITS = {g: {f: .001, label: 'g'}, kg: {f: 1, label: 'kg'}, ml: {f: .001, label: 'ml'}, l: {f: 1, label: 'l'}, st: {f: 1, label: 'Stück'}};
export const dimOf = u => Object.keys(DIMS).find(d => DIMS[d].units.includes(u)) || 'w';
export function unitPrice({p, m, u}) { // Euro pro Kilo, Liter oder Stück
  const price = num(p), amount = num(m) * UNITS[u].f;
  return price > 0 && amount > 0 ? price / amount : null;
}
export function compare(pair) {
  const per = pair.map(unitPrice), [a, b] = per;
  if (a === null || b === null) return {per, ready: false, winner: null};
  if (Math.abs(a - b) < 1e-9 * Math.max(a, b)) return {per, ready: true, winner: null};
  const winner = a < b ? 0 : 1, w = pair[winner], lo = per[winner], hi = per[1 - winner];
  return {per, ready: true, winner, percent: Math.round((1 - lo / hi) * 100), diff: Math.round((hi - lo) * 100), saved: Math.round((hi - lo) * num(w.m) * UNITS[w.u].f * 100)};
}

// Barcodes: EAN-13, EAN-8, UPC-A, UPC-E
export function checkDigit(code) {
  if (!/^\d{8}$|^\d{12,13}$/.test(code)) return false;
  const d = [...code].map(Number), last = d.pop();
  return (10 - d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0) % 10) % 10 === last;
}
export function expandUpcE(c) { // 8 Stellen mit Prüfziffer -> 12 Stellen
  if (!/^[01]\d{7}$/.test(c)) return null;
  const [n, a, b, x, d, e, f, k] = c;
  const body = f <= '2' ? a + b + f + '0000' + x + d + e : f === '3' ? a + b + x + '00000' + d + e : f === '4' ? a + b + x + d + '00000' + e : a + b + x + d + e + '0000' + f;
  const full = n + body + k;
  return checkDigit(full) ? full : null;
}
// Einheitliche Form (EAN-8 oder 13 Stellen), null wenn ungültig
export function normalizeCode(raw, format = '') {
  const c = String(raw ?? '').replace(/\D/g, '');
  if (/upc.?e/i.test(format)) { const e = c.length === 8 ? expandUpcE(c) : c; return e && checkDigit(e) ? e.padStart(13, '0') : null; }
  if (c.length === 8) { if (checkDigit(c)) return c; const e = expandUpcE(c); return e ? '0' + e : null; }
  return checkDigit(c) ? c.padStart(13, '0') : null;
}
