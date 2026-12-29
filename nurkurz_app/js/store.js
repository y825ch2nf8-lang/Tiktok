// Zustand der App. Liegt nur auf diesem Gerät (localStorage).
import {sum} from './money.js';
import {makeItem, makeProduct, keyOf} from './model.js';

const KEY = 'nurkurz.v1';
const MAX_PRODUCTS = 500, MAX_TRIPS = 200;
export const blankPair = (u = 'g') => [{n: '', p: '', m: '', u}, {n: '', p: '', m: '', u}];
export const fresh = () => ({
  v: 2, tab: 'cart', items: [], nr: 1, limit: 2000,
  list: [{id: 1, n: 'Milch', done: false}], ln: 2,
  chk: blankPair(), draft: null,
  history: [], products: {}, mem: 1, theme: 'auto', online: true, sound: true, said: [],
});

const kind = x => (Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x);
const numbered = items => items.filter(i => i && typeof i === 'object').map((i, k) => ({id: i.id ?? -k - 1, ...makeItem(i)}));

// Übernimmt ältere Daten und nur, was die richtige Form hat
export function migrate(d) {
  const s = fresh();
  if (!d || !Array.isArray(d.items)) return s;
  if (d.v !== 2) { // erste Version: ein einzelnes Ziel statt einer Liste
    const goal = (d.goal ?? '').trim();
    return {...s, items: numbered(d.items), nr: d.nr ?? d.items.length + 1, limit: d.limit === undefined ? s.limit : d.limit,
      tab: d.tab === 'check' ? 'compare' : 'cart', list: goal ? [{id: 1, n: goal, done: !!d.got}] : [],
      chk: Array.isArray(d.chk) ? d.chk.map(k => ({n: '', ...k})) : s.chk};
  }
  for (const k in s) if (kind(d[k]) === kind(s[k])) s[k] = d[k];
  if (d.limit === null) s.limit = null;
  if (kind(d.draft) === 'object') s.draft = d.draft;
  if (!['cart', 'list', 'compare', 'history'].includes(s.tab)) s.tab = 'cart';
  if (!['auto', 'light', 'dark'].includes(s.theme)) s.theme = 'auto';
  if (s.chk.length !== 2) s.chk = blankPair();
  s.items = numbered(s.items);
  if (d.mem !== 1) [...s.history].reverse().forEach(e => e.items?.forEach(i => { // Gedächtnis einmalig aus dem Verlauf füllen
    if (i.n && i.c) { const p = {code: null, ...i}, key = keyOf(p); s.products[key] = makeProduct(p, s.products[key], e.t); }
  }));
  return s;
}

export let S = fresh();
const subs = new Set();
export const subscribe = fn => { subs.add(fn); };
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* Speicher voll oder gesperrt: App läuft weiter */ } }
export function update(fn) { fn?.(S); save(); subs.forEach(f => f(S)); }
export function boot(data) {
  let d = data;
  if (!d) try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* beschädigt: frisch starten */ }
  S = migrate(d); update();
}
export const snapshot = () => JSON.stringify(S);
export const restore = json => { S = JSON.parse(json); update(); };

// ---- Wagen
export function addItem(data) {
  const item = makeItem(data);
  const same = S.items.find(i => i.c === item.c && (item.code ? i.code === item.code : item.n && !i.code && i.n.toLowerCase() === item.n.toLowerCase()));
  if (same) { update(() => { same.q = Math.min(99, same.q + item.q); }); return same.id; }
  const id = S.nr;
  update(() => { S.nr++; S.items.unshift({id, ...item}); });
  return id;
}
export const clearCart = () => update(() => Object.assign(S, {items: [], nr: 1, draft: null, said: []}));
export function finishShopping() {
  update(() => {
    S.history.unshift({id: Date.now(), t: Date.now(), items: S.items, limit: S.limit, total: sum(S.items), missed: S.list.filter(l => !l.done).map(l => l.n)});
    S.history.length = Math.min(S.history.length, MAX_TRIPS);
    Object.assign(S, {items: [], nr: 1, draft: null, said: [], list: S.list.filter(l => !l.done)});
  });
}

// ---- Gedächtnis für wiederkehrende Produkte
export function rememberProduct(d, bought = true) {
  if (!d.code && !(d.n?.trim() && d.c)) return; // ohne Name oder Preis gibt es nichts zu merken
  const key = keyOf(d);
  S.products[key] = makeProduct(d, S.products[key], Date.now(), bought);
  const all = Object.entries(S.products);
  if (all.length > MAX_PRODUCTS) all.sort((a, b) => a[1].t - b[1].t).slice(0, all.length - MAX_PRODUCTS).forEach(([k]) => delete S.products[k]);
}
export const forgetProduct = key => { delete S.products[key]; };
// Häufigste zuerst, bei Gleichstand das zuletzt gekaufte. Gleiche Namen nur einmal.
export function knownProducts(search = '') {
  const q = search.trim().toLowerCase(), seen = new Set();
  const hits = Object.entries(S.products).map(([key, p]) => ({key, ...p})).filter(p => p.n && (!q || `${p.brand} ${p.n}`.toLowerCase().includes(q)));
  const first = p => (q && p.n.toLowerCase().startsWith(q) ? 1 : 0);
  return hits.sort((a, b) => first(b) - first(a) || b.uses - a.uses || b.t - a.t).filter(p => { const k = `${p.brand} ${p.n}`.toLowerCase(); return !seen.has(k) && seen.add(k); });
}

// ---- Liste: hakt einen offenen Eintrag ab, wenn der Produktname ihn als ganzes Wort enthält
export function tickList(name) {
  const n = name.toLowerCase(), L = 'a-zäöüß0-9';
  const hit = S.list.find(l => !l.done && l.n.trim() && new RegExp(`(^|[^${L}])${l.n.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^${L}])`).test(n));
  if (hit) hit.done = true;
  return hit;
}
