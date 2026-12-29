// Vergleich: welche Packung ist wirklich günstiger
import {S, subscribe, update, addItem, rememberProduct, tickList, blankPair, snapshot, restore} from './store.js';
import {$, h, icon, price, toast} from './ui.js';
import {play} from './sound.js';
import {euro, num, compare, DIMS, UNITS, dimOf} from './money.js';
import {parsePack} from './model.js';
import {guessCat, lookup} from './products.js';
import {meter} from './meter.js';

const AB = ['A', 'B'];
export function mountCompare({scan}) {
  $('dims').append(...Object.entries(DIMS).map(([d, x]) => h('button', {textContent: x.name, 'data-d': d, onclick: () => update(() => { S.chk.forEach(k => { if (dimOf(k.u) !== d) k.u = x.units[0]; }); })})));
  const cards = AB.map((L, i) => {
    const inp = (f, label, mode) => { const e = h('input.bare', {id: f + i, autocomplete: 'off', inputMode: mode, placeholder: label === 'Preis' ? '0,00' : label === 'Menge' ? '0' : `Produkt ${L}`, 'aria-label': `${label} ${L}`, maxLength: f === 'n' ? 40 : 9}); e.oninput = () => update(() => { S.chk[i][f] = e.value; }); return e; };
    const n = inp('n', 'Name', 'text'), p = inp('p', 'Preis', 'decimal'), m = inp('m', 'Menge', 'decimal'), units = h('.units'), badge = h('span.burst', {'aria-hidden': 'true'}, h('b')), out = h('p.per');
    const bar = meter(), el = h('.pack', {}, h('.pack-top', {}, n, h('button.round.quiet', {'aria-label': `Produkt ${L} scannen`, onclick: () => scan(code => fill(i, code))}, icon('scan', 22))),
      h('label.val', {htmlFor: 'p' + i}, h('span', {textContent: 'Preis'}), h('span.in', {}, p, h('i', {textContent: '€'}))), h('.val', {}, h('label', {htmlFor: 'm' + i, textContent: 'Menge'}), h('span.in', {}, m, units)), bar, out, badge);
    $('packs').append(el);
    return {el, n, p, m, units, out, bar, badge};
  });
  async function fill(i, code) {
    toast('Produkt wird gesucht …'); const {st, p} = await lookup(code);
    if (!p) return toast(st === 'missing' ? 'Produkt unbekannt. Trag die Werte selbst ein.' : 'Suche nicht erreichbar. Trag die Werte selbst ein.');
    update(() => { Object.assign(S.chk[i], {n: [p.brand, p.n].filter(Boolean).join(' ').slice(0, 40)}); if (p.amt) { S.chk[i].m = String(p.amt).replace('.', ','); S.chk[i].u = p.unit; const o = S.chk[1 - i]; if (dimOf(o.u) !== dimOf(p.unit)) o.u = p.unit; } if (p.c) S.chk[i].p = (p.c / 100).toFixed(2).replace('.', ','); });
    toast(`${p.n} eingetragen`);
  }
  $('chk-clear').onclick = () => { const old = snapshot(); update(() => { S.chk = blankPair(S.chk[0].u); }); toast('Felder geleert', () => restore(old)); };
  $('take').onclick = () => {
    const r = compare(S.chk), k = S.chk[r.winner], c = Math.round(num(k.p) * 100), name = k.n.trim() || `Produkt ${AB[r.winner]}`, old = snapshot();
    const size = `${k.m} ${UNITS[k.u].label}`, item = {n: name, c, q: 1, cat: guessCat(name), size, ...parsePack(size), saved: r.saved};
    if (k.n.trim()) { rememberProduct(item); tickList(k.n); }
    play('add'); addItem(item);
    toast(`${name} liegt im Wagen`, () => restore(old));
  };
  subscribe(() => {
    const d = dimOf(S.chk[0].u), r = compare(S.chk), top = Math.max(...r.per.map(x => x || 0));
    $('dims').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === d));
    cards.forEach((c, i) => {
      const k = S.chk[i]; for (const f of ['n', 'p', 'm']) if (document.activeElement !== c[f] || !k[f]) c[f].value = k[f];
      const us = DIMS[d].units;
      c.units.replaceChildren(...(us.length > 1 ? us.map(u => h('button', {textContent: UNITS[u].label, 'data-u': u, 'aria-pressed': String(k.u === u), 'aria-label': `${UNITS[u].label} für ${AB[i]}`, onclick: () => update(() => { k.u = u; })})) : [h('i', {textContent: 'Stück'})]));
      const v = r.per[i]; c.out.replaceChildren(h('b', {}, v === null ? '–' : price(Math.round(v * 100))), h('span', {textContent: DIMS[d].per})); c.out.classList.toggle('none', v === null);
      c.bar.set(v === null || !top ? 0 : v / top); c.el.classList.toggle('win', r.winner === i); if (r.winner === i) c.badge.firstElementChild.textContent = r.percent < 1 ? 'Tipp' : `−${r.percent}\u00a0%`; c.el.classList.toggle('lose', r.winner === 1 - i);
    });
    const w = r.winner, nm = w === null ? '' : S.chk[w].n.trim() || `Produkt ${AB[w]}`;
    $('verdict').textContent = !r.ready ? 'Welche Packung ist wirklich günstiger?' : w === null ? 'Beide kosten gleich viel.' : `${nm} ist ${r.percent < 1 ? 'einen Hauch' : r.percent + '\u00a0%'} günstiger.`;
    $('gain').textContent = !r.ready ? 'Trag bei beiden Preis und Menge ein.' : w === null ? 'Nimm, was dir besser schmeckt.' : r.saved ? `${euro(r.diff)} weniger ${DIMS[d].per}\nDu sparst ${euro(r.saved)} auf ${S.chk[w].m}\u00a0${UNITS[S.chk[w].u].label}.` : 'Der Unterschied liegt unter einem Cent.';
    $('take').hidden = w === null; if (w !== null) $('take').textContent = `${nm.length > 22 ? 'Produkt ' + AB[w] : nm} in den Wagen`;
    $('chk-clear').hidden = !S.chk.some(k => k.n || k.p || k.m);
  });
}
