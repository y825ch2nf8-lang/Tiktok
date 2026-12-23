import { initHero } from './hero.js';
import { initGin } from './gin.js';
import { calm } from './kit.js';

const MAIL = 'info@kehl-event.de';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---------- 3D (erst wenn die Schriften da sind, sie stehen auf Schildern und Etiketten) ----------
const fonts = ['800 40px "Big Shoulders"', '500 40px "Hanken Grotesk"', '400 40px Sacramento'].map(f => document.fonts.load(f, 'Kehl´s'));
Promise.race([Promise.all(fonts), new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(() => {
  const start = (fn, section) => { try { fn(); section.classList.add('live'); } catch (e) { console.warn('3D nicht verfügbar', e); section.classList.add('flat'); } };
  const hero = $('#start'), gin = $('#gin');
  start(() => initHero(hero, $('canvas', hero), $$('.beat', hero), $('.title', hero)), hero);
  new IntersectionObserver((es, o) => {
    if (!es[0].isIntersecting) return;
    o.disconnect();
    start(() => initGin(gin, $('canvas', gin), $$('.kinds button', gin), $$('.kind', gin)), gin);
  }, { rootMargin: '900px' }).observe(gin);
});

// ---------- Fotos klappen auf wie die Containerklappe ----------
if (!calm) {
  const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('open'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -18% 0px' });
  $$('.flap').forEach(f => { f.classList.add('armed'); seen.observe(f); });
}

// ---------- Satz leuchtet Wort für Wort auf, Galerie fährt seitlich ----------
const glow = $('.glow'), words = glow.textContent.split(' ').map(w => { const s = document.createElement('span'); s.textContent = w; return s; });
if (!calm) glow.replaceChildren(...words.flatMap(w => [w, ' ']));
const gallery = $('#leistungen'), track = $('.track', gallery), sideways = matchMedia('(min-width:961px)');
let travel = 0;
const measure = () => {
  const on = sideways.matches && !calm;
  gallery.classList.toggle('ride', on);
  travel = on ? Math.max(0, track.offsetWidth - innerWidth) : 0;
  gallery.style.height = on ? `${innerHeight + travel}px` : ''; if (!on) track.style.transform = '';
};
const onMove = () => {
  if (!calm) { const r = glow.getBoundingClientRect(), k = (innerHeight * 0.86 - r.top) / (r.height + innerHeight * 0.38); words.forEach((w, i) => { w.style.opacity = Math.max(0.3, Math.min(1, 0.3 + (k * words.length - i) * 0.5)); }); }
  if (travel) track.style.transform = `translate3d(${-Math.max(0, Math.min(travel, -gallery.getBoundingClientRect().top))}px,0,0)`;
};
measure(); addEventListener('resize', () => { measure(); onMove(); }); addEventListener('load', () => { measure(); onMove(); });
document.fonts.ready.then(measure);
addEventListener('scroll', onMove, { passive: true }); onMove();

// ---------- Kopfzeile ----------
const head = $('header'), menu = $('#menu'), burger = $('#burger');
const setMenu = on => { menu.classList.toggle('on', on); burger.setAttribute('aria-expanded', on); burger.textContent = on ? 'Schließen' : 'Menü'; };
burger.addEventListener('click', () => setMenu(!menu.classList.contains('on')));
$$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));
const inHero = $('#start');
const onScroll = () => head.classList.toggle('solid', inHero.getBoundingClientRect().bottom < 80);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

// ---------- Anlässe ----------
const panels = $$('.occasions button');
const show = p => panels.forEach(x => x.setAttribute('aria-expanded', x === p));
panels.forEach(p => { p.addEventListener('click', () => { show(p); }); p.addEventListener('pointerenter', e => e.pointerType === 'mouse' && show(p)); p.addEventListener('focus', () => show(p)); });
$('#take-occasion').addEventListener('click', () => {
  const v = panels.find(p => p.getAttribute('aria-expanded') === 'true').dataset.v;
  const r = $(`[name=anlass][value="${v}"]`); if (r) { r.checked = true; update(); }
});

// ---------- Anfrage: Formular links, Bon rechts ----------
const form = $('#form'), bon = $('#bon');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
form.datum.min = iso(new Date());
const read = () => {
  const f = new FormData(form), d = f.get('datum');
  return {
    anlass: f.get('anlass'), gaeste: f.get('gaeste'), ort: f.get('ort').trim(), name: f.get('name').trim(), notiz: f.get('notiz').trim(), was: f.getAll('was'),
    datum: d ? new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : '',
  };
};
function update() {
  const v = read();
  $('#guests').textContent = v.gaeste >= 2000 ? '2000+' : v.gaeste;
  const set = (k, t) => { const e = $(`[data-b=${k}]`, bon); e.textContent = t || 'noch offen'; e.classList.toggle('open-item', !t); };
  set('anlass', v.anlass); set('datum', v.datum); set('ort', v.ort); set('gaeste', v.gaeste >= 2000 ? 'über 2000' : `ca. ${v.gaeste}`); set('name', v.name);
  const ul = $('ul', bon); ul.replaceChildren(...(v.was.length ? v.was : ['Noch nichts ausgewählt']).map(w => { const li = document.createElement('li'); li.textContent = w; return li; }));
}
form.addEventListener('input', update); update();
const text = () => {
  const v = read();
  return [`Hallo Kehl-Event-Team,`, '', `wir planen: ${v.anlass}`, `Datum: ${v.datum || 'noch offen'}`, `Ort: ${v.ort || 'noch offen'}`, `Gäste: ${v.gaeste >= 2000 ? 'über 2000' : 'ca. ' + v.gaeste}`, `Gewünscht: ${v.was.join(', ') || 'bitte beraten'}`, ...(v.notiz ? ['', v.notiz] : []), '', `Viele Grüße`, v.name].join('\n');
};
const say = t => { $('#said').textContent = t; };
form.addEventListener('submit', e => {
  e.preventDefault();
  location.href = `mailto:${MAIL}?subject=${encodeURIComponent('Event-Anfrage: ' + read().anlass)}&body=${encodeURIComponent(text())}`;
  say('Dein Mailprogramm öffnet sich mit der fertigen Anfrage. Nichts passiert? Dann kopiere den Text und schick ihn an ' + MAIL + '.');
});
$('#copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(text()); say('Kopiert. Einfach in Mail oder Chat einfügen.'); }
  catch { say('Kopieren ist hier gesperrt. Schreib uns an ' + MAIL + ' oder ruf an.'); }
});
if (!calm && matchMedia('(hover:hover)').matches) {
  const zone = $('#anfrage');
  zone.addEventListener('pointermove', e => {
    const r = bon.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / innerWidth, y = (e.clientY - r.top - r.height / 2) / innerHeight;
    bon.style.setProperty('--ry', `${x * 22}deg`); bon.style.setProperty('--rx', `${-y * 16}deg`);
  }, { passive: true });
}
$('#year').textContent = new Date().getFullYear();
