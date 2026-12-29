// Datenmodell: ein Artikel im Wagen und ein gemerktes Produkt. Ohne Oberfläche.
import {num, euro} from './money.js';

/**
 * @typedef {object} Item     Artikel im Wagen
 * @property {string} n       Name (leer erlaubt)
 * @property {string|null} code  Barcode
 * @property {string} brand   Marke
 * @property {string} img     Bildadresse
 * @property {string|null} cat   Kategorie
 * @property {number} c       Preis je Packung in Cent, 0 = noch offen
 * @property {number} q       Anzahl, 1 bis 99
 * @property {string} size    Packung als Text, z. B. „500 g“
 * @property {number|null} amt   Packungsinhalt in g, ml oder Stück
 * @property {'g'|'ml'|'st'|null} unit  Einheit dazu
 * @property {number} saved   Ersparnis aus dem Vergleich je Packung, in Cent
 * @property {number} t       Hinzugefügt am (Zeitstempel)
 */
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const cents = v => (Number.isFinite(v) && v > 0 ? Math.min(Math.round(v), 9999999) : 0);
const pack = d => (d.amt > 0 && Number.isFinite(d.amt) && ['g', 'ml', 'st'].includes(d.unit) ? {amt: d.amt, unit: d.unit} : {amt: null, unit: null});
const facts = d => ({n: text(d.n, 60), code: /^\d{8,13}$/.test(d.code) ? d.code : null, brand: text(d.brand, 60), size: text(d.size, 24), img: text(d.img, 300), cat: d.cat || null, ...pack(d), c: cents(d.c)});

export const makeItem = d => ({...facts(d), q: Math.min(99, Math.max(1, Math.round(d.q) || 1)), saved: cents(d.saved), t: d.t || Date.now()});

/** Gemerktes Produkt: wie ein Artikel, dazu Häufigkeit, voriger Preis, angelegt (t0) und zuletzt benutzt (t) */
export function makeProduct(d, old = null, now = Date.now(), bought = true) {
  const p = facts(d);
  const last = old?.c || 0;
  return {...p, c: p.c || last, prev: p.c && last && p.c !== last ? last : old?.prev || 0, uses: (old?.uses ?? 0) + (bought ? 1 : 0), t0: old?.t0 || old?.t || now, t: now};
}
// Mit Barcode ist die Nummer der Schlüssel, sonst der Name
export const keyOf = d => d.code || 'n:' + d.n.trim().toLowerCase();

const PACK_UNITS = {g: ['g', 1], gr: ['g', 1], gramm: ['g', 1], kg: ['g', 1000], kilo: ['g', 1000], ml: ['ml', 1], cl: ['ml', 10], l: ['ml', 1000], liter: ['ml', 1000], st: ['st', 1], stk: ['st', 1], stück: ['st', 1], stueck: ['st', 1], rollen: ['st', 1], er: ['st', 1]};
// „500 g“, „1,5 l“, „6 x 0,33 l“, „10 Stück“ -> Inhalt in g, ml oder Stück
export function parsePack(s) {
  const m = String(s ?? '').toLowerCase().match(/^\s*(?:(\d{1,3})\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*([a-zäöü]+)\.?\s*$/);
  const u = m && PACK_UNITS[m[3]];
  const amt = u ? Math.round((m[1] ? +m[1] : 1) * num(m[2]) * u[1] * 100) / 100 : 0;
  return amt > 0 ? {amt, unit: u[0]} : null;
}
// Grundpreis in Cent je Kilo, Liter oder Stück
export function basePrice({c, amt, unit}) {
  if (!(c > 0 && amt > 0) || (unit === 'st' && amt === 1)) return null;
  return {cents: Math.round((c / amt) * (unit === 'st' ? 1 : 1000)), per: {g: '1 kg', ml: '1 l', st: '1 Stück'}[unit]};
}
export const baseText = d => { const b = basePrice(d); return b ? `${b.per} = ${euro(b.cents)}`.replace(/ /g, '\u00a0') : ''; };
