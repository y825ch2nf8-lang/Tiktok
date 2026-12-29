// Wagen: Summe, Budget, Produktliste, Einkauf beenden
import {S, subscribe, update, addItem, clearCart, finishShopping, rememberProduct, tickList, knownProducts, snapshot, restore} from './store.js';
import {$, h, icon, ticker, price, toast, sheet, stepper, swipe, buzz} from './ui.js';
import {milk, minutes, tell} from './milk.js';
import {play} from './sound.js';
import {euro, short, num, sum, pieces, savings, plural, budget, percent} from './money.js';
import {productsSheet} from './screen-products.js';
import {tile} from './products.js';
import {meter} from './meter.js';
import {editItem, removeItem, openEditor, closeEditor, editorOpen} from './editor.js';

const rows = new Map(); let was = null, first = true;
export const itemName = i => i.n || 'Artikel ' + i.id;

export function mountCart({scan, settings}) {
  const total = ticker($('total')), bar = meter(), v = $('view-cart'); $('limit').prepend(bar);
  $('hero').onclick = e => { if (editorOpen() && !e.target.closest('button')) closeEditor(); };
  $('limit').onclick = limitSheet; $('gear').onclick = settings; $('gear').append(icon('gear'));
  $('scan').prepend(icon('scan', 22)); $('type').prepend(icon('plus', 22));
  $('scan').onclick = scan; $('type').onclick = () => openEditor(); $('done').onclick = finishSheet;
  $('clear').append(icon('trash', 20)); $('clear').onclick = () => { const old = snapshot(); closeEditor(); clearCart(); toast('Wagen geleert', () => restore(old)); };
  document.querySelectorAll('.all-products').forEach(b => { b.onclick = productsSheet; });
  $('empty-icon').append(...['obst', 'haushalt', 'snacks'].map(cat => tile({cat}, 64)));

  subscribe(() => {
    const t = sum(S.items), b = budget(t, S.limit);
    total(t);
    v.dataset.budget = b.state; bar.set(b.used); bar.classList.toggle('off', b.state === 'none');
    $('left').textContent = b.state === 'none' ? 'Kein Limit gesetzt' : b.state === 'over' ? euro(-b.left) + ' drüber' : b.state === 'full' ? 'Limit genau erreicht' : 'Noch ' + euro(b.left);
    $('lim').textContent = b.state === 'none' ? 'Limit setzen' : `${percent(b)}\u00a0% von ${short(S.limit)}`;
    $('limit').setAttribute('aria-label', `${$('left').textContent}, ${$('lim').textContent}. Budget ändern`);
    if (was && was !== 'over' && b.state === 'over') buzz([70, 60, 140]);
    was = b.state;

    const n = pieces(S.items), save = savings(S.items);
    $('count').textContent = plural(n); $('listhead').hidden = $('list').hidden = !n;
    $('saved').hidden = !save; $('saved').textContent = `Durch Vergleichen ${euro(save)} gespart`;
    // Was der Summe fehlt, steht direkt dabei; sonst der Stand der Liste
    const open = S.items.filter(i => !i.c).length, done = S.list.filter(l => l.done).length;
    $('state').textContent = open ? `${open} noch ohne Preis` : S.list.length ? `Liste: ${done} von ${S.list.length}` : ''; $('state').hidden = !$('state').textContent; $('state').classList.toggle('warn', open > 0);
    drawAgain(!n);
    drawRows();
  });
}

// Leerer Wagen: was oft gekauft wird, mit einem Tipp wieder hinein
function drawAgain(empty) {
  const top = empty ? knownProducts().slice(0, 5) : [], known = Object.keys(S.products).length > 0;
  $('again').hidden = !top.length; $('empty').hidden = !empty || top.length > 0; $('more-products').hidden = empty || !known;
  $('again-list').replaceChildren(...top.map(p => productRow(p)));
}
export function productRow(p) {
  const inCart = pieces(S.items.filter(i => (p.code ? i.code === p.code : i.n.toLowerCase() === p.n.toLowerCase())));
  const facts = [p.brand, p.size].filter(Boolean).join(', ');
  const add = () => { rememberProduct(p); const hit = tickList(p.n); buzz(12); play('add'); addItem({...p, q: 1, t: undefined}); if (hit && S.tab !== 'cart') tell(`${hit.n} ist abgehakt`); };
  return h('li', {}, h('button.row-main', {'aria-label': `${p.n} in den Wagen`, onclick: add}, h('span.pic', {}, tile(p)), h('span.txt', {}, h('strong', {textContent: p.n}), facts ? h('small', {textContent: facts}) : ''), p.c ? h('span.shelf', {}, price(p.c)) : ''),
    h('button.round.plus' + (inCart ? '.has' : ''), {tabIndex: -1, 'aria-hidden': 'true', onclick: add}, inCart ? h('b.nums', {textContent: inCart}) : icon('plus', 20)));
}

