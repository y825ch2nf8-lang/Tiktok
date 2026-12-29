// Die Milch: das, was man eigentlich holen wollte. Zeigt den Stand des Budgets und sagt nur, was stimmt.
import {S, subscribe, update} from './store.js';
import {$, h, toast} from './ui.js';
import {euro, sum, pieces, budget} from './money.js';
import {isMilk} from './products.js';
import {play} from './sound.js';

// Eine Figur, fünf Gesichter. Welche Teile sichtbar sind, steuert data-mood (css/milk.css).
const BODY = `<svg viewBox="0 0 124 150" aria-hidden="true"><ellipse class="gnd" cx="62" cy="144" rx="34" ry="4"/><g class="body">
<g class="limb"><path d="M42 122v18h7M72 122v18h7"/></g>
<path d="M23.500 58 33.500 13h60L105 49v66q0 5-4 7l-19 6.500H29q-5.500 0-5.500-5.500z" fill="#D9DDE7"/>
<path d="M82 58 104 49v66q0 5-4 7l-18 6z" fill="#CBD0DC"/><path d="M82 58 104 49 92 28z" fill="#B4BAC9"/><path d="M82 58 92 28v18z" fill="#9EA5B7"/>
<path d="M24 58h58l10-30H34z" fill="#EDEFF4"/><path d="M34 14q0-3 3-3h53q3 0 3 3v14H34z" fill="#fff"/><path d="M34 24h59v4H34z" fill="#D5D9E3"/><path d="M24 57.500h58.500V128H29q-5 0-5-5z" fill="#fff"/>
<g fill="#14151A"><path d="M24 57.500h19q3 9.500-6 13.500-6 2-8 7-2 4-5 3z"/><path d="M82.500 104v24H60q-2-9 7-12 6-1 8-7 2-5 7.500-5z"/><path d="M62 28h22l-6 15q-8 3-12-3-3-4-4-12z"/><path d="M104 64v18l-9 3q-6-3-3-9 2-5 1-8z"/></g>
<g class="limb arm r"><path d="M103 94q9 5 7 18"/></g><g class="limb arm l"><path d="M25 94q-9 5-7 18"/></g>
<g class="face" fill="#14151A"><g class="open"><ellipse cx="42" cy="88" rx="5.600" ry="6.800"/><ellipse cx="66" cy="88" rx="5.600" ry="6.800"/><g fill="#fff"><circle cx="44" cy="85.400" r="2"/><circle cx="68" cy="85.400" r="2"/></g></g>
<g class="wide"><g fill="#fff" stroke="#14151A" stroke-width="3"><circle cx="41" cy="87" r="8.600"/><circle cx="67" cy="87" r="8.600"/></g><circle cx="43" cy="88" r="3.800"/><circle cx="69" cy="88" r="3.800"/></g>
<g class="joy line"><path d="M35 90q6.500-8 13 0M60 90q6.500-8 13 0" stroke-width="4"/></g>
<g class="half"><path d="M36 87h12q0 8-6 8t-6-8zM60 87h12q0 8-6 8t-6-8z"/><path class="line" d="M34 86.500h16M58 86.500h16"/></g>
<g class="line"><path class="m-smile" d="M48 100q6 6 12 0"/><path class="m-joy" d="M45 98h18q-1 12-9 12t-9-12z" fill="#14151A"/><path class="m-wave" d="M45 104q3-4 6 0t6 0 6 0"/><ellipse class="m-o" cx="54" cy="107" rx="5" ry="6.500" fill="#14151A"/><path class="m-flat" d="M47 104q7-5 14 0"/></g></g>
<path class="sweat" d="M74 62q8 10 1 15-9-3-1-15z" fill="#6EC1F5"/>
<g class="splash" fill="#fff"><path d="M50 9q-3-8 3-12 0 7 4 9 3 3 0 6z"/><circle cx="68" cy="-2" r="4"/><circle cx="82" cy="4" r="2.600"/><circle cx="38" cy="2" r="2.600"/></g></g></svg>`;
export function milk(mood = 'calm') {
  const el = h('span.milk', {'data-mood': mood}); el.innerHTML = BODY;
  el.set = m => { el.dataset.mood = m; };
  el.hop = () => { el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop'); };
  return el;
}

let me = null, flash = null, warn = false, prev = null, quiet, back;
const mood = () => flash || (budget(sum(S.items), S.limit).state === 'over' ? 'over' : warn || ['near', 'full'].includes(budget(sum(S.items), S.limit).state) ? 'near' : 'calm');
const face = () => me?.set(mood());
function cheer() { flash = 'joy'; face(); clearTimeout(back); back = setTimeout(() => { flash = null; face(); }, 1900); }
export function say(text) {
  const b = $('say'); clearTimeout(quiet);
  b.firstElementChild.textContent = text; b.hidden = true; void b.offsetWidth; b.hidden = false;
  quiet = setTimeout(() => { b.hidden = true; }, 1800 + text.length * 55);
}
// Kurze Nachricht: im Wagen spricht die Milch, sonst erscheint die Meldung oben
export const tell = text => (S.tab === 'cart' && !document.querySelector('dialog[open]:not(.bye)') ? say(text) : toast(text));
// Beim Tippen schon zeigen, dass der Preis das Limit sprengt
export const worry = on => { if (warn !== on) { warn = on; face(); } };

const stand = () => ({n: pieces(S.items), items: S.items.length, done: S.list.filter(l => l.done).map(l => l.id), open: S.list.filter(l => !l.done).length, ...budget(sum(S.items), S.limit)});
// Kommentare gibt es je Einkauf nur einmal, sonst nerven sie
function comment(a, b) {
  const ticked = S.list.filter(l => l.done && !a.done.includes(l.id)), more = b.n > a.n;
  if (b.state === 'over' && a.state !== 'over') return ['over', 'Nur kurz, ja?', 'over'];
  if (a.state === 'over' && b.state !== 'over' && b.n) return ['puh', 'Puh. Passt wieder.'];
  if (!more) return null;
  if (ticked.length && !b.open && S.list.length > 1) return ['all', 'Alles da. Ab zur Kasse.', 'joy'];
  if (ticked.some(l => isMilk(l.n))) return ['milk', 'Da bin ich ja.', 'joy'];
  if (ticked.length) return [null, `${ticked[0].n} ist abgehakt`, 'joy'];
  if (b.state === 'full' && a.state !== 'full') return ['full', 'Auf den Cent genau.', 'joy'];
  if (b.state === 'near' && a.state !== 'near') return ['near', 'Jetzt wird’s eng.'];
  if (b.used >= .5 && a.used < .5) return ['half', 'Halbzeit.'];
  if (b.n >= 10 && a.n < 10) return ['ten', 'Nur kurz, hm? Schon 10 Teile.'];
  if (b.items > a.items && b.open && S.items[0]?.n) return ['extra', 'Das stand nicht auf der Liste.'];
  return null;
}

// Antippen: ein wahrer Satz über diesen Einkauf, jedes Mal ein anderer
const cut = n => (n.length > 15 ? n.slice(0, 14).trim() + '…' : n);
export const minutes = () => { const t = S.items.length ? Math.round((Date.now() - Math.min(...S.items.map(i => i.t))) / 6e4) : 0; return t < 300 ? t : 0; };
function facts() {
  const open = S.list.filter(l => !l.done).map(l => l.n), priced = S.items.filter(i => i.c), t = sum(S.items), out = [], last = S.history[0];
  if (open.length) out.push(open.length === 1 ? `Fehlt noch: ${cut(open[0])}` : `Fehlt noch: ${cut(open[0])} und ${open.length - 1} mehr`);
  if (minutes() > 1) out.push(`Seit ${minutes()} Minuten nur kurz hier`);
  if (priced.length > 1) { const top = priced.reduce((a, i) => (i.c > a.c ? i : a)); out.push(top.n ? `Teuerstes: ${cut(top.n)}, ${euro(top.c)}` : `Teuerstes Teil: ${euro(top.c)}`, `Im Schnitt ${euro(Math.round(t / pieces(priced)))} pro Teil`); }
  if (last) out.push(`Letztes Mal waren es ${euro(last.total)}`);
  if (!out.length) out.push('Nur kurz, oder?');
  return out;
}
let turn = 0;
export function mountMilk() {
  me = milk(); $('milk').append(me);
  $('milk').onclick = () => { const f = facts(); say(f[turn++ % f.length]); me.hop(); };
  document.querySelectorAll('[data-milk]').forEach(e => e.append(milk(e.dataset.milk)));
  subscribe(() => {
    const now = stand(), old = prev; prev = now; face();
    if (!old) return;
    if (now.n > old.n) me.hop();
    const c = comment(old, now); if (!c) return;
    const [key, text, tone] = c; if (key && S.said.includes(key)) return;
    if (key) update(() => { S.said.push(key); });
    tell(text); if (tone === 'joy') cheer(); if (tone) play(tone);
  });
}
