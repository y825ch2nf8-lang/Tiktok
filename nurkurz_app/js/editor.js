// Eingabe-Blatt: Preis tippen, gescanntes Produkt ergänzen, Artikel bearbeiten
import {S, update, save, addItem, rememberProduct, forgetProduct, knownProducts, tickList, snapshot, restore} from './store.js';
import {$, h, icon, toast, price, stepper, buzz} from './ui.js';
import {tell, worry} from './milk.js';
import {play} from './sound.js';
import {euro, sum} from './money.js';
import {parsePack, baseText} from './model.js';
import {CATS, guessCat, tile, lookup} from './products.js';

const wide = matchMedia('(min-width:820px)');
// D = was gerade eingegeben wird. typed: Preis wurde getippt, last: Preis vom letzten Einkauf, picked: aus den Vorschlägen
const blank = () => ({id: null, cents: 0, typed: true, last: 0, name: '', named: false, q: 1, cat: null, catSet: false, code: null, brand: '', size: '', img: '', amt: null, unit: null, st: null, keep: true, picked: false, saved: 0});
let D = blank(), open = false, more = false, E = {}, qty, scanNext;

const STATUS = {
  loading: 'Produkt wird gesucht …',
  missing: 'Noch unbekannt. Wie heißt es?',
  offline: 'Du bist offline. Name kommt später oder jetzt von dir.',
  error: 'Suche nicht erreichbar. Name bitte selbst eingeben.',
  blocked: 'In dieser Vorschau gibt es keine Online-Suche. Name bitte selbst eingeben.',
  off: 'Online-Suche ist ausgeschaltet. Name bitte selbst eingeben.',
};

export function mountEditor(root, {scan}) {
  scanNext = scan;
  E.cat = h('button.catbtn', {onclick: () => { more = !more; draw(); }});
  E.name = h('input.bare', {id: 'ed-name', maxLength: 60, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'Name (freiwillig)', 'aria-label': 'Name'});
  E.name.oninput = () => { D.name = E.name.value; D.named = !!D.name; if (D.picked) unpick(); if (!D.catSet) D.cat = guessCat(D.name); draw(); };
  E.sub = h('p.ed-sub', {role: 'status'});
  E.close = h('button.round', {'aria-label': 'Eingabe schließen', onclick: () => closeEditor()}, icon('x'));
  // Fokus bleibt beim Tippen im Feld, sonst verschiebt sich das Blatt unter dem Finger
  const stayPut = e => { if (document.activeElement?.matches('#editor input')) e.preventDefault(); };
  E.chips = h('.chips', {onmousedown: stayPut});
  E.price = price(0); E.amount = h('p.amount', {id: 'amount', role: 'status'}, E.price);
  E.hint = h('span.ed-hint');
  qty = stepper({value: 1, name: 'Anzahl', big: true, onchange: d => { D.q = Math.min(99, Math.max(1, D.q + d)); draw(); }});
  E.keys = h('.keys', {}, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map(k => h('button', {textContent: k, 'data-k': k, onclick: () => press(k)})),
    h('button', {'aria-label': 'Letzte Ziffer löschen', 'data-k': 'del', onclick: () => press('del')}, icon('back', 26)));
  E.pack = h('input.bare', {id: 'ed-pack', maxLength: 24, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'z. B. 500 g oder 6 x 1,5 l'});
  E.pack.oninput = () => { D.size = E.pack.value.trim(); Object.assign(D, parsePack(D.size) || {amt: null, unit: null}); draw(); };
  for (const f of [E.name, E.pack]) f.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); f.blur(); } };
  E.cats = h('.cats', {}, Object.entries(CATS).map(([k, c]) => h('button', {'data-cat': k, onclick: () => { D.cat = k; D.catSet = true; more = false; draw(); }}, tile({cat: k}, 44), h('span', {textContent: c[0]}))));
  E.more = h('.ed-more', {}, h('label.packrow', {htmlFor: 'ed-pack'}, h('span', {textContent: 'Packung'}), E.pack), E.cats);
  E.keep = h('input.switch', {type: 'checkbox', role: 'switch', id: 'ed-keep', onchange: () => { D.keep = E.keep.checked; draw(); }});
  E.keepRow = h('label.ed-keep', {htmlFor: 'ed-keep'}, h('span', {textContent: 'Produkt und Preis merken'}), E.keep);
  E.ok = h('button.btn.primary.wide', {id: 'ed-ok', onclick: () => commit()});
  E.next = h('button.btn', {id: 'ed-next', 'aria-label': 'In den Wagen und nächstes Produkt scannen', onclick: () => { if (commit()) scanNext(); }}, icon('scan', 20), 'Nächstes');
  E.del = h('button.btn.danger', {id: 'ed-del', 'aria-label': 'Artikel entfernen', onclick: () => { const id = D.id; closeEditor(); removeItem(id); }}, icon('trash', 20));
  const grip = h('.grip', {'aria-hidden': 'true'});
  root.append(grip, h('.ed-head', {}, E.cat, h('.ed-title', {}, E.name, E.sub), E.close), E.chips, E.keepRow, h('.ed-amount', {}, h('div', {}, E.amount, E.hint), qty), E.keys, E.more, h('.ed-acts', {onmousedown: stayPut}, E.del, E.ok, E.next));
  dragToClose(root, grip);
  wide.addEventListener('change', draw);
  if (S.draft) { D = {...blank(), ...S.draft, st: S.draft.st === 'loading' ? 'error' : S.draft.st}; open = true; }
  draw();
}

