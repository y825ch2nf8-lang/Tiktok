// Kehl Event: Kopf und Menü, Referenzen blättern, Bilder groß ansehen, Aufbau, Gin-Flaschen drehen, Anfrage als Mail
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches, zwischen = (v, a, b) => Math.max(a, Math.min(b, v));

// Kopf: auf dem Startbild durchsichtig, danach weiß. Runter blendet ihn aus, hoch holt ihn zurück
const kopf = $('.kopf'), start = $('.start'), menu = $('#menu'), burger = $('#burger'), mit = $('.mit');
{
  let vorher = scrollY, wartet = false;
  const lage = () => {
    wartet = false; const y = Math.max(0, scrollY);
    kopf.classList.toggle('fest', !!start && y > start.offsetHeight - kopf.offsetHeight);
    if (y < 90) { kopf.classList.remove('weg'); vorher = y; } else if (Math.abs(y - vorher) > 6) { kopf.classList.toggle('weg', y > vorher); vorher = y; }
  };
  kopf.classList.add('kleb'); lage();
  addEventListener('scroll', () => { if (!wartet) { wartet = true; requestAnimationFrame(lage); } }, { passive: true });
}
const setMenu = an => { kopf.classList.toggle('auf', an); burger.setAttribute('aria-expanded', an); burger.textContent = an ? 'Schließen' : 'Menü'; document.documentElement.style.overflow = an ? 'hidden' : ''; };
burger.addEventListener('click', () => setMenu(!kopf.classList.contains('auf')));
menu.addEventListener('click', e => { if (e.target.closest('a')) { setMenu(false); mit.classList.add('zu'); } });
matchMedia('(min-width:1001px)').addEventListener('change', () => setMenu(false));
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (kopf.classList.contains('auf')) { setMenu(false); burger.focus(); } else mit.classList.add('zu'); });
// Vorschaubild zur Leistung, erst beim Öffnen geladen
{
  const bild = new Image(), zeig = a => { bild.src = a.dataset.bild; if (!bild.isConnected) $('.feld').append(bild); }; bild.alt = '';
  ['pointerenter', 'focusin'].forEach(t => mit.addEventListener(t, () => { if (!bild.src) zeig($('.feld a')); }));
  ['pointerleave', 'focusout'].forEach(t => mit.addEventListener(t, e => { if (!mit.contains(e.relatedTarget)) mit.classList.remove('zu'); }));
  $$('.feld a').forEach(a => ['pointerenter', 'focus'].forEach(t => a.addEventListener(t, () => zeig(a))));
}

// Auf Unterseiten merken, was angefragt werden soll
$$('[data-was]').forEach(a => a.addEventListener('click', () => { try { sessionStorage.setItem('kehl-was', a.dataset.was); } catch {} }));

// Referenzen: Knöpfe zum Blättern
const reels = $('.reels');
if (reels) {
  const p = document.createElement('p'), knopf = (name, d) => `<button type="button" aria-label="${name}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.75" d="${d}"/></svg></button>`;
  p.innerHTML = knopf('Zurück', 'm15 5-7 7 7 7') + knopf('Weiter', 'm9 5 7 7-7 7'); $('.titel').append(p);
  const [l, r] = $$('button', p), stand = () => { l.disabled = reels.scrollLeft < 8; r.disabled = reels.scrollLeft > reels.scrollWidth - reels.clientWidth - 8; };
  const blaettern = d => reels.scrollBy({ left: d * 2 * (reels.children[1].offsetLeft - reels.children[0].offsetLeft), behavior: ruhig ? 'auto' : 'smooth' });
  l.addEventListener('click', () => blaettern(-1)); r.addEventListener('click', () => blaettern(1));
  reels.addEventListener('scroll', stand, { passive: true }); new ResizeObserver(stand).observe(reels);
}

