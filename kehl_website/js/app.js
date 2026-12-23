// Kehl Event: Menü, Bilder vergrößern, Gin-Flaschen drehen, Anfrage als Mail
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

const menu = $('#menu'), burger = $('#burger');
const setMenu = an => { menu.classList.toggle('on', an); burger.setAttribute('aria-expanded', an); burger.textContent = an ? 'Schließen' : 'Menü'; };
burger.addEventListener('click', () => setMenu(!menu.classList.contains('on')));
menu.addEventListener('click', e => e.target.closest('a') && setMenu(false));
addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('on')) { setMenu(false); burger.focus(); } });

// Auf Unterseiten merken, was angefragt werden soll
$$('[data-was]').forEach(a => a.addEventListener('click', () => { try { sessionStorage.setItem('kehl-was', a.dataset.was); } catch {} }));

// Bilder vergrößern
const klein = $$('.galerie button');
if (klein.length) {
  const box = document.createElement('dialog'), gross = document.createElement('img'), zu = document.createElement('button');
  box.setAttribute('aria-label', 'Bild'); zu.type = 'button'; zu.className = 'knopf'; zu.textContent = 'Schließen'; box.append(gross, zu); document.body.append(box);
  klein.forEach(b => b.addEventListener('click', () => { const i = $('img', b); gross.src = i.src; gross.alt = i.alt; box.showModal(); }));
  box.addEventListener('click', e => { if (e.target !== gross) box.close(); });
}

// Gin-Flaschen: 17 Ansichten je Sorte, Ziehen oder Pfeiltasten drehen
const ANSICHTEN = 17, MITTE = 8;
$$('.flaschen canvas').forEach(c => {
  const g = c.getContext('2d'), bilder = Array(ANSICHTEN); let n = MITTE, zug = null;
  c.tabIndex = 0; c.setAttribute('role', 'slider'); c.setAttribute('aria-valuemin', 1); c.setAttribute('aria-valuemax', ANSICHTEN);
  const male = () => {
    let b = bilder[n]; for (let d = 1; !b && d < ANSICHTEN; d++) b = bilder[n - d] || bilder[n + d];
    g.clearRect(0, 0, c.width, c.height); if (b) g.drawImage(b, 0, 0, c.width, c.height);
    c.setAttribute('aria-valuenow', n + 1);
  };
  const drehe = v => { n = Math.max(0, Math.min(ANSICHTEN - 1, Math.round(v))); male(); };
  const hole = i => { const b = new Image(); b.onload = () => { bilder[i] = b; male(); }; b.src = `film/gin/${c.dataset.sorte}-${String(i).padStart(2, '0')}.webp`; };
  c.addEventListener('pointerdown', e => { zug = { x: e.clientX, n }; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => { if (zug) drehe(zug.n + (e.clientX - zug.x) / 12); });
  ['pointerup', 'pointercancel'].forEach(t => c.addEventListener(t, () => { zug = null; }));
  c.addEventListener('keydown', e => { const r = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (r) { e.preventDefault(); drehe(n + r); } });
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); [...bilder.keys()].sort((a, b) => Math.abs(a - MITTE) - Math.abs(b - MITTE)).forEach(hole); } }, { rootMargin: '600px' }).observe(c);
});

// Anfrage: baut eine fertige Mail
const form = $('#form');
if (form) {
  const MAIL = 'info@kehl-event.de';
  try { const w = sessionStorage.getItem('kehl-was'); if (w) { sessionStorage.removeItem('kehl-was'); $$('[name=was]', form).forEach(x => { x.checked = x.value === w; }); } } catch {}
  const h = new Date(); form.datum.min = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
  const text = () => {
    const f = new FormData(form), t = k => (f.get(k) || '').trim(), d = f.get('datum');
    const datum = d ? new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'noch offen';
    return ['Hallo Kehl-Event-Team,', '', `wir planen: ${t('anlass')}`, `Datum: ${datum}`, `Ort: ${t('ort') || 'noch offen'}`, `Gäste: ${t('gaeste') ? 'ca. ' + t('gaeste') : 'noch offen'}`, `Gewünscht: ${f.getAll('was').join(', ') || 'bitte beraten'}`, ...(t('telefon') ? [`Telefon: ${t('telefon')}`] : []), ...(t('notiz') ? ['', t('notiz')] : []), '', 'Viele Grüße', t('name')].join('\n');
  };
  const sag = t => { $('#meldung').textContent = t; };
  form.addEventListener('submit', e => {
    e.preventDefault();
    location.href = `mailto:${MAIL}?subject=${encodeURIComponent('Event-Anfrage: ' + form.anlass.value)}&body=${encodeURIComponent(text())}`;
    sag(`Dein Mailprogramm öffnet sich mit dem fertigen Text, bitte dort noch absenden. Falls nichts passiert, kopiere den Text und schick ihn an ${MAIL}.`);
  });
  $('#kopie').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text()); sag(`Kopiert. Jetzt in eine Mail an ${MAIL} einfügen.`); }
    catch { sag(`Kopieren geht hier leider nicht. Schreib uns an ${MAIL} oder ruf an: 0170 9320554.`); }
  });
}
}
