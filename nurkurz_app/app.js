{
const $ = id => document.getElementById(id), root = document.documentElement;
const KEY = 'nurkurz.v1';
const fresh = () => ({items: [], limit: 2000, cents: 0, goal: 'Milch', got: false, tab: 'cart', edit: null, nr: 1,
  chk: [{p: '', m: '', u: 'g'}, {p: '', m: '', u: 'g'}]});
let S = fresh();

// ---- Rechnen (alles in Cent)
const euro = c => (c / 100).toLocaleString('de-DE', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + '\u00a0€';
const short = c => c % 100 ? euro(c) : (c / 100).toLocaleString('de-DE') + '\u00a0€';
// versteht 1,29 / 1.29 / 1.000 / 1.000,50
const num = s => {
  s = String(s).replace(/[€\s]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? +s : NaN;
};
const UNITS = {g: ['w', .001], kg: ['w', 1], ml: ['v', .001], l: ['v', 1], st: ['n', 1]};
const UNAME = {g: 'Gramm', kg: 'Kilo', ml: 'Milliliter', l: 'Liter', st: 'Stück'}, PER = {w: 'pro Kilo', v: 'pro Liter', n: 'pro Stück'};
const total = () => S.items.reduce((a, i) => a + i.c * i.q, 0);
const per = k => { const p = num(k.p), m = num(k.m) * UNITS[k.u][1]; return p > 0 && m > 0 ? p / m : null; };

// ---- Speichern (nur auf diesem Gerät)
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const load = d => { if (d && Array.isArray(d.items)) S = {...fresh(), ...d}; };

// ---- Anzeige
let wasOver = null, lastTotal = null;
function show() {
  const t = total(), over = S.limit !== null && t > S.limit, n = S.items.length;
  $('total').textContent = euro(t);
  if (lastTotal !== null && t !== lastTotal) { const e = $('total'); e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }
  lastTotal = t;
  root.classList.toggle('over', over);
  document.querySelector('[name=theme-color]').content = over ? '#CF2410' : '#FFD21F';
  if (over && wasOver === false) try { navigator.vibrate?.([80, 60, 160]); } catch {}
  wasOver = over;
  $('left').textContent = S.limit === null ? 'Kein Limit gesetzt' : over ? euro(t - S.limit) + ' drüber' : t === S.limit ? 'Limit genau erreicht' : 'Noch ' + euro(S.limit - t);
  $('lim').textContent = S.limit === null ? 'Limit setzen' : 'Limit ' + short(S.limit);
  $('bar').hidden = S.limit === null;
  $('fill').style.width = S.limit ? Math.min(100, t / S.limit * 100) + '%' : '0';
  $('empty').hidden = n > 0; $('list').hidden = !n; $('end').hidden = !n;
  $('now').textContent = euro(S.cents); $('now').classList.toggle('zero', !S.cents);
  $('add').textContent = S.edit === null ? 'In den Wagen' : 'Preis ändern'; $('add').disabled = !S.cents;
  if (document.activeElement !== $('goal')) $('goal').value = S.goal;
  $('got').checked = S.got;
  for (const k of ['cart', 'check']) { $(k).hidden = S.tab !== k; $('tab-' + k).setAttribute('aria-selected', S.tab === k); }
  save();
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
function rows(newId) {
  const f = document.activeElement?.dataset?.f;
  $('list').replaceChildren(...S.items.map(i => {
    const li = el('li', (i.id === newId ? 'new ' : '') + (i.id === S.edit ? 'edit' : '')), name = i.n || 'Artikel ' + i.id;
    const btn = (cls, text, label, key, fn) => { const b = el('button', cls, text); b.setAttribute('aria-label', label); b.dataset.f = key + i.id; b.onclick = fn; return b; };
    const inp = el('input'); inp.value = i.n; inp.placeholder = 'Artikel ' + i.id; inp.maxLength = 40; inp.id = 'name-' + i.id; inp.autocomplete = 'off'; inp.enterKeyHint = 'done'; inp.setAttribute('aria-label', 'Name von Artikel ' + i.id);
    inp.oninput = () => { i.n = inp.value; const n = i.n || 'Artikel ' + i.id; li.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-label', [n + ' weniger', n + ' mehr', `Preis von ${n} ändern`][k])); save(); };
    li.append(btn('s', '−', name + ' weniger', 'm', () => less(i)), el('span', 'q', String(i.q)), btn('s', '+', name + ' mehr', 'a', () => { if (i.q < 99) i.q++; rows(); show(); }), inp,
      btn('p', euro(i.c * i.q), 'Preis von ' + name + ' ändern', 'p', () => { const on = S.edit === i.id; S.edit = on ? null : i.id; S.cents = on ? 0 : i.c; typed = false; rows(); show(); }));
    return li;
  }));
  if (f) document.querySelector(`[data-f="${f}"]`)?.focus();
  if (newId) $('list').scrollTop = 1e9;
}
function less(i) {
  if (i.q > 1) { i.q--; rows(); show(); return; }
  const at = S.items.indexOf(i); S.items.splice(at, 1);
  if (S.edit === i.id) { S.edit = null; S.cents = 0; }
  rows(); show();
  toast((i.n || 'Artikel ' + i.id) + ' entfernt', () => S.items.splice(at, 0, i));
}
let tm;
const place = () => { const y = $('pad').getBoundingClientRect().top; $('toast').style.bottom = (S.tab === 'cart' && innerWidth < 680 ? innerHeight - y + 4 : 20) + 'px'; };
function toast(text, undo) {
  const t = $('toast'); t.firstChild.textContent = text; t.hidden = false; place(); clearTimeout(tm); tm = setTimeout(() => t.hidden = true, 5000);
  t.lastChild.hidden = !undo; t.lastChild.onclick = () => { undo(); t.hidden = true; rows(); show(); };
}

// ---- Tastenfeld wie an der Kasse: 1 2 9 wird 1,29
let typed = true;
function key(k) {
  if (k === 'del') S.cents = Math.floor(S.cents / 10);
  else { const base = typed ? S.cents : 0, v = +(String(base) + k); if (v <= 999999) S.cents = v; }
  typed = true; show();
}
function add(c = S.cents, name = '') {
  if (!c) return;
  if (S.edit !== null && c === S.cents && !name) { const i = S.items.find(x => x.id === S.edit); if (i) i.c = c; S.edit = null; S.cents = 0; rows(); show(); return; }
  const id = S.nr++; S.items.push({id, n: name, c, q: 1}); if (!name) S.cents = 0; rows(id); show();
}
$('keys').innerHTML = ['1','2','3','4','5','6','7','8','9','00','0'].map(k => `<button data-k="${k}">${k}</button>`).join('') +
  '<button id="del" aria-label="Letzte Ziffer löschen"><svg width="30" height="22" viewBox="0 0 30 22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9 2h17a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9L2 11Z"/><path d="m14 7.5 7 7m0-7-7 7"/></svg></button><button id="add">In den Wagen</button>';
$('keys').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'add') add(); else key(b.id === 'del' ? 'del' : b.dataset.k); };
addEventListener('keydown', e => {
  if (S.tab !== 'cart' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.target.matches('input')) { if (e.key === 'Enter') e.target.blur(); return; }
  if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') { e.preventDefault(); key('del'); } else if (e.key === 'Enter' && !e.target.matches('button')) add();
});

$('goal').oninput = e => { S.goal = e.target.value; save(); };
$('got').onchange = e => { S.got = e.target.checked; save(); };
for (const k of ['cart', 'check']) $('tab-' + k).onclick = () => { S.tab = k; show(); place(); };

// ---- Limit
$('presets').innerHTML = [10, 20, 30, 50].map(v => `<button type="button" data-v="${v}">${v} €</button>`).join('');
const setLimit = v => { S.limit = v; $('dlg-limit').close(); show(); };
$('limit').onclick = () => { $('own').value = ''; $('dlg-limit').showModal(); };
$('presets').onclick = e => { if (e.target.dataset.v) setLimit(e.target.dataset.v * 100); };
$('nolimit').onclick = () => setLimit(null);
$('own-ok').onclick = e => { e.preventDefault(); const v = num($('own').value); if (v > 0 && v < 100000) setLimit(Math.round(v * 100)); else $('own').focus(); };

// ---- Einkauf beenden
$('end').onclick = () => {
  const t = total(), n = S.items.reduce((a, i) => a + i.q, 0), g = S.goal.trim();
  $('fin').textContent = (g ? `Nur kurz ${g}. ` : 'Nur kurz was holen. ') + euro(t) + '.';
  $('punch').textContent = g ? `Und ${g.toLowerCase() === 'milch' ? 'die Milch' : g}? ${S.got ? 'Liegt im Wagen.' : 'Vergessen.'}` : '';
  $('facts').textContent = (n === 1 ? '1 Teil' : n + ' Teile') + ' im Wagen' + (S.limit === null ? '.' : t > S.limit ? `, ${euro(t - S.limit)} über deinem Limit.` : t === S.limit ? ', genau am Limit.' : `, ${euro(S.limit - t)} unter deinem Limit.`);
  $('dlg-end').showModal();
};
$('back').onclick = () => $('dlg-end').close();
$('reset').onclick = () => {
  const old = JSON.stringify(S); $('dlg-end').close();
  Object.assign(S, {items: [], cents: 0, got: false, edit: null, nr: 1}); rows(); show();
  toast('Neuer Einkauf gestartet', () => { S = JSON.parse(old); });
};

// ---- Preis-Check
$('tags').innerHTML = ['Links', 'Rechts'].map((n, i) => `<fieldset id="tag${i}"><legend>${n}</legend>
 <label for="p${i}">Preis in Euro</label><input id="p${i}" inputmode="decimal" autocomplete="off" placeholder="0,00">
 <label for="m${i}">Menge</label><input id="m${i}" inputmode="decimal" autocomplete="off" placeholder="0">
 <label for="u${i}">Einheit</label><select id="u${i}">${Object.keys(UNAME).map(u => `<option value="${u}">${UNAME[u]}</option>`).join('')}</select>
 <div class="unit" id="r${i}"></div></fieldset>`).join('');
let win = null;
function check(fill) {
  const v = S.chk.map(per);
  S.chk.forEach((k, i) => {
    if (fill) { $('p' + i).value = k.p; $('m' + i).value = k.m; } $('u' + i).value = k.u;
    $('r' + i).innerHTML = v[i] === null ? '' : `<b>${euro(Math.round(v[i] * 100))}</b>${PER[UNITS[k.u][0]]}`;
  });
  const [a, b] = v, ok = a !== null && b !== null; win = null;
  if (!ok) $('verdict').textContent = 'Welche Packung ist wirklich günstiger?';
  else if (Math.abs(a - b) < 1e-9 * Math.max(a, b)) $('verdict').textContent = 'Beide kosten gleich viel.';
  else { win = a < b ? 0 : 1; const pc = (1 - Math.min(a, b) / Math.max(a, b)) * 100, r = Math.round(pc); $('verdict').textContent = `${win ? 'Rechts' : 'Links'} ist ${r < 1 ? 'einen Hauch' : r + '\u00a0%'} günstiger.`; }
  [0, 1].forEach(i => $('tag' + i).classList.toggle('win', win === i));
  $('take').hidden = win === null;
  if (win !== null) $('take').textContent = `Für ${euro(Math.round(num(S.chk[win].p) * 100))} in den Wagen`;
  save();
}
$('tags').oninput = e => {
  const m = e.target.id.match(/^([pmu])(\d)$/); if (!m) return; const i = +m[2]; S.chk[i][m[1]] = e.target.value;
  if (m[1] === 'u' && UNITS[S.chk[1 - i].u][0] !== UNITS[e.target.value][0]) S.chk[1 - i].u = e.target.value; // Kilo nie mit Liter vergleichen
  check();
};
$('take').onclick = () => { const c = Math.round(num(S.chk[win].p) * 100); add(c, 'Preis-Check'); toast(euro(c) + ' liegt im Wagen'); };
$('clear').onclick = () => { S.chk = fresh().chk; check(true); $('p0').focus(); };

// ---- Start
const start = d => { if (d?.items) load(d); rows(); check(true); show(); };
try { load(JSON.parse(localStorage.getItem(KEY))); } catch {}
const hot = window.claude?.hot; hot?.snapshot?.(() => S); hot?.ready ? hot.ready(start) : start(hot?.data);
if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) navigator.serviceWorker.register('sw.js').catch(() => {});
}
