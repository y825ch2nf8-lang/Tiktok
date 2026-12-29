// Einstellungen: Darstellung, Produktsuche, Daten
import {S, update, fresh, snapshot, restore} from './store.js';
import {h, sheet, toast} from './ui.js';

const dark = matchMedia('(prefers-color-scheme:dark)');
export function applyTheme() {
  const host = document.documentElement.dataset.theme, m = S.theme !== 'auto' ? S.theme : host === 'dark' || host === 'light' ? host : dark.matches ? 'dark' : 'light';
  if (document.documentElement.dataset.mode !== m) document.documentElement.dataset.mode = m;
}
dark.addEventListener('change', applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});

export function settingsSheet() {
  sheet('Einstellungen', close => {
    const seg = h('.seg', {role: 'group', 'aria-label': 'Darstellung'}, [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([v, t]) => h('button', {'aria-pressed': String(S.theme === v), 'data-theme-pick': v, onclick: e => { update(() => { S.theme = v; }); seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === e.currentTarget)); }}, t)));
    const n = Object.keys(S.products).length, online = h('input.switch', {type: 'checkbox', role: 'switch', id: 'online', checked: S.online, onchange: () => update(() => { S.online = online.checked; })});
    const link = h('a', {href: 'https://world.openfoodfacts.org', target: '_blank', rel: 'noopener', textContent: 'Open Food Facts'});
    return [seg, h('div', {}, h('label.line', {htmlFor: 'online'}, h('span', {}, 'Produkte online suchen', h('small', {textContent: 'Verschickt nur die Barcode-Nummer'})), online),
      h('.line', {}, h('span', {}, 'Gemerkte Produkte', h('small', {textContent: n ? `${n} auf diesem Gerät` : 'Noch keine'})), n ? h('button.btn.text', {textContent: 'Löschen', onclick: async () => { const old = snapshot(); await close(); update(() => { S.products = {}; }); toast('Gemerkte Produkte gelöscht', () => restore(old)); }}) : ''),
      h('.line', {}, h('span', {}, 'Alle Daten', h('small', {textContent: 'Wagen, Liste, Verlauf und Produkte'})), h('button.btn.text.danger', {id: 'wipe', textContent: 'Löschen', onclick: async () => { const old = snapshot(); await close(); update(() => { const t = S.theme; Object.assign(S, fresh(), {theme: t}); }); toast('Alles gelöscht', () => restore(old)); }}))),
      h('p.note', {}, 'Einkäufe und Kamerabilder bleiben auf deinem Gerät. Produktdaten und Bilder kommen von ', link, ' (Datenbank: ODbL, Bilder: CC BY-SA) und können Fehler enthalten.')];
  });
}