// Bilder groß ansehen: Knöpfe, Pfeiltasten oder wischen
const klein = $$('.galerie button');
if (klein.length) {
  const box = document.createElement('dialog'); let n = 0, x0 = null;
  box.setAttribute('aria-label', 'Bilder');
  box.innerHTML = '<p><span></span><button type="button">Schließen</button></p><img alt=""><p><button type="button">Vorheriges</button><button type="button">Nächstes</button></p>'; document.body.append(box);
  const gross = $('img', box), zahl = $('span', box), [zu, vor, nach] = $$('button', box);
  const zeig = i => { n = (i + klein.length) % klein.length; const b = $('img', klein[n]); gross.src = b.getAttribute('src'); gross.alt = b.alt; zahl.textContent = `${n + 1} von ${klein.length}`; };
  klein.forEach((b, i) => b.addEventListener('click', () => { zeig(i); box.showModal(); }));
  zu.addEventListener('click', () => box.close()); vor.addEventListener('click', () => zeig(n - 1)); nach.addEventListener('click', () => zeig(n + 1));
  box.addEventListener('keydown', e => { const r = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (r) { e.preventDefault(); zeig(n + r); } });
  gross.draggable = false; gross.style.touchAction = 'pan-y pinch-zoom';
  gross.addEventListener('pointerdown', e => { x0 = e.clientX; });
  gross.addEventListener('pointerup', e => { const d = e.clientX - (x0 ?? e.clientX); x0 = null; if (Math.abs(d) > 40) zeig(n + (d < 0 ? 1 : -1)); });
  box.addEventListener('close', () => klein[n].focus());
}

// Aufbau der Bar: Bildfolge, die dem Scrollen folgt
const bau = $('#aufbau');
if (bau && !ruhig && !navigator.connection?.saveData) {
  // 239 Zeitpunkte: überall jeder zweite, an schnellen Stellen jeder
  const LETZT = 238, K = [...Array(LETZT + 1).keys()].filter(k => k % 2 === 0 || k < 30 || (k > 77 && k < 122) || (k > 164 && k < 212));
  const AB = [0, .33, .55, .695, .9], satz = { q: [], h: [] }, c = document.createElement('canvas'), g = c.getContext('2d'), li = $$('li', bau), lauf = document.createElement('div');
  let art = 'q', ist = 0, laeuft = false, nah = false, zuletzt = '', uhr = 0;
  bau.classList.add('film'); c.setAttribute('aria-hidden', 'true'); $('.buehne', bau).prepend(c);
  lauf.className = 'lauf'; lauf.setAttribute('aria-hidden', 'true'); lauf.innerHTML = '<i></i>'.repeat(AB.length); $('ol', bau).after(lauf);
  const weiter = () => { if (!laeuft) { laeuft = true; uhr = performance.now(); requestAnimationFrame(schritt); } };
  // erst grob über die ganze Länge laden, dann die Lücken füllen
  const lade = () => {
    const a = art, s = satz[a]; if (!nah || s.start) return; s.start = true;
    const folge = [LETZT, 0]; for (const w of [32, 16, 8, 4, 2, 1]) for (const k of K) if (k % w === 0 && !folge.includes(k)) folge.push(k);
    const kette = () => {
      const i = folge.shift(); if (i === undefined) return;
      const b = new Image(); b.src = `film/aufbau/${a}-${String(i).padStart(3, '0')}.webp`;
      b.decode().then(() => { s[i] = b; zuletzt = ''; weiter(); }, () => {}).then(kette);
    };
    for (let k = 0; k < 6; k++) kette();
  };
  const male = () => {
    const s = satz[art], n = Math.round(ist * LETZT); let b = s[n]; for (let d = 1; !b && d <= LETZT; d++) b = s[n - d] || s[n + d];
    const W = c.width, H = c.height, merk = b && b.src + W + 'x' + H; if (!b || zuletzt === merk) return; zuletzt = merk;
    // Querformat: füllt die Breite, bei hohen Fenstern bis zu 12 % größer. Hochformat: steht auf der Leiste unten
    const bw = b.naturalWidth, bh = b.naturalHeight, f = W / bw * (art === 'q' ? zwischen(H / bh / (W / bw), 1, 1.12) : 1), w = bw * f, h = bh * f, x = (W - w) / 2;
    const y = art === 'q' ? (H - h) * (H < h ? .4 : .7) + H * .045 : H * .95 - h - 57 * W / c.clientWidth;
    // Hintergrund oben und unten mit der Randzeile verlängern
    if (y > 0) g.drawImage(b, 0, 0, bw, 1, x, 0, w, y + 1);
    if (y + h < H) g.drawImage(b, 0, bh - 1, bw, 1, x, y + h - 1, w, H - y - h + 1);
    g.drawImage(b, x, y, w, h);
  };
  const schritt = jetzt => {
    const r = bau.getBoundingClientRect(), z = zwischen(-r.top / (r.height - innerHeight) * 1.06, 0, 1);
    const dt = zwischen(jetzt - uhr, 8, 50); ist += (z - ist) * (1 - Math.exp(-dt / 110)); if (Math.abs(z - ist) < .0006) ist = z;
    male(); let k = 0; AB.forEach((a, i) => { if (ist >= a) k = i; });
    li.forEach((l, i) => { l.classList.toggle('an', i === k); lauf.children[i].style.setProperty('--p', zwischen((ist - AB[i]) / ((AB[i + 1] ?? 1) - AB[i]), 0, 1).toFixed(3)); });
    laeuft = false; if (ist !== z) weiter();
  };
  const mass = () => { const p = Math.min(devicePixelRatio || 1, 2); c.width = Math.round(c.clientWidth * p); c.height = Math.round(c.clientHeight * p); art = innerWidth > innerHeight ? 'q' : 'h'; zuletzt = ''; lade(); weiter(); };
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); nah = true; lade(); } }, { rootMargin: '1200px' }).observe(bau);
  addEventListener('scroll', weiter, { passive: true }); new ResizeObserver(mass).observe(c);
}