function row(i) {
  const pic = h('span.pic'), name = h('strong'), sub = h('small'), cost = h('b.cost'), step = stepper({value: i.q, name: itemName(i), removable: true, onchange: d => {
    const x = S.items.find(y => y.id === i.id); if (!x) return; if (d < 0 && x.q === 1) return removeItem(x.id); update(() => { x.q = Math.min(99, x.q + d); });
  }});
  const main = h('button.row-main', {onclick: () => editItem(S.items.find(y => y.id === i.id))}, pic, h('span.txt', {}, name, sub));
  const inner = h('.row', {}, main, h('.right', {}, cost, step)), li = h('li', {}, h('.bin', {'aria-hidden': 'true'}, icon('trash')), inner);
  swipe(li, inner, () => removeItem(i.id));
  let key = '';
  li.set = x => {
    const nm = itemName(x), k = [x.img, x.cat].join(); if (k !== key) { key = k; pic.replaceChildren(tile(x)); }
    name.textContent = nm; sub.textContent = [x.brand, x.size].filter(Boolean).join(', ') || (x.q > 1 && x.c ? 'je ' + euro(x.c) : ''); if (x.q > 1 && x.c && (x.brand || x.size)) sub.textContent = 'je ' + euro(x.c) + ', ' + sub.textContent;
    sub.hidden = !sub.textContent; cost.replaceChildren(x.c ? price(x.c * x.q) : 'Preis fehlt'); cost.classList.toggle('none', !x.c);
    main.setAttribute('aria-label', `${nm} bearbeiten`); step.set(x.q, nm);
  };
  return li;
}
function drawRows() {
  const box = $('list'), ids = new Set(S.items.map(i => i.id));
  for (const [id, li] of rows) if (!ids.has(id)) { rows.delete(id); li.remove(); }
  let fresh = false;
  S.items.forEach((i, at) => {
    let li = rows.get(i.id);
    if (!li) { li = row(i); rows.set(i.id, li); if (!first) { li.classList.add('new'); fresh = true; } }
    li.set(i); if (box.children[at] !== li) box.insertBefore(li, box.children[at] || null);
  });
  if (fresh) $('scroll').scrollTo({top: 0, behavior: 'smooth'});
  first = false;
}

export function limitSheet() {
  sheet('Wie viel darf es kosten?', close => {
    const set = v => { update(() => { S.limit = v; }); close(); };
    const own = h('input.field', {id: 'own', inputMode: 'decimal', autocomplete: 'off', placeholder: 'Eigener Betrag in Euro', 'aria-label': 'Eigenes Limit in Euro', enterKeyHint: 'done'});
    const ok = h('button.btn.primary', {type: 'submit', textContent: 'Limit setzen'}); ok.type = 'submit';
    const form = h('form.stack', {}, own, ok); form.onsubmit = e => { e.preventDefault(); const v = num(own.value); if (v > 0 && v < 100000) set(Math.round(v * 100)); else own.focus(); };
    return [h('.presets', {}, [10, 20, 30, 50, 75, 100].map(v => h('button.btn', {textContent: short(v * 100), 'data-v': v, 'aria-pressed': String(S.limit === v * 100), onclick: () => set(v * 100)}))), form, h('button.btn.text', {id: 'nolimit', textContent: 'Ohne Limit einkaufen', onclick: () => set(null)})];
  });
}

// ---- Bon am Ende, mit der Pointe aus dem Video
const the = n => n.toLowerCase() === 'milch' ? 'die Milch' : n;
const join = l => l.length < 3 ? l.join(' und ') : `${l[0]}, ${l[1]} und ${l.length - 2} weitere${l.length === 3 ? 'r Punkt' : ''}`;
export function punch(list) {
  const all = list.map(l => l.n.trim()).filter(Boolean), miss = list.filter(l => !l.done).map(l => l.n.trim()).filter(Boolean);
  return {title: !all.length ? 'Nur kurz was geholt.' : all.length < 3 ? `Nur kurz ${all.join(' und ')}.` : `Nur kurz ${all.length} Sachen.`,
    line: !all.length ? '' : miss.length ? `Und ${miss.length === 1 ? the(miss[0]) : join(miss)}? Vergessen.` : all.length === 1 ? `Und ${the(all[0])}? Liegt im Wagen.` : 'Alles von der Liste ist dabei.', forgot: miss.length > 0};
}
function finishSheet() {
  closeEditor(); const t = sum(S.items), b = budget(t, S.limit), p = punch(S.list), save = savings(S.items), open = S.items.filter(i => !i.c).length;
  const fact = (a, c, cls = '') => h('.fact' + cls, {}, h('span', {textContent: a}), h('b.nums', {textContent: c}));
  const long = minutes(); play('receipt');
  sheet('Dein Einkauf', close => [
    h('.printer', {}, milk(p.forgot ? 'miffed' : b.state === 'over' ? 'over' : 'joy'), h('.slot'), h('.feed', {}, h('.bon.torn', {}, h('h3', {id: 'fin', textContent: p.title}), h('p.fin-sum', {id: 'fin-sum', style: `--len:${euro(t).length - 5}`}, price(t)), p.line ? h('p.punch' + (p.forgot ? '.bad' : ''), {id: 'punch', textContent: p.line}) : '',
      h('.facts', {}, fact('Im Wagen', plural(pieces(S.items))), long > 1 ? fact('Seit dem ersten Teil', `${long} Minuten`) : '', b.state === 'none' ? '' : fact(b.state === 'over' ? 'Über dem Limit' : 'Unter dem Limit', euro(Math.abs(b.left)), b.state === 'over' ? '.bad' : ''), save ? fact('Durch Vergleichen gespart', euro(save), '.good') : '', open ? fact('Noch ohne Preis', plural(open)) : '')))),
    h('button.btn.primary', {id: 'save', textContent: 'Einkauf speichern', onclick: async () => { const old = snapshot(); await close(); finishShopping(); navigator.storage?.persist?.().catch(() => {}); toast('Einkauf gespeichert', () => restore(old)); }}),
    h('button.btn.text', {id: 'back', textContent: 'Weiter einkaufen', onclick: close})]);
}
