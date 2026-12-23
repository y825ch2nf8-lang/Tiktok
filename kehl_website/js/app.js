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

// Aufbau der Bar: Bildfolge, die dem Scrollen folgt
const bau = $('#aufbau');
if (bau && !matchMedia('(prefers-reduced-motion:reduce)').matches && !navigator.connection?.saveData) {
  const ANZ = 120, AB = [0, .33, .55, .695, .9], satz = { q: [], h: [] }, c = document.createElement('canvas'), g = c.getContext('2d'), li = $$('li', bau);
  let art = 'q', ist = 0, laeuft = false, nah = false, zuletzt = '', uhr = 0;
  bau.classList.add('film'); c.setAttribute('aria-hidden', 'true'); $('.buehne', bau).prepend(c);
  const weiter = () => { if (!laeuft) { laeuft = true; uhr = performance.now(); requestAnimationFrame(schritt); } };
  // erst grob über die ganze Länge laden, dann die Lücken füllen
  const lade = () => {
    const a = art, s = satz[a]; if (!nah || s.start) return; s.start = true;
    const folge = [0, ANZ - 1]; for (const w of [16, 8, 4, 2, 1]) for (let i = 0; i < ANZ; i += w) if (!folge.includes(i)) folge.push(i);
    const kette = () => {
      const i = folge.shift(); if (i === undefined) return;
      const b = new Image(); b.src = `film/aufbau/${a}-${String(i).padStart(2, '0')}.webp`;
      b.decode().then(() => { s[i] = b; zuletzt = ''; weiter(); }, () => {}).then(kette);
    };
    for (let k = 0; k < 6; k++) kette();
  };
  const male = () => {
    const s = satz[art], f = ist * (ANZ - 1), n = Math.floor(f + 1e-6), f2 = s[n] && s[n + 1] ? Math.round((f - n) * 20) / 20 : 0; let b = s[n]; for (let d = 1; !b && d < ANZ; d++) b = s[n - d] || s[n + d];
    const W = c.width, H = c.height, merk = b && b.src + f2 + ' ' + W + 'x' + H; if (!b || zuletzt === merk) return; zuletzt = merk;
    const bw = b.naturalWidth, bh = b.naturalHeight, h = W * bh / bw, y = art === 'q' ? (H - h) * (H < h * .7 ? .35 : H < h ? .7 : .5) : H - h - 57 * W / c.clientWidth;
    // Hintergrund oben und unten mit der Randzeile verlängern
    if (y > 0) g.drawImage(b, 0, 0, bw, 1, 0, 0, W, y + 1);
    if (y + h < H) g.drawImage(b, 0, bh - 1, bw, 1, 0, y + h - 1, W, H - y - h + 1);
    g.drawImage(b, 0, y, W, h);
    // zwischen zwei Bildern weich überblenden
    if (f2 > 0) { g.globalAlpha = f2; g.drawImage(s[n + 1], 0, y, W, h); g.globalAlpha = 1; }
  };
  const schritt = jetzt => {
    // Ziel ist immer ein ganzes Bild, damit es im Stillstand scharf steht
    const r = bau.getBoundingClientRect(), z = Math.round(Math.max(0, Math.min(1, -r.top / (r.height - innerHeight) * 1.06)) * (ANZ - 1)) / (ANZ - 1);
    const dt = Math.max(8, Math.min(50, jetzt - uhr)); ist += (z - ist) * (1 - Math.exp(-dt / 110)); if (Math.abs(z - ist) < .0006) ist = z;
    male(); let k = 0; AB.forEach((a, i) => { if (ist >= a) k = i; }); li.forEach((l, i) => l.classList.toggle('an', i === k));
    laeuft = false; if (ist !== z) weiter();
  };
  const mass = () => { const p = Math.min(devicePixelRatio || 1, 2); c.width = Math.round(c.clientWidth * p); c.height = Math.round(c.clientHeight * p); art = innerWidth > innerHeight ? 'q' : 'h'; zuletzt = ''; lade(); weiter(); };
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); nah = true; lade(); } }, { rootMargin: '1200px' }).observe(bau);
  addEventListener('scroll', weiter, { passive: true }); new ResizeObserver(mass).observe(c);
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
