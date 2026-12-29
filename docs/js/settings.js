// Einstellungen: Darstellung, Produktsuche, Daten
import {S, update, fresh, snapshot, restore} from './store.js';
import {h, sheet, toast} from './ui.js';
import {wake, play} from './sound.js';
import {productsSheet} from './screen-products.js';

const dark = matchMedia('(prefers-color-scheme:dark)');
export function applyTheme() {
  const host = document.documentElement.dataset.theme, m = S.theme !== 'auto' ? S.theme : host === 'dark' || host === 'light' ? host : dark.matches ? 'dark' : 'light';
  if (document.documentElement.dataset.mode !== m) document.documentElement.dataset.mode = m;
}
dark.addEventListener('change', applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});

// Auf dem Startbildschirm bleiben die Daten dauerhaft (Safari räumt Webseiten sonst nach Wochen ohne Besuch auf)
let installer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; });
function installLine() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), done = matchMedia('(display-mode:standalone)').matches || navigator.standalone;
  if (done || window.claude || !(installer || ios)) return '';
  return h('.line', {}, h('span', {}, 'Auf den Startbildschirm', h('small', {textContent: ios ? 'In Safari auf „Teilen“ tippen, dann „Zum Home-Bildschirm“. So bleiben deine Daten dauerhaft.' : 'Öffnet sich dann wie eine normale App'})),
    installer ? h('button.btn.text', {textContent: 'Hinzufügen', onclick: async e => { e.target.disabled = true; await installer.prompt(); installer = null; }}) : '');
}

export function settingsSheet() {
  sheet('Einstellungen', close => {
    const seg = h('.seg', {role: 'group', 'aria-label': 'Darstellung'}, [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([v, t]) => h('button', {'aria-pressed': String(S.theme === v), 'data-theme-pick': v, onclick: e => { update(() => { S.theme = v; }); seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === e.currentTarget)); }}, t)));
    const n = Object.keys(S.products).length, online = h('input.switch', {type: 'checkbox', role: 'switch', id: 'online', checked: S.online, onchange: () => update(() => { S.online = online.checked; })});
    const sound = h('input.switch', {type: 'checkbox', role: 'switch', id: 'sound', checked: S.sound, onchange: () => { update(() => { S.sound = sound.checked; }); wake(); play('scan'); }});
    const link = h('a', {href: 'https://world.openfoodfacts.org', target: '_blank', rel: 'noopener', textContent: 'Open Food Facts'});
    return [seg, h('div', {}, installLine(), h('label.line', {htmlFor: 'sound'}, h('span', {}, 'Kassentöne', h('small', {textContent: 'Piep beim Scannen, Bondrucker'})), sound), h('label.line', {htmlFor: 'online'}, h('span', {}, 'Produkte online suchen', h('small', {textContent: 'Verschickt nur die Barcode-Nummer'})), online),
      h('.line', {}, h('span', {}, 'Gemerkte Produkte', h('small', {textContent: n ? `${n} auf diesem Gerät` : 'Noch keine'})), n ? h('button.btn.text', {id: 'show-products', textContent: 'Ansehen', onclick: async () => { await close(); productsSheet(); }}) : ''),
      h('.line', {}, h('span', {}, 'Alle Daten', h('small', {textContent: 'Wagen, Liste, Verlauf und Produkte'})), h('button.btn.text.danger', {id: 'wipe', textContent: 'Löschen', onclick: async () => { const old = snapshot(); await close(); update(() => { const {theme, sound} = S; Object.assign(S, fresh(), {theme, sound}); }); toast('Alles gelöscht', () => restore(old)); }}))),
      h('p.note', {}, 'Einkäufe und Kamerabilder bleiben auf deinem Gerät. Produktdaten und Bilder kommen von ', link, ' (Datenbank: ODbL, Bilder: CC BY-SA) und können Fehler enthalten.')];
  });
}
