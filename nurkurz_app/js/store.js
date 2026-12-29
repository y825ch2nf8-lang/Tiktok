// Zustand der App. Liegt nur auf diesem Gerät (localStorage).
import {sum} from './money.js';
const KEY = 'nurkurz.v1';
export const blankPair = (u = 'g') => [{n: '', p: '', m: '', u}, {n: '', p: '', m: '', u}];
export const fresh = () => ({
  v: 2, tab: 'cart', items: [], nr: 1, limit: 2000,
  list: [{id: 1, n: 'Milch', done: false}], ln: 2,
  chk: blankPair(), draft: null,
  history: [], products: {}, theme: 'auto', online: true,
});

// Übernimmt Daten der ersten Version (ein einzelnes Ziel statt einer Liste)
export function migrate(d) {
  if (!d || !Array.isArray(d.items)) return fresh();
  if (d.v === 2) { // nur übernehmen, was die richtige Form hat
    const s = fresh(), kind = x => Array.isArray(x) ? 'array' : typeof x;
    for (const k in s) if (kind(d[k]) === kind(s[k]) && d[k] !== null || (k === 'limit' && d[k] === null) || (k === 'draft' && d[k] && kind(d[k]) === 'object')) s[k] = d[k];
    if (!['cart', 'list', 'compare', 'history'].includes(s.tab)) s.tab = 'cart';
    if (!['auto', 'light', 'dark'].includes(s.theme)) s.theme = 'auto';
    if (s.chk.length !== 2) s.chk = blankPair();
    return s;
  }
  const s = fresh(), goal = (d.goal ?? '').trim();
  return {...s, items: d.items, nr: d.nr ?? d.items.length + 1, limit: d.limit === undefined ? s.limit : d.limit,
    tab: d.tab === 'check' ? 'compare' : 'cart', list: goal ? [{id: 1, n: goal, done: !!d.got}] : [],
    chk: Array.isArray(d.chk) ? d.chk.map(k => ({n: '', ...k})) : s.chk};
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

export function addItem(item) {
  const same = item.code && S.items.find(i => i.code === item.code && i.c === item.c);
  if (same) { update(() => { same.q = Math.min(99, same.q + item.q); }); return same.id; }
  const id = S.nr;
  update(() => { S.nr++; S.items.unshift({id, ...item}); });
  return id;
}
export function rememberProduct(code, p) {
  S.products[code] = {...p, t: Date.now()};
  const all = Object.entries(S.products);
  if (all.length > 500) all.sort((a, b) => a[1].t - b[1].t).slice(0, all.length - 500).forEach(([k]) => delete S.products[k]);
}
export function finishShopping() {
  update(() => {
    S.history.unshift({id: Date.now(), t: Date.now(), items: S.items, limit: S.limit, total: sum(S.items), missed: S.list.filter(l => !l.done).map(l => l.n)});
    S.history.length = Math.min(S.history.length, 200);
    Object.assign(S, {items: [], nr: 1, draft: null, list: S.list.filter(l => !l.done)});
  });
}
// Hakt einen offenen Listeneintrag ab, wenn der Produktname ihn als ganzes Wort enthält
export function tickList(name) {
  const n = name.toLowerCase(), L = 'a-zäöüß0-9';
  const hit = S.list.find(l => !l.done && l.n.trim() && new RegExp(`(^|[^${L}])${l.n.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^${L}])`).test(n));
  if (hit) hit.done = true;
  return hit;
}