function dragToClose(root, grip) {
  let y = 0, dy = 0;
  grip.onpointerdown = e => { y = e.clientY; dy = 0; grip.setPointerCapture(e.pointerId); root.style.transition = 'none'; };
  grip.onpointermove = e => { if (!grip.hasPointerCapture(e.pointerId)) return; dy = Math.max(0, e.clientY - y); root.style.transform = `translateY(${dy}px)`; };
  grip.onpointerup = grip.onpointercancel = () => { root.style.transition = root.style.transform = ''; if (dy > 70) closeEditor(); };
}

// ---- Vorschläge: offene Listenpunkte, dann was oft gekauft wird; beim Tippen passende Produkte
function suggestions() {
  if (D.id !== null || (D.code && !D.picked)) return [];
  const q = D.picked ? '' : D.name.trim().toLowerCase(), used = new Set(S.items.map(i => i.n.toLowerCase())), all = knownProducts(q);
  const list = S.list.filter(l => !l.done && (!q || l.n.toLowerCase().includes(q))).map(l => all.find(p => p.n.toLowerCase() === l.n.toLowerCase()) || {n: l.n});
  const often = all.filter(p => !list.includes(p) && (q || !used.has(p.n.toLowerCase()))).slice(0, 6);
  return [...list, ...often].filter(p => p.n.toLowerCase() !== q || p.c);
}
const FACTS = {code: null, brand: '', size: '', img: '', amt: null, unit: null, last: 0, st: null, picked: false};
function unpick() { Object.assign(D, FACTS); if (!D.typed) { D.cents = 0; D.typed = true; } }
function pick(p) {
  const on = D.name !== p.n || !D.picked;
  unpick();
  if (on) {
    Object.assign(D, {name: p.n, named: true, picked: true, code: p.code || null, brand: p.brand || '', size: p.size || '', img: p.img || '', amt: p.amt || null, unit: p.unit || null, last: p.c || 0});
    if (p.c && !D.cents) Object.assign(D, {cents: p.c, typed: false, st: 'known'});
  } else Object.assign(D, {name: '', named: false});
  if (!D.catSet) D.cat = on ? p.cat || guessCat(p.n) : null;
  E.name.value = D.name; E.name.blur(); draw();
}

// ---- Hinweis unter dem Preis: das Wichtigste zuerst
function hint() {
  if (!D.cents) return ['', ''];
  const old = S.items.find(i => i.id === D.id), after = sum(S.items) - (old ? old.c * old.q : 0) + D.cents * D.q;
  if (S.limit !== null && after > S.limit) return [`Damit ${euro(after - S.limit)} drüber`, 'over'];
  if (D.q > 1) return ['zusammen ' + euro(D.cents * D.q), ''];
  if (D.last && D.typed && D.cents !== D.last && D.cents > D.last * .5) return [`${euro(Math.abs(D.cents - D.last))} ${D.cents > D.last ? 'teurer' : 'günstiger'} als letztes Mal`, ''];
  return [D.st === 'known' && !D.typed ? 'Preis vom letzten Mal' : '', ''];
}

