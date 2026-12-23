// Kehl Event, ohne Fremdcode. Film beim Scrollen, Uhr, Galerie, Gin, Anfrage.
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lade = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

// ---------- Menü ----------
const kopf = $('header'), menu = $('#menu'), burger = $('#burger');
const setMenu = an => { menu.classList.toggle('on', an); kopf.classList.toggle('auf', an); burger.setAttribute('aria-expanded', an); burger.textContent = an ? 'Schließen' : 'Menü'; document.body.style.overflow = an ? 'hidden' : ''; };
burger.addEventListener('click', () => setMenu(!menu.classList.contains('on')));
menu.addEventListener('click', e => e.target.closest('a') && setMenu(false));
addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('on')) { setMenu(false); burger.focus(); } });
matchMedia('(min-width:901px)').addEventListener('change', () => setMenu(false));

// Auf Unterseiten merken, was angefragt werden soll
$$('[data-was]').forEach(a => a.addEventListener('click', () => { try { sessionStorage.setItem('kehl-was', a.dataset.was); } catch {} }));

const start = $('#start'), fahrt = $('#fahrt');
if (fahrt) {
  // ---------- Film: Klappe geht beim Laden auf, danach fährt das Scrollen die Kamera an die Theke ----------
  const buehne = $('.buehne', fahrt), canvas = $('canvas', buehne), c = canvas.getContext('2d');
  const titel = $('.titel', buehne), takte = $$('.takte p', buehne);
  const BILDER = 42, hoch = matchMedia('(max-aspect-ratio:4/5)');
  let art = '', bilder = [], jetzt = 0, gemalt = -1, video = null, ende = null;
  const passend = () => (hoch.matches ? 'hoch' : 'quer');
  const holeBilder = async () => {
    const a = passend(); if (a === art) return;
    art = a; bilder = []; ende = null; gemalt = -1;
    const nr = [...Array(BILDER).keys()].sort((x, y) => (x % 4) - (y % 4) || x - y);           // erst grob, dann fein
    for (let i = 0; i < nr.length; i += 6) {
      await Promise.all(nr.slice(i, i + 6).map(n => lade(`../film/${a}/${String(n).padStart(2, '0')}.webp`).then(b => { if (a === art) bilder[n] = b; }).catch(() => {})));
      if (a !== art) return;
      gemalt = -1;
    }
    lade(`../film/${a}-drink.webp`).then(b => { if (a === art) { ende = b; gemalt = -1; } }).catch(() => {});
  };
  const naechstes = n => { for (let d = 0; d < BILDER; d++) { if (bilder[n - d]) return bilder[n - d]; if (bilder[n + d]) return bilder[n + d]; } };
  const male = (b, alpha = 1) => {
    const s = Math.max(canvas.width / b.naturalWidth, canvas.height / b.naturalHeight), w = b.naturalWidth * s, h = b.naturalHeight * s;
    c.globalAlpha = alpha; c.drawImage(b, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  };
  const oeffne = () => {
    if (ruhig || scrollY > 40) return;
    const v = document.createElement('video');
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto', src: `../film/${passend()}-auf.mp4` });
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    const weg = () => { v.remove(); if (video === v) video = null; };
    v.addEventListener('playing', () => v.classList.add('da'), { once: true });
    v.addEventListener('ended', () => { v.style.transition = 'opacity .5s'; v.classList.remove('da'); setTimeout(weg, 550); });
    v.addEventListener('error', weg);
    $('.offen', buehne).after(v); video = v;
    v.play().catch(weg);
  };
  const takt = () => {
    const weg = Math.max(1, fahrt.offsetHeight - innerHeight), p = klemme(scrollY / weg), f = klemme((p - 0.03) / 0.85);
    if (scrollY < fahrt.offsetHeight + 100) {
      jetzt += (f - jetzt) * 0.18; if (Math.abs(f - jetzt) < 0.0004) jetzt = f;
      const an = jetzt > 0.001 && bilder.some(Boolean);
      if (an && video) { video.remove(); video = null; }
      const d = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(buehne.clientWidth * d), h = Math.round(buehne.clientHeight * d);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gemalt = -1; }
      canvas.classList.toggle('da', an);
      if (an && gemalt !== jetzt) {
        const x = jetzt * (BILDER - 1), n = Math.floor(x), r = x - n, a = naechstes(n), b = bilder[n + 1];
        male(a); if (b && r > 0.02) male(b, r);
        if (ende && jetzt > 0.985) male(ende, (jetzt - 0.985) / 0.015);
        gemalt = jetzt;
      }
      const t = klemme(1 - p / 0.09);
      titel.style.opacity = t; titel.style.visibility = t ? '' : 'hidden'; titel.style.transform = `translateY(${(t - 1) * 30}px)`;
      [[0.13, 0.36], [0.42, 0.64], [0.72, 1.1]].forEach(([a, b], i) => {
        const o = klemme(Math.min((p - a) / 0.05, (b - p) / 0.05)), e = takte[i];
        e.style.opacity = o; e.style.visibility = o ? 'visible' : 'hidden';
      });
    }
    requestAnimationFrame(takt);
  };
  if (!ruhig) {
    oeffne(); requestAnimationFrame(takt);
    (document.readyState === 'complete' ? Promise.resolve() : new Promise(r => addEventListener('load', r, { once: true }))).then(holeBilder);
    hoch.addEventListener('change', holeBilder);
  }
}

