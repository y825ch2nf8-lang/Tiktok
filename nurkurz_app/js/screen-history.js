// Verlauf: gespeicherte Einkäufe nach Monat
import {S, subscribe, update, snapshot, restore} from './store.js';
import {$, h, icon, toast, sheet} from './ui.js';
import {euro, pieces, plural} from './money.js';
import {itemName} from './screen-cart.js';
import {meter} from './meter.js';

const day = t => new Date(t).toLocaleDateString('de-DE', {weekday: 'short', day: 'numeric', month: 'long'}), time = t => new Date(t).toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'});
export function mountHistory() {
  subscribe(() => {
    $('hist-empty').hidden = S.history.length > 0;
    const months = new Map(); S.history.forEach(e => { const d = new Date(e.t), k = d.getFullYear() * 12 + d.getMonth(); months.set(k, [...(months.get(k) || []), e]); });
    $('hist').replaceChildren(...[...months.values()].map(l => h('section', {}, h('.month', {}, h('h2', {textContent: new Date(l[0].t).toLocaleDateString('de-DE', {month: 'long', year: 'numeric'})}), h('p', {}, h('b.nums', {textContent: euro(l.reduce((a, e) => a + e.total, 0))}), ` in ${l.length === 1 ? 'einem Einkauf' : l.length + ' Einkäufen'}`)),
      h('ul', {}, l.map(e => { const m = meter(), over = e.limit !== null && e.total > e.limit; m.set(e.limit ? e.total / e.limit : 0); m.classList.toggle('off', e.limit === null);
        return h('li', {}, h('button.trip' + (over ? '.over' : ''), {onclick: () => detail(e)}, h('span.txt', {}, h('strong', {textContent: day(e.t)}), h('small', {textContent: `${plural(pieces(e.items))}, ${time(e.t)} Uhr`})), m, h('b.nums', {textContent: euro(e.total)}))); })))));
  });
}
function detail(e) {
  sheet(day(e.t), close => [
    h('ul.receipt', {}, [...e.items].reverse().map(i => h('li', {}, h('span', {textContent: (i.q > 1 ? i.q + '\u00a0× ' : '') + itemName(i)}), h('b.nums', {textContent: i.c ? euro(i.c * i.q) : 'ohne Preis'}))), h('li.end', {}, h('span', {textContent: 'Summe'}), h('b.nums', {textContent: euro(e.total)}))),
    e.missed?.length ? h('p.note', {textContent: `Vergessen: ${e.missed.join(', ')}`}) : '',
    h('button.btn.primary', {onclick: async () => { const names = e.items.map(i => i.n).filter(Boolean); await close(); update(() => { names.forEach(n => { if (!S.list.some(l => l.n.toLowerCase() === n.toLowerCase())) S.list.push({id: S.ln++, n, done: false}); }); S.tab = 'list'; }); toast('Auf die Liste gesetzt'); }, disabled: !e.items.some(i => i.n)}, icon('repeat', 20), 'Wieder auf die Liste'),
    h('button.btn.text.danger', {textContent: 'Einkauf löschen', onclick: async () => { const old = snapshot(); await close(); update(() => { S.history = S.history.filter(x => x.id !== e.id); }); toast('Einkauf gelöscht', () => restore(old)); }})]);
}
