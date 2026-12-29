// Start: Bereiche verbinden
import {S, boot, subscribe, update, snapshot} from './store.js';
import {$, h, icon, toast} from './ui.js';
import {euro, sum, budget} from './money.js';
import {mountCart} from './screen-cart.js';
import {mountList} from './screen-list.js';
import {mountCompare} from './screen-compare.js';
import {mountHistory} from './screen-history.js';
import {mountEditor, refreshEditor, press, scanned, closeEditor, editorOpen} from './editor.js';
import {openScanner, scannerOpen} from './scanner.js';
import {settingsSheet, applyTheme} from './settings.js';
import {fillMissing} from './products.js';
import {mountMilk} from './milk.js';
import {wake} from './sound.js';

const TABS = [['cart', 'Wagen'], ['list', 'Liste'], ['compare', 'Vergleich'], ['history', 'Verlauf']];
const go = t => { if (S.tab !== t) update(() => { S.tab = t; }); };
let shown = null;

function start(data) {
  boot(data?.items ? data : null);
  $('tabs').append(...TABS.map(([k, t]) => h('button', {role: 'tab', id: 'tab-' + k, 'aria-controls': 'view-' + k, onclick: () => { closeEditorIfIdle(k); go(k); }}, icon(k, 24), h('span', {textContent: t}))));
  document.querySelectorAll('.pill').forEach(p => { p.onclick = () => go('cart'); });
  mountMilk(); addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
  mountCart({scan: () => openScanner(scanned), settings: settingsSheet}); mountList(); mountCompare({scan: openScanner}); mountHistory(); mountEditor($('editor'), {scan: () => openScanner(scanned)});
  subscribe(() => {
    applyTheme(); const t = sum(S.items), b = budget(t, S.limit), open = S.list.filter(l => !l.done).length;
    for (const [k] of TABS) { const on = S.tab === k; $('view-' + k).hidden = !on; $('tab-' + k).setAttribute('aria-selected', on); }
    document.body.dataset.tab = S.tab; document.querySelectorAll('.pill').forEach(p => { p.hidden = !S.items.length; p.dataset.budget = b.state; p.textContent = b.state === 'none' ? euro(t) : b.state === 'over' ? euro(-b.left) + ' drüber' : 'Noch ' + euro(b.left); p.setAttribute('aria-label', `${p.textContent}, Summe im Wagen ${euro(t)}`); });
    $('tab-list').dataset.n = open || '';
    if (shown !== S.tab) { shown = S.tab; document.querySelector(`#view-${S.tab} .scroller`)?.scrollTo(0, 0); }
    const css = getComputedStyle(document.documentElement), dark = document.documentElement.dataset.mode === 'dark';
    document.querySelector('[name=theme-color]').content = css.getPropertyValue(S.tab !== 'cart' ? '--bg' : b.state === 'over' ? '--danger' : dark ? '--hero' : b.state === 'near' || b.state === 'full' ? '--near' : '--brand').trim();
    refreshEditor();
  });
  new ResizeObserver(() => document.documentElement.style.setProperty('--hero-h', $('hero').offsetHeight + 'px')).observe($('hero'));
  // Bildschirmtastatur (iPhone): Blätter und Eingabe bleiben darüber sichtbar
  const vv = window.visualViewport, kb = () => document.documentElement.style.setProperty('--kb', Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) + 'px');
  vv?.addEventListener('resize', kb); vv?.addEventListener('scroll', kb);
  update(); document.documentElement.classList.add('ready');
  const catchUp = async () => { const n = await fillMissing(); if (n) toast(n === 1 ? 'Ein Produkt ergänzt' : `${n} Produkte ergänzt`); };
  addEventListener('online', catchUp); catchUp();
}
const closeEditorIfIdle = k => { if (k !== 'cart' && editorOpen()) closeEditor(); };

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || scannerOpen() || document.querySelector('dialog[open]') || S.tab !== 'cart' || e.target.matches('input')) return;
  if (/^\d$/.test(e.key)) { if (e.target.matches('button')) e.target.blur(); press(e.key); } // sonst löst Enter danach den alten Knopf aus
  else if (e.key === 'Backspace') { e.preventDefault(); press('del'); } else if (e.key === 'Escape') closeEditor(); else if (e.key === 'Enter' && !e.target.matches('button')) $('ed-ok').click();
});

const hot = window.claude?.hot; hot?.snapshot?.(() => JSON.parse(snapshot()));
hot?.ready ? hot.ready(start) : start(hot?.data);
if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) navigator.serviceWorker.register('sw.js').catch(() => {});
