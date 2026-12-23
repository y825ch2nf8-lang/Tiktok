import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { initHero } from './hero.js';
import { initGin } from './gin.js';
import { calm } from './kit.js';

const MAIL = 'info@kehl-event.de';
gsap.registerPlugin(ScrollTrigger, SplitText);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---------- 3D (erst wenn die Schriften da sind, sie stehen auf Schildern und Etiketten) ----------
const fonts = ['800 40px "Big Shoulders"', '500 40px "Hanken Grotesk"', '400 40px Sacramento'].map(f => document.fonts.load(f, 'Kehl´s'));
Promise.race([Promise.all(fonts), new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(() => {
  const start = (fn, section) => { try { fn(); section.classList.add('live'); } catch (e) { console.warn('3D nicht verfügbar', e); section.classList.add('flat'); } };
  const hero = $('#start'), gin = $('#gin');
  start(() => initHero(hero, $('canvas', hero), $$('.beat', hero), $('.title', hero), { farewell: $('#abbau'), onLand: hop }), hero);
  $('#abbau').classList.toggle('live', hero.classList.contains('live') && !calm);
  ScrollTrigger.refresh();
  new IntersectionObserver((es, o) => {
    if (!es[0].isIntersecting) return;
    o.disconnect();
    start(() => initGin(gin, $('canvas', gin), $$('.kinds button', gin), $$('.kind', gin)), gin);
  }, { rootMargin: '900px' }).observe(gin);
});

// ---------- Setzt der Container auf, hüpft die Überschrift ----------
const letters = calm ? null : SplitText.create('.title h1', { type: 'words,chars' });
function hop() {
  if (!letters) return;
  gsap.timeline()
    .to(letters.chars, { yPercent: -11, duration: 0.13, ease: 'power2.out', stagger: { each: 0.014, from: 'center' } })
    .to(letters.chars, { yPercent: 0, duration: 0.5, ease: 'bounce.out', stagger: { each: 0.014, from: 'center' } }, 0.13);
}

// ---------- Bewegung beim Scrollen ----------
const gallery = $('#leistungen'), track = $('.track', gallery);
gsap.matchMedia().add({ move: '(prefers-reduced-motion: no-preference)', wide: '(min-width: 961px)' }, ({ conditions: { move, wide } }) => {
  if (!move) return;
  // Satz leuchtet Wort für Wort auf
  const { words } = SplitText.create('.glow', { type: 'words' });
  gsap.fromTo(words, { opacity: 0.3 }, { opacity: 1, ease: 'none', stagger: 0.4, scrollTrigger: { trigger: '.glow', start: 'top 80%', end: 'bottom 48%', scrub: 0.4 } });

  // Die Klappe zum Container-Foto geht mit dem Scrollen auf
  gsap.fromTo('.hatch img', { rotationX: 68 }, { rotationX: 0, ease: 'none', scrollTrigger: { trigger: gallery, start: 'top 75%', end: 'top 5%', scrub: 0.5 } });
  if (!wide) return;

  // Galerie fährt seitlich. Der Abschnitt bekommt genau so viel Höhe, wie die Fahrt lang ist.
  gallery.classList.add('ride');
  const travel = () => Math.max(0, track.offsetWidth - innerWidth);
  const measure = () => { gallery.style.height = `${innerHeight * 1.25 + travel()}px`; };   // am Ende kurz stehen bleiben
  measure(); ScrollTrigger.addEventListener('refreshInit', measure);
  const ride = gsap.to(track, { x: () => -travel(), ease: 'none', scrollTrigger: { trigger: gallery, start: 'top top', end: () => `+=${travel()}`, scrub: 0.6, invalidateOnRefresh: true } });
  $$('article:not(:first-of-type) .flap img', track).forEach(img => gsap.fromTo(img, { xPercent: -5 }, { xPercent: 5, ease: 'none', scrollTrigger: { trigger: img.parentNode, containerAnimation: ride, start: 'left right', end: 'right left', scrub: true } }));
  return () => { ScrollTrigger.removeEventListener('refreshInit', measure); gallery.classList.remove('ride'); gallery.style.height = ''; };
});
document.fonts.ready.then(() => ScrollTrigger.refresh());

// ---------- Kopfzeile: nimmt die Farbe der Fläche an, auf der sie gerade liegt ----------
const head = $('header'), menu = $('#menu'), burger = $('#burger');
const setMenu = on => { menu.classList.toggle('on', on); burger.setAttribute('aria-expanded', on); burger.textContent = on ? 'Schließen' : 'Menü'; };
burger.addEventListener('click', () => setMenu(!menu.classList.contains('on')));
$$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));
$$('main > section, footer').forEach(s => ScrollTrigger.create({ trigger: s, start: 'top 38px', end: 'bottom 38px', onToggle: t => { if (t.isActive) head.dataset.on = s.id || 'fuss'; } }));

// ---------- Anlässe ----------
const panels = $$('.occasions button');
const show = p => { panels.forEach(x => x.setAttribute('aria-expanded', x === p)); $('#take-occasion').textContent = `${$('b', p).textContent} anfragen`; };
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
