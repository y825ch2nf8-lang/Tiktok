// Eingabe-Blatt: Preis tippen, Produkt aus dem Scanner ergänzen, Artikel bearbeiten
import {S, update, save, addItem, rememberProduct, tickList, snapshot, restore} from './store.js';
import {$, h, icon, toast, stepper, buzz} from './ui.js';
import {euro} from './money.js';
import {CATS, guessCat, tile, lookup} from './products.js';

const wide = matchMedia('(min-width:820px)');
const blank = () => ({id: null, cents: 0, typed: true, name: '', named: false, q: 1, cat: null, catSet: false, code: null, brand: '', size: '', img: '', amt: null, unit: null, st: null, keep: true, saved: 0});
let D = blank(), open = false, pickCat = false, E = {}, qty;

const STATUS = {
  loading: 'Produkt wird gesucht …',
  missing: 'Noch unbekannt. Wie heißt es?',
  offline: 'Du bist offline. Name bitte selbst eingeben.',
  error: 'Suche nicht erreichbar. Name bitte selbst eingeben.',
  blocked: 'In dieser Vorschau gibt es keine Online-Suche. Name bitte selbst eingeben.',
  off: 'Online-Suche ist ausgeschaltet. Name bitte selbst eingeben.',
};

export function mountEditor(root) {
  E.cat = h('button.catbtn', {onclick: () => { pickCat = !pickCat; draw(); }});
  E.name = h('input.bare', {id: 'ed-name', maxLength: 60, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'Name (freiwillig)', 'aria-label': 'Name'});
  E.name.oninput = () => { D.name = E.name.value; D.named = true; if (!D.catSet) D.cat = guessCat(D.name); draw(); };
  E.name.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); E.name.blur(); } };
  E.sub = h('p.ed-sub', {role: 'status'});
  E.close = h('button.round', {'aria-label': 'Eingabe schließen', onclick: () => closeEditor()}, icon('x'));
  E.chips = h('.chips');
  E.amount = h('p.amount', {id: 'amount', role: 'status', 'aria-label': 'Preis'}); E.hint = h('span.ed-hint');
  qty = stepper({value: 1, name: 'Anzahl', big: true, onchange: d => { D.q = Math.min(99, Math.max(1, D.q + d)); draw(); }});
  E.keys = h('.keys', {}, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map(k => h('button', {textContent: k, 'data-k': k, onclick: () => press(k)})), h('button', {'aria-label': 'Letzte Ziffer löschen', 'data-k': 'del', onclick: () => press('del')}, icon('back', 26)));
  E.cats = h('.cats', {}, Object.entries(CATS).map(([k, c]) => h('button', {'data-cat': k, onclick: () => { D.cat = k; D.catSet = true; pickCat = false; draw(); }}, tile({cat: k}, 44), h('span', {textContent: c[0]}))));
  E.keep = h('input.switch', {type: 'checkbox', role: 'switch', id: 'ed-keep', onchange: () => { D.keep = E.keep.checked; draw(); }});
  E.keepRow = h('label.ed-keep', {htmlFor: 'ed-keep'}, h('span', {textContent: 'Produkt und Preis merken'}), E.keep);
  E.ok = h('button.btn.primary.wide', {id: 'ed-ok', onclick: commit});
  E.del = h('button.btn.danger', {id: 'ed-del', 'aria-label': 'Artikel entfernen', onclick: () => { const id = D.id; closeEditor(); removeItem(id); }}, icon('trash', 20));
  const grip = h('.grip', {'aria-hidden': 'true'});
  root.append(grip, h('.ed-head', {}, E.cat, h('.ed-title', {}, E.name, E.sub), E.close), E.chips, E.keepRow, h('.ed-amount', {}, h('div', {}, E.amount, E.hint), qty), E.keys, E.cats, h('.ed-acts', {}, E.del, E.ok));
  // Griff nach unten ziehen schließt
  let y = 0, dy = 0; const head = [grip];
  head.forEach(g => { g.onpointerdown = e => { y = e.clientY; dy = 0; g.setPointerCapture(e.pointerId); root.style.transition = 'none'; }; g.onpointermove = e => { if (!g.hasPointerCapture(e.pointerId)) return; dy = Math.max(0, e.clientY - y); root.style.transform = `translateY(${dy}px)`; }; g.onpointerup = g.onpointercancel = () => { root.style.transition = root.style.transform = ''; if (dy > 70) closeEditor(); }; });
  // Bildschirmtastatur: Blatt bleibt darüber sichtbar
  const vv = window.visualViewport; const kb = () => root.style.setProperty('--kb', Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px'); vv?.addEventListener('resize', kb); vv?.addEventListener('scroll', kb);
  wide.addEventListener('change', draw);
  if (S.draft) { D = {...blank(), ...S.draft, st: S.draft.st === 'loading' ? 'error' : S.draft.st}; open = true; }
  draw();
}

