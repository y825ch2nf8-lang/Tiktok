// Deine Produkte: alles Gemerkte ansehen, suchen, in den Wagen legen, einzeln löschen
import {S, subscribe, knownProducts, forgetProduct, update, snapshot, restore} from './store.js';
import {h, icon, sheet, toast} from './ui.js';
import {productRow} from './screen-cart.js';

let redraw = null;
subscribe(() => redraw?.());

export function productsSheet() {
  let editing = false;
  sheet('Deine Produkte', close => {
    const find = h('input.field', {id: 'prod-find', type: 'search', autocomplete: 'off', placeholder: 'Suchen', 'aria-label': 'Produkte suchen', enterKeyHint: 'search'});
    const list = h('ul.products', {id: 'prod-list'}), none = h('p.note'), edit = h('button.btn.text', {id: 'prod-edit'});
    const wipe = h('button.btn.text.danger', {id: 'prod-wipe', textContent: 'Alle vergessen', onclick: () => { const old = snapshot(); editing = false; update(() => { S.products = {}; }); toast('Alle Produkte vergessen', () => restore(old)); }});
    const draw = () => {
      const hits = knownProducts(find.value).slice(0, 100);
      list.replaceChildren(...hits.map(p => {
        const li = productRow(p);
        if (editing) li.lastElementChild.replaceWith(h('button.round.plus.bin-it', {'aria-label': `${p.n} vergessen`, onclick: () => { const old = snapshot(); update(() => forgetProduct(p.key)); toast(`${p.n} vergessen`, () => restore(old)); }}, icon('trash', 20)));
        return li;
      }));
      none.hidden = hits.length > 0; none.textContent = find.value ? 'Nichts gefunden.' : 'Noch keine Produkte. Was du mit Namen und Preis einträgst oder scannst, merkt sich die App hier.';
      find.hidden = !Object.keys(S.products).length; edit.hidden = !hits.length; edit.textContent = editing ? 'Fertig' : 'Produkte löschen'; wipe.hidden = !editing || !hits.length;
    };
    find.oninput = draw; edit.onclick = () => { editing = !editing; draw(); };
    redraw = draw; queueMicrotask(draw);
    return [find, list, none, h('.pair', {}, wipe, edit), h('button.btn.primary', {textContent: 'Zum Wagen', onclick: async () => { await close(); update(() => { S.tab = 'cart'; }); }})];
  }, () => { redraw = null; });
}