function draw() {
  const root = $('editor'), edit = D.id !== null, shown = open || wide.matches, product = !!D.code && !D.picked;
  root.classList.toggle('open', shown); root.inert = !shown; root.classList.toggle('product', product); root.classList.toggle('more', more);
  document.body.classList.toggle('editing', open && !wide.matches);

  const look = D.img + '|' + D.cat;
  if (E.look !== look) { E.look = look; E.cat.replaceChildren(tile(D), h('span.turn', {}, icon('chevron', 14))); }
  E.cat.setAttribute('aria-label', `Kategorie: ${CATS[D.cat || 'sonst'][0]}. Kategorie und Packung ändern`); E.cat.setAttribute('aria-expanded', more);
  if (document.activeElement !== E.name) E.name.value = D.name;
  if (document.activeElement !== E.pack) E.pack.value = D.size;
  E.name.placeholder = D.code ? 'Produktname' : 'Name (freiwillig)';

  const info = [D.brand, D.size, baseText({c: D.cents, amt: D.amt, unit: D.unit})].filter(Boolean).join(', ');
  E.sub.textContent = STATUS[D.st] && !(D.named && D.st !== 'loading') ? STATUS[D.st] : info || (D.code ? 'Barcode ' + D.code : '');
  E.sub.hidden = !E.sub.textContent; E.sub.classList.toggle('busy', D.st === 'loading');
  E.close.hidden = wide.matches && !edit && !D.code && !D.cents && !D.name;

  const chips = more ? [] : suggestions();
  E.chips.hidden = !chips.length;
  E.chips.replaceChildren(...chips.map(p => h('button.chip', {'aria-pressed': String(D.picked && D.name === p.n), onclick: () => pick(p)}, p.n + ' ', p.c ? h('small.nums', {textContent: euro(p.c)}) : '')));
  E.keepRow.hidden = !product || more; E.keep.checked = D.keep;

  E.price.set(D.cents); E.amount.classList.toggle('zero', !D.cents);
  const [note, tone] = hint(); worry(tone === 'over');
  E.hint.textContent = note; E.hint.hidden = !note; E.hint.classList.toggle('over', tone === 'over');
  qty.set(D.q); E.keys.hidden = more; E.more.hidden = !more;
  E.cats.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === (D.cat || '')));

  const priceless = !edit && !D.cents && (D.code || D.name.trim());
  E.del.hidden = !edit; E.next.hidden = edit || !product;
  E.ok.textContent = edit ? 'Fertig' : priceless ? 'Ohne Preis dazu' : 'In den Wagen';
  E.ok.disabled = E.next.disabled = !edit && !D.cents && !priceless;
  S.draft = open && !edit && (D.cents || D.code || D.name) ? {...D} : null; save();
}

export function press(k) { // wie an der Kasse: 1 2 9 wird 1,29
  if (k === 'del') D.cents = D.typed ? Math.floor(D.cents / 10) : 0;
  else { const v = +(String(D.typed ? D.cents : 0) + k); if (v <= 999999) D.cents = v; }
  D.typed = true; open = true; draw();
}
export const editorOpen = () => open;
export function openEditor(d = {}) { D = {...blank(), ...d}; open = true; more = false; E.name.value = D.name; E.pack.value = D.size; draw(); }
export function closeEditor() { D = blank(); open = more = false; E.name.value = E.pack.value = ''; if ($('editor').contains(document.activeElement)) document.activeElement.blur(); draw(); }
export const editItem = i => openEditor({...i, cents: i.c, typed: false, name: i.n, named: !!i.n, catSet: !!i.cat, keep: !!S.products[i.code]});

// Nach dem Scan: Blatt sofort zeigen, Produktdaten nachladen
export async function scanned(code) {
  const mem = S.products[code], price = {cents: mem?.c || 0, typed: !mem?.c, last: mem?.c || 0};
  if (mem?.n) return openEditor({...mem, ...price, name: mem.n, code, st: 'known'});
  openEditor({code, ...price, st: 'loading'});
  const mine = D, {st, p} = await lookup(code);
  if (D !== mine) return; // inzwischen geschlossen oder anderes Produkt
  D.st = st;
  if (p) { Object.assign(D, {brand: p.brand, size: p.size, img: p.img, amt: p.amt, unit: p.unit}); if (!D.named) D.name = p.n; if (!D.catSet) D.cat = p.cat; }
  draw();
}

function commit() {
  if (E.ok.disabled) return false;
  const {id, name, picked} = D, item = {...D, n: name.trim(), c: D.cents, t: undefined};
  if (D.code && !D.keep) forgetProduct(D.code); else rememberProduct(item, id === null);
  if (id !== null) {
    const {n, c, q, cat, size, amt, unit} = item, i = S.items.find(x => x.id === id);
    closeEditor(); if (i) update(() => Object.assign(i, {n, c, q, cat, size, amt, unit}));
    return true;
  }
  const hit = name && tickList(name), stay = (!D.code || picked) && !wide.matches; // von Hand: Blatt bleibt für den nächsten Preis offen
  buzz(12); play('add');
  if (stay) { D = blank(); more = false; E.name.value = E.pack.value = ''; E.name.blur(); } else closeEditor();
  addItem(item); draw();
  if (hit && S.tab !== 'cart') tell(`${hit.n} ist abgehakt`);
  return true;
}
export function removeItem(id) {
  const i = S.items.find(x => x.id === id); if (!i) return;
  const old = snapshot();
  if (D.id === id) closeEditor();
  update(() => { S.items = S.items.filter(x => x !== i); });
  toast(`${i.n || 'Artikel ' + i.id} entfernt`, () => restore(old));
}
export const refreshEditor = () => draw();