if (start) {
  // ---------- Einstieg: Fotos wechseln mit den Leistungen ----------
  const wand = $('.bilderwand'), fotos = $$('img', wand), namen7 = $$('.angebot a'), halt = $('.halt');
  let da = 0, uhrwerk = 0, steht = ruhig;
  const zeigeFoto = n => {
    if (n === da) return;
    const los = () => { if (n === da) return; wand.classList.add('laeuft'); fotos.forEach((f, i) => f.classList.toggle('vor', i === da)); fotos[da].classList.remove('an'); namen7[da].classList.remove('an'); da = n; fotos[n].classList.remove('vor'); void fotos[n].offsetWidth; fotos[n].classList.add('an'); namen7[n].classList.add('an'); };
    fotos[n].loading = 'eager'; (fotos[n].decode ? fotos[n].decode() : Promise.resolve()).then(los, los);
  };
  const weiter = () => { clearInterval(uhrwerk); if (!steht) uhrwerk = setInterval(() => { if (!document.hidden && scrollY < innerHeight * 0.6) zeigeFoto((da + 1) % fotos.length); }, 3600); };
  namen7.forEach((a, i) => ['pointerenter', 'focus'].forEach(t => a.addEventListener(t, e => { if (e.pointerType === 'touch') return; clearInterval(uhrwerk); zeigeFoto(i); })));
  ['pointerleave', 'focusout'].forEach(t => $('.angebot ul').addEventListener(t, weiter));
  if (!ruhig) { halt.hidden = false; halt.addEventListener('click', () => { steht = !steht; halt.textContent = steht ? 'Bilder weiter' : 'Bilder anhalten'; weiter(); }); weiter(); }

  // ---------- Bar-Container klappt auf, sobald man bei ihm ankommt ----------
  const klappe = $('.klappe');
  if (!ruhig) {
    const v = document.createElement('video'), hoch = matchMedia('(max-aspect-ratio:4/5)').matches;
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto' }); ['muted', 'playsinline'].forEach(x => v.setAttribute(x, '')); v.setAttribute('aria-hidden', 'true');
    v.addEventListener('error', () => v.remove());
    v.addEventListener('ended', () => { v.classList.remove('da'); setTimeout(() => v.remove(), 400); });
    new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); v.src = `film/${hoch ? 'hoch' : 'quer'}-auf.mp4`; v.addEventListener('loadeddata', () => v.classList.add('da'), { once: true }); $('picture', klappe).after(v); } }, { rootMargin: '100% 0px' }).observe(klappe);
    new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); v.play().catch(() => v.remove()); } }, { threshold: 0.6 }).observe(klappe);
  }

  // ---------- Uhr und Kopfzeile laufen mit dem Abend ----------
  const uhr = $('.uhr'), leiste = $('.leiste'), teile = [...$$('[data-zeit]'), $('footer')];
  const min = s => { const [h, m] = s.split(':').map(Number); return (h < 9 ? h + 24 : h) * 60 + m; };
  let wartet = false;
  const stand = () => {
    wartet = false;
    let da = teile[0];
    for (const t of teile) if (t.getBoundingClientRect().top <= 72) da = t;
    kopf.dataset.ton = da.dataset.ton; kopf.classList.toggle('fest', da.id === 'kurz' || da.id === 'bilder');
    if (da.dataset.zeit) {
      const [a, b] = da.dataset.zeit.split(',').map(min), i = teile.indexOf(da), r = da.getBoundingClientRect();
      const hoehe = da.classList.contains('szene') ? (teile[i + 1].getBoundingClientRect().top <= 72 ? 1 : klemme(1 - teile[i + 1].getBoundingClientRect().top / innerHeight)) : klemme(-r.top / Math.max(1, r.height - 72));
      const m = Math.round((a + (b - a) * hoehe) / (da === start ? 1 : 5)) * (da === start ? 1 : 5);
      uhr.textContent = `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')} Uhr`;
    }
    const f = $('#anfrage').getBoundingClientRect();
    leiste.classList.toggle('weg', teile[1].getBoundingClientRect().top > innerHeight * 0.5 || (f.top < innerHeight * 0.7 && f.bottom > innerHeight * 0.4));
  };
  addEventListener('scroll', () => { if (!wartet) { wartet = true; requestAnimationFrame(stand); } }, { passive: true });
  addEventListener('resize', stand); stand();

  // ---------- Leistungen: Bild wechselt mit der Zeile ----------
  const rahmen = $$('.rahmen img');
  $$('.wahl li a').forEach((a, i) => ['pointerenter', 'focus'].forEach(e => a.addEventListener(e, () => rahmen.forEach((b, n) => b.classList.toggle('an', n === i)))));

  // ---------- Referenzen seitlich blättern ----------
  const reels = $('.reels'), schub = r => reels.scrollBy({ left: r * ($('li', reels).offsetWidth + 20), behavior: ruhig ? 'auto' : 'smooth' });
  $$('[data-schub]').forEach(b => b.addEventListener('click', () => schub(+b.dataset.schub)));

  // ---------- Bilder groß ansehen ----------
  const box = document.createElement('dialog'), gross = document.createElement('img'), zu = document.createElement('button');
  box.setAttribute('aria-label', 'Bild'); zu.type = 'button'; zu.className = 'knopf'; zu.textContent = 'Schließen'; box.append(gross, zu); document.body.append(box);
  $$('.mosaik button').forEach(b => b.addEventListener('click', () => { const i = $('img', b); gross.src = i.src; gross.alt = i.alt; box.showModal(); }));
  box.addEventListener('click', e => { if (e.target !== gross) box.close(); });

  // ---------- Gin: Flasche drehen ----------
  const gin = $('#gin'), gc = $('canvas', gin), g = gc.getContext('2d'), regler = $('#dreh'), FL = 17;
  const farben = [['#f26f21', '#1c1426'], ['#8ad2ba', '#1c1426'], ['#8f2f39', '#ffffff']], namen = ['Dry', 'Mediterranean', 'Sloe'], flaschen = [[], [], []];
  let sorte = 1, zug = null;
  const zeige = () => {
    const satz = flaschen[sorte], n = +regler.value; let b = satz[n];
    for (let d = 1; !b && d < FL; d++) b = satz[n - d] || satz[n + d];
    g.clearRect(0, 0, gc.width, gc.height); if (b) g.drawImage(b, 0, 0, gc.width, gc.height);
  };
  const holeSorte = s => { if (flaschen[s].length) return; flaschen[s] = Array(FL); [...Array(FL).keys()].sort((a, b) => Math.abs(a - 8) - Math.abs(b - 8)).forEach(n => lade(`film/gin/${s}-${String(n).padStart(2, '0')}.webp`).then(b => { flaschen[s][n] = b; if (s === sorte) zeige(); }).catch(() => {})); };
  const waehle = s => {
    sorte = s; gin.dataset.sorte = s; holeSorte(s); zeige(); gc.setAttribute('aria-label', `Flasche Kehl´s Gin ${namen[s]}`);
    [gin, kopf].forEach(e => { e.style.setProperty('--gin', farben[s][0]); e.style.setProperty('--ginSchrift', farben[s][1]); });
    $$('.sorten button').forEach((b, i) => b.setAttribute('aria-pressed', i === s)); $$('.sorte p').forEach((p, i) => { p.hidden = i !== s; });
  };
  $$('.sorten button').forEach((b, i) => b.addEventListener('click', () => waehle(i)));
  regler.addEventListener('input', zeige);
  gc.addEventListener('pointerdown', e => { zug = { x: e.clientX, v: +regler.value }; gc.setPointerCapture(e.pointerId); });
  gc.addEventListener('pointermove', e => { if (zug) { regler.value = zug.v + (e.clientX - zug.x) / 16; zeige(); } });
  ['pointerup', 'pointercancel'].forEach(t => gc.addEventListener(t, () => { zug = null; }));
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); waehle(1); } }, { rootMargin: '800px' }).observe(gin);

  // ---------- Anfrage: Formular links, Bon rechts ----------
  const MAIL = 'info@kehl-event.de', form = $('#form'), bon = $('#bon');
  try { const w = sessionStorage.getItem('kehl-was'); if (w) { sessionStorage.removeItem('kehl-was'); $$('[name=was]', form).forEach(x => { x.checked = x.value === w; }); } } catch {}
  const h = new Date(); form.datum.min = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
  const lies = () => {
    const f = new FormData(form), d = f.get('datum'), t = k => (f.get(k) || '').trim();
    return { anlass: f.get('anlass'), viele: +f.get('gaeste'), ort: t('ort'), name: t('name'), telefon: t('telefon'), notiz: t('notiz'), was: f.getAll('was'),
      datum: d ? new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : '' };
  };
  const zahl = v => (v >= 2000 ? 'über 2000' : `ca. ${v}`);
  const neu = () => {
    const v = lies(); $('#zahl').textContent = v.viele >= 2000 ? '2000+' : v.viele;
    const setze = (k, t) => { const e = $(`[data-b=${k}]`, bon); e.textContent = t || 'noch offen'; e.classList.toggle('offenes', !t); };
    setze('anlass', v.anlass); setze('datum', v.datum); setze('ort', v.ort); setze('gaeste', zahl(v.viele)); setze('name', v.name);
    $('ul', bon).replaceChildren(...(v.was.length ? v.was : ['Noch nichts ausgewählt']).map(w => { const li = document.createElement('li'); li.textContent = w; return li; }));
  };
  form.addEventListener('input', neu); form.addEventListener('change', neu); neu();
  const text = () => {
    const v = lies();
    return ['Hallo Kehl-Event-Team,', '', `wir planen: ${v.anlass}`, `Datum: ${v.datum || 'noch offen'}`, `Ort: ${v.ort || 'noch offen'}`, `Gäste: ${zahl(v.viele)}`, `Gewünscht: ${v.was.join(', ') || 'bitte beraten'}`, ...(v.telefon ? [`Telefon: ${v.telefon}`] : []), ...(v.notiz ? ['', v.notiz] : []), '', 'Viele Grüße', v.name].join('\n');
  };
  const sag = t => { $('#meldung').textContent = t; };
  form.addEventListener('submit', e => {
    e.preventDefault();
    location.href = `mailto:${MAIL}?subject=${encodeURIComponent('Event-Anfrage: ' + lies().anlass)}&body=${encodeURIComponent(text())}`;
    sag(`Dein Mailprogramm öffnet sich mit dem fertigen Text. Bitte dort noch absenden. Nichts passiert? Dann kopiere den Text und schick ihn an ${MAIL}.`);
  });
  $('#kopie').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text()); sag(`Kopiert. Füg den Text in eine Mail an ${MAIL} ein.`); }
    catch { sag(`Kopieren ist hier gesperrt. Schreib uns an ${MAIL} oder ruf an: 0170 9320554.`); }
  });
}
}