function draw() {
  const root = $('editor'), edit = D.id !== null, shown = open || wide.matches;
  root.classList.toggle('open', shown); root.inert = !shown; document.body.classList.toggle('editing', open && !wide.matches);
  const look = D.img + '|' + D.cat; if (E.look !== look) { E.look = look; E.cat.replaceChildren(tile(D)); }
  E.cat.setAttribute('aria-label', `Kategorie: ${CATS[D.cat || 'sonst'][0]}`); E.cat.setAttribute('aria-expanded', pickCat);
  if (document.activeElement !== E.name) E.name.value = D.name;
  E.name.placeholder = D.code ? 'Produktname' : 'Name (freiwillig)';
  const info = [D.brand, D.size].filter(Boolean).join(', ');
  E.sub.textContent = STATUS[D.st] && !(D.named && D.st !== 'loading') ? STATUS[D.st] : info || (D.code ? 'Barcode ' + D.code : ''); E.sub.hidden = !E.sub.textContent;
  E.sub.classList.toggle('busy', D.st === 'loading');
  E.close.hidden = wide.matches && !edit && !D.code && !D.cents && !D.name;
  const chips = !edit && !D.code ? S.list.filter(l => !l.done) : [];
  E.chips.hidden = !chips.length || pickCat;
  E.chips.replaceChildren(...chips.map(l => h('button.chip', {textContent: l.n, 'aria-pressed': String(D.name === l.n), onclick: () => { const on = D.name !== l.n; D.name = on ? l.n : ''; D.named = on; if (!D.catSet) D.cat = on ? guessCat(l.n) : null; E.name.value = D.name; draw(); }})));
  E.keepRow.hidden = !D.code || pickCat; E.keep.checked = D.keep;
  E.amount.textContent = euro(D.cents); E.amount.classList.toggle('zero', !D.cents); E.amount.classList.toggle('old', !D.typed);
  E.hint.textContent = D.st === 'known' && !D.typed && D.cents ? 'Preis vom letzten Mal' : D.q > 1 && D.cents ? 'zusammen ' + euro(D.cents * D.q) : ''; E.hint.hidden = !E.hint.textContent;
  qty.set(D.q); E.keys.hidden = pickCat; E.cats.hidden = !pickCat;
  E.cats.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === (D.cat || '')));
  E.del.hidden = !edit;
  E.ok.textContent = edit ? 'Fertig' : D.code && !D.cents ? 'Ohne Preis in den Wagen' : 'In den Wagen';
  E.ok.disabled = !edit && !D.cents && !D.code && !D.name.trim();
  if (!edit && !D.code && !D.cents && D.name.trim()) E.ok.textContent = 'Ohne Preis in den Wagen';
  S.draft = open && !edit && (D.cents || D.code || D.name) ? {...D} : null; save();
}

export function press(k) { // wie an der Kasse: 1 2 9 wird 1,29
  if (k === 'del') { D.cents = D.typed ? Math.floor(D.cents / 10) : 0; } else { const v = +(String(D.typed ? D.cents : 0) + k); if (v <= 999999) D.cents = v; }
  D.typed = true; if (!open) open = true; draw();
}
export const editorOpen = () => open;
export function openEditor(d = {}) { D = {...blank(), ...d}; open = true; pickCat = false; E.name.value = D.name; draw(); }
export function closeEditor() { D = blank(); open = false; pickCat = false; E.name.value = ''; if ($('editor').contains(document.activeElement)) document.activeElement.blur(); draw(); }
export const editItem = i => openEditor({...i, id: i.id, cents: i.c, typed: false, name: i.n || '', named: !!i.n, catSet: !!i.cat, keep: !!S.products[i.code]});

// Nach dem Scan: Blatt sofort zeigen, Produktdaten nachladen
export async function scanned(code) {
  const known = S.products[code];
  openEditor(known ? {...known, code, name: known.n, cents: known.c || 0, typed: !known.c, st: 'known', id: null, saved: 0} : {code, st: 'loading'});
  if (known) return;
  const mine = D, {st, p} = await lookup(code);
  if (D !== mine) return; // inzwischen geschlossen oder anderes Produkt
  D.st = st;
  if (p) { Object.assign(D, {brand: p.brand, size: p.size, img: p.img, amt: p.amt, unit: p.unit}); if (!D.named) D.name = p.n; if (!D.catSet) D.cat = p.cat; }
  draw();
}

function commit() {
  if (E.ok.disabled) return;
  const name = D.name.trim(), item = {n: name, c: D.cents, q: D.q, cat: D.cat, code: D.code, brand: D.brand, size: D.size, img: D.img, saved: D.saved};
  if (D.code) { if (D.keep) rememberProduct(D.code, {n: name, brand: D.brand, size: D.size, img: D.img, cat: D.cat, c: D.cents, amt: D.amt, unit: D.unit}); else delete S.products[D.code]; }
  if (D.id !== null) { const i = S.items.find(x => x.id === D.id); closeEditor(); if (i) update(() => Object.assign(i, item)); return; }
  const again = !D.code && !wide.matches, hit = name && tickList(name); buzz(12);
  if (again) { D = blank(); pickCat = false; E.name.value = ''; E.name.blur(); } else closeEditor();
  addItem(item); draw();
  if (hit) toast(`${hit.n} ist abgehakt`);
}
export function removeItem(id) {
  const i = S.items.find(x => x.id === id); if (!i) return; const old = snapshot();
  if (D.id === id) closeEditor();
  update(() => { S.items = S.items.filter(x => x !== i); });
  toast(`${i.n || 'Artikel ' + i.id} entfernt`, () => restore(old));
}
export const refreshEditor = () => draw();