// Gin-Flaschen: 17 Ansichten je Sorte. Ziehen (rollt aus) oder Pfeiltasten drehen
const ANSICHTEN = 17, MITTE = 8;
$$('.flaschen canvas').forEach(c => {
  const g = c.getContext('2d'), bilder = Array(ANSICHTEN); let n = MITTE, zug = null, lauf = 0;
  c.tabIndex = 0; c.setAttribute('role', 'slider'); c.setAttribute('aria-valuemin', 1); c.setAttribute('aria-valuemax', ANSICHTEN);
  const male = () => {
    const m = Math.round(n); let b = bilder[m]; for (let d = 1; !b && d < ANSICHTEN; d++) b = bilder[m - d] || bilder[m + d];
    g.clearRect(0, 0, c.width, c.height); if (b) g.drawImage(b, 0, 0, c.width, c.height);
    c.setAttribute('aria-valuenow', m + 1);
  };
  const drehe = v => { const alt = Math.round(n); n = zwischen(v, 0, ANSICHTEN - 1); if (Math.round(n) !== alt) male(); };
  const hole = i => { const b = new Image(); b.src = `film/gin/${c.dataset.sorte}-${String(i).padStart(2, '0')}.webp`; return b.decode().then(() => { bilder[i] = b; male(); }, () => {}); };
  const gleite = (von, nach, ms) => {
    let t0 = null; cancelAnimationFrame(lauf);
    const s = t => { t0 ??= t; const p = zwischen((t - t0) / ms, 0, 1); drehe(von + (nach - von) * (1 - (1 - p) ** 4)); if (p < 1) lauf = requestAnimationFrame(s); };
    lauf = requestAnimationFrame(s);
  };
  c.addEventListener('pointerdown', e => { cancelAnimationFrame(lauf); zug = { x: e.clientX, n, v: 0, lx: e.clientX, lt: e.timeStamp }; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => {
    if (!zug) return; const dt = e.timeStamp - zug.lt;
    if (dt > 0) { zug.v = zug.v * .4 + (e.clientX - zug.lx) / dt * .6; zug.lx = e.clientX; zug.lt = e.timeStamp; }
    drehe(zug.n + (e.clientX - zug.x) / 14);
  });
  ['pointerup', 'pointercancel'].forEach(t => c.addEventListener(t, e => { if (zug && !ruhig && Math.abs(zug.v) > .12 && e.timeStamp - zug.lt < 80) gleite(n, zwischen(n + zug.v * 9, 0, ANSICHTEN - 1), 900); zug = null; }));
  c.addEventListener('keydown', e => { const r = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (r) { e.preventDefault(); cancelAnimationFrame(lauf); drehe(Math.round(n) + r); } });
  const alle = [...bilder.keys()].sort((a, b) => Math.abs(a - MITTE) - Math.abs(b - MITTE)); let da = null;
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); da = hole(alle.shift()).then(() => Promise.all(alle.map(hole))); } }, { rootMargin: '900px' }).observe(c);
  // dreht sich einmal nach vorn, wenn sie ins Bild kommt: zeigt, dass man sie drehen kann
  if (!ruhig) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); Promise.resolve(da).then(() => { if (!zug && n === MITTE) gleite(2, MITTE, 1500); }); } }, { threshold: .45 }).observe(c);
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
