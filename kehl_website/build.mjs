// Setzt index.html und alle Unterseiten aus src/ zusammen. Aufruf: node build.mjs (ohne weitere Pakete)
import fs from 'node:fs';
import { FIRMA as F, LEISTUNGEN, KARTE, REELS, FRAGEN } from './src/daten.mjs';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const symbol = fs.readFileSync('src/logo.svg.txt', 'utf8').trim();
const groesse = JSON.parse(fs.readFileSync('src/bilder.json', 'utf8'));
const bild = (n, alt, r = '', mehr = 'loading="lazy"', sizes = '(max-width:900px) 100vw, 60vw') => { const [w, h] = groesse[n], k = groesse[n + '-k']; return `<img src="${r}img/${n}.webp"${k ? ` srcset="${r}img/${n}-k.webp ${k[0]}w, ${r}img/${n}.webp ${w}w" sizes="${sizes}"` : ''} width="${w}" height="${h}" alt="${esc(alt)}" ${mehr}>`; };
const ALT = { cocktails: 'Whisky Sour und rosa Gin-Cocktail vor Kehl´s Gin und Kupfershakern', bloody_mary: 'Bloody Mary im hohen Glas mit gewürztem Rand auf der Barmatte', lounge: 'Mobile Bar mit Leuchtwürfeln in einer Lounge in violettem Licht', barteam: 'Drei Barkeeper von Kehl Event hinter der Bar in blauem Licht', barkeeper: 'Barkeeper mit Kehl´s-Gin-Schürze schüttelt einen Cocktail in violettem Licht', latte: 'Milch fließt aus dem Kännchen in einen Cappuccino', salat: 'Teller mit gegrilltem Fleisch, Pilzen und buntem Salat', workshop: 'Küche mit vorbereiteter Cocktailstation, Obst und Gläsern', gin_echt: 'Drei Flaschen Kehl´s Gin mit Ausgießern an der Bar', team: 'Das Team von Kehl Event in einer Lounge', kehls: 'Svitlana und Sebastian Kehl', inside: 'Innenraum des Bar-Containers mit gelber Neonschrift und violettem Licht', red_cocktail: 'Roter Cocktail mit weißem Schaum und Thymianzweig', barkeeper2: 'Barkeeper reicht einen rosa Cocktail über die Theke', barista: 'Barista mit oranger Schürze an der Kaffeemaschine', schuesseln: 'Drei Schüsseln mit warmen Speisen', buffet: 'Warmes Buffet mit Chafing-Dishes und Tellerstapeln vor einem Industriefenster', drinks_line: 'Barkeeper bereitet mehrere Drinks vor', flower_bar: 'Mobile Theke mit Holzlamellen und Blumengirlande', hall: 'Gäste bei einer Firmenfeier in einer alten Industriehalle', miseenplace: 'Vorbereitete Bar mit Säften, Gläsern und Ballons', corridor: 'Eingang zu einer Veranstaltung in pinkem Licht', bar_licht: 'Beleuchtete mobile Doppelbar in einem Saal mit rotem Licht', container: 'Der echte Bar-Container von Kehl Event mit Neonschrift' };
LEISTUNGEN.forEach(l => { ALT[l.img] ??= l.alt; }); REELS.forEach(r => { ALT[r[0]] = r[4]; });

const kopf = (r, s) => `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>${esc(s.title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${esc(s.desc)}">
${s.leer ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${F.url}${s.slug ? s.slug + '/' : ''}">`}
<meta property="og:title" content="${esc(s.title)}"><meta property="og:description" content="${esc(s.desc)}"><meta property="og:type" content="website"><meta property="og:locale" content="de_DE"><meta property="og:image" content="${F.url}film/teilen.jpg">
<meta name="theme-color" content="#1c1426">
<link rel="icon" href="${r}img/logo.svg">
<link rel="preload" href="${r}fonts/mona-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${r}style.css">
<script>document.documentElement.classList.add('js')</script>
${s.daten ? `<script type="application/ld+json">${JSON.stringify(s.daten).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body${s.slug || s.leer ? ' class="unter"' : ''}>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">${symbol}</svg>
<a class="sprung" href="#inhalt">Zum Inhalt</a>
<header data-ton="nacht">
  <a class="marke" href="${r}index.html" aria-label="Kehl Event, Startseite"><svg aria-hidden="true"><use href="#kehl-logo"/></svg><b>Kehl Event</b></a>
  ${s.slug || s.leer ? '' : '<span class="uhr" aria-hidden="true">18:00 Uhr</span>'}
  <button id="burger" type="button" aria-expanded="false" aria-controls="menu">Menü</button>
  <nav id="menu" aria-label="Hauptmenü"><a href="${r}index.html#leistungen">Leistungen</a><a href="${r}index.html#referenzen">Referenzen</a><a href="${r}index.html#gin">Gin</a><a href="${r}index.html#team">Team</a><a class="knopf" href="${r}index.html#anfrage">Event anfragen</a></nav>
</header>
<main id="inhalt">
`;
const fuss = r => `</main>
<footer data-ton="nacht">
  <p class="gross">Bis bald an&nbsp;der&nbsp;Bar.</p>
  <div class="fuss">
    <address><a href="tel:${F.tel}">${F.mobil}</a><a href="mailto:${F.mail}">${F.mail}</a><span>Büro <a href="tel:${F.telFest}">${F.fest}</a></span></address>
    <p>kehl-event.de UG (haftungsbeschränkt)<br>Porzer Str. 25<br>53859 Niederkassel</p>
    <ul>${LEISTUNGEN.map(l => `<li><a href="${r}${l.slug}/index.html">${esc(l.name)}</a></li>`).join('')}</ul>
    <ul><li><a href="https://www.instagram.com/kehl_event/" target="_blank" rel="noopener">Instagram</a></li><li><a href="https://kehls-gin.de/" target="_blank" rel="noopener">Kehl´s Gin</a></li><li><a href="https://search.google.com/local/writereview?placeid=ChIJj9k0ej0gv0cR0hx3yjHOPu8" target="_blank" rel="noopener">Bewertung schreiben</a></li><li><a href="${r}impressum/index.html">Impressum</a></li><li><a href="${r}datenschutz/index.html">Datenschutz</a></li></ul>
  </div>
</footer>
<div class="leiste"><a href="tel:${F.tel}">Anrufen</a><a href="${r}index.html#anfrage">Event anfragen</a></div>
<script src="${r}js/app.js" defer></script>
</body>
</html>
`;
const FIRMA_LD = { '@context': 'https://schema.org', '@type': 'LocalBusiness', name: F.name, legalName: 'kehl-event.de UG (haftungsbeschränkt)', url: F.url, telephone: F.tel, email: F.mail, image: F.url + 'film/teilen.jpg', address: { '@type': 'PostalAddress', streetAddress: 'Porzer Str. 25', postalCode: '53859', addressLocality: 'Niederkassel', addressCountry: 'DE' }, sameAs: ['https://www.instagram.com/kehl_event/', 'https://kehls-gin.de/'], hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Leistungen', itemListElement: LEISTUNGEN.map(l => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: l.name, url: `${F.url}${l.slug}/` } })) } };
const schreibe = (p, t) => { fs.mkdirSync(p.replace(/[^/]+$/, '') || '.', { recursive: true }); fs.writeFileSync(p, t.replace(/[ \t]+$/gm, '')); };

// ---------- Startseite ----------
const chip = (art, name) => (v, i) => `<label><input id="${name}${i}" type="${art}" name="${name}" value="${esc(v[0])}"${v[2] ? ' checked' : ''}><span>${esc(v[1] || v[0])}</span></label>`;
const mosaik = ['hall', 'lounge', 'bloody_mary', 'flower_bar', 'inside', 'red_cocktail', 'barkeeper2', 'bar_licht'];
// Einstieg: jede Leistung mit ihrem Foto
const wand = [['Cocktails', 'cocktail-catering', 'drink_weiss', '40% 74%'], ['Fingerfood und Buffet', 'food-catering', 'vorspeisen', '50% 76%'], ['BBQ', 'bbq-catering', 'grillen', '60% 50%'], ['Barista', 'barista-catering', 'siebtraeger', '45% 50%'], ['Bar-Container', 'thebarcontainer', 'container', '52% 50%'], ['Gin-Workshops', 'workshops', 'gin_drink', '30% 50%'], ['Cook & Chill', 'cook-chill', 'workshop', '60% 50%']];
const teile = {
  WAND: wand.map(([, , n, pos], i) => bild(n, '', '', (i ? 'loading="lazy" fetchpriority="low"' : 'class="an" fetchpriority="high"') + ` style="object-position:${pos}"`, '(max-width:900px) 110vw, 74vw')).join(''),
  ANGEBOT: wand.map(([t, slug], i) => `<li><a href="${slug}/index.html"${i ? '' : ' class="an"'}>${esc(t)}</a></li>`).join(''),
  BILDER: LEISTUNGEN.map((l, i) => bild(l.img, '', '', `loading="lazy" style="object-position:${l.pos}"${i ? '' : ' class="an"'}`)).join(''),
  ZEILEN: LEISTUNGEN.map(l => `<li><a href="${l.slug}/index.html">${bild(l.img, '', '', `loading="lazy" style="object-position:${l.pos}"`)}<span><b>${esc(l.name)}</b><i>${esc(l.kurz)}</i></span><em>${esc(l.preis)}</em></a></li>`).join('\n'),
  REELS: REELS.map(([img, t, u, code, alt]) => `<li><a href="https://www.instagram.com/${code === 'DhOuU05N-Xb' ? 'p' : 'reel'}/${code}/" target="_blank" rel="noopener">${bild(img, alt)}<b>${esc(t)}</b><span>${esc(u)}</span></a></li>`).join('\n'),
  MOSAIK: mosaik.map(n => `<button type="button" class="m-${n}" aria-label="Bild vergrößern: ${esc(ALT[n])}">${bild(n, ALT[n])}</button>`).join('\n'),
  FRAGEN: FRAGEN.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n'),
  ANLASS: [['Firmenfeier', '', 1], ['Hochzeit'], ['Geburtstag'], ['Messe oder Tagung'], ['Etwas anderes']].map(chip('radio', 'anlass')).join(''),
  WAS: [['Mobile Bar'], ...LEISTUNGEN.map(l => [l.was, '', l.was === 'Cocktail-Catering'])].map(chip('checkbox', 'was')).join(''),
};
const start = fs.readFileSync('src/start.html', 'utf8').replace(/\{\{FOTO:(\w+):([^}]*)\}\}/g, (_, n, pos) => bild(n, ALT[n], '', 'loading="lazy"' + (pos ? ` style="object-position:${pos}"` : ''))).replace(/\{\{(\w+)\}\}/g, (_, k) => teile[k]);
schreibe('index.html', kopf('', { title: 'Kehl Event: Mobile Bar, Cocktail-Catering und Bar-Container in Bonn', desc: 'Mobile Bars, Barkeeper, Bar-Container, Cocktail-, Barista-, Food- und BBQ-Catering für Firmenfeier, Hochzeit und Messe im Raum Bonn. Jetzt Event anfragen.', slug: '', daten: [FIRMA_LD, { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FRAGEN.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] }) + start + fuss(''));

// ---------- Leistungsseiten (gleiche Adressen wie auf der alten Website) ----------
const R = '../';
LEISTUNGEN.forEach((l, i) => {
  const n = LEISTUNGEN[(i + 1) % LEISTUNGEN.length];
  schreibe(`${l.slug}/index.html`, kopf(R, { ...l, title: `${l.title} | Kehl Event`, daten: { '@context': 'https://schema.org', '@type': 'Service', name: l.name, description: l.desc, areaServed: 'Raum Bonn', provider: { '@type': 'LocalBusiness', name: F.name, telephone: F.tel, url: F.url } } }) + `
${l.slug === 'thebarcontainer' ? fs.readFileSync('src/fahrt.html', 'utf8') : `<section class="auftakt"><div><h1>${esc(l.h1)}</h1><p>${esc(l.kurz)}</p><p class="akt"><a class="knopf" data-was="${esc(l.was)}" href="${R}index.html#anfrage">${esc(l.name)} anfragen</a><a class="mehr" href="tel:${F.tel}">${F.mobil}</a></p></div>${bild(l.img, l.alt, R, `fetchpriority="high" style="object-position:${l.pos}"`)}</section>`}
<section class="inhalt"><div>${l.text.map(t => `<p>${esc(t)}</p>`).join('')}${l.link ? `<p><a class="mehr" href="${l.link[1]}">${esc(l.link[0])}</a></p>` : ''}</div>
${l.drin ? `<div><h2>Das ist dabei</h2><ul class="haken">${l.drin.map(d => `<li>${esc(d)}</li>`).join('')}</ul></div>` : ''}</section>
${l.bloecke ? `<section class="bloecke">${l.bloecke.map(([h, t]) => `<div><h2>${esc(h)}</h2><p>${esc(t)}</p></div>`).join('')}</section>` : ''}
${l.paket ? `<section class="paket"><div><h2>${esc(l.paket.name)}</h2><p>${esc(l.paket.text)}</p></div><p class="preis"><b>${esc(l.paket.preis)}</b> ${esc(l.paket.zusatz)}</p></section>` : ''}
${l.karte ? `<section class="getraenke"><h2>${esc(l.karteTitel)}</h2><div>${l.karte.map(([h, x]) => `<div><h3>${esc(h)}</h3><ul>${x.map(d => `<li>${esc(d)}</li>`).join('')}</ul></div>`).join('')}</div></section>` : ''}
<section class="paar">${l.bilder.map(b => bild(b, ALT[b], R, 'loading="lazy"', '(max-width:600px) 100vw, 50vw')).join('')}</section>
<section class="weiter"><h2>Wann feiert ihr?</h2><p class="akt"><a class="knopf" data-was="${esc(l.was)}" href="${R}index.html#anfrage">Event anfragen</a><a class="mehr" href="${R}${n.slug}/index.html">Weiter zu ${esc(n.name)}</a></p></section>
` + fuss(R));
});

// ---------- Getränkekarte ----------
schreibe('barcontainer-drinks/index.html', kopf(R, { slug: 'barcontainer-drinks', title: 'Vino & Spritz Karte | Kehl Event', desc: 'Weine, Spritz-Drinks und Longdrinks mit Kehl´s Gin an der Vino & Spritz Bar im Bar-Container.' }) + `
<section class="schlicht"><h1>Vino &amp; Spritz Karte</h1>
<h2>Wein</h2><p>Jeder Wein kostet 4,00 € (0,1 l), 7,00 € (0,2 l) oder 22,00 € (Flasche).</p>
<div class="spalten">${KARTE.wein.map(([h, x]) => `<div><h3>${esc(h)}</h3><ul>${x.map(([a, b]) => `<li><b>${esc(a)}</b> ${esc(b)}</li>`).join('')}</ul></div>`).join('')}</div>
<h2>Spritz und Longdrinks</h2><p>Jedes Glas (0,3 l) kostet 7,00 €.</p><ul class="lang">${KARTE.spritz.map(x => `<li><b>${esc(x)}</b></li>`).join('')}</ul>
<p class="akt"><a class="knopf" data-was="Bar-Container" href="${R}index.html#anfrage">Bar-Container anfragen</a></p></section>` + fuss(R));

// ---------- Rechtliches ----------
schreibe('impressum/index.html', kopf(R, { slug: 'impressum', title: 'Impressum | Kehl Event', desc: 'Impressum der kehl-event.de UG (haftungsbeschränkt), Niederkassel.' }) + `
<section class="schlicht"><h1>Impressum</h1><p><b>kehl-event.de UG (haftungsbeschränkt)</b><br>Event- &amp; Cocktailbar Solutions<br>Porzer Str. 25<br>53859 Niederkassel</p><p>Telefon: <a href="tel:${F.telFest}">${F.fest}</a><br>Mobil: <a href="tel:${F.tel}">${F.mobil}</a><br>E-Mail: <a href="mailto:${F.mail}">${F.mail}</a></p><p>Geschäftsführer: Sebastian Kehl<br>HRB 12174, Amtsgericht Siegburg</p><h2>Logistikzentrum</h2><p>kehl-event.de logistik<br>Rheidter Str. 52<br>53859 Niederkassel<br>Telefon: <a href="tel:+4922089910037">02208 9910037</a></p></section>` + fuss(R));
schreibe('datenschutz/index.html', kopf(R, { leer: true, title: 'Datenschutz | Kehl Event', desc: 'Datenschutzhinweise von Kehl Event.' }) + `
<!-- ENTWURF: vor dem Livegang rechtlich prüfen lassen und Hosting-Anbieter eintragen. -->
<section class="schlicht"><h1>Datenschutz</h1><p>Verantwortlich ist die kehl-event.de UG (haftungsbeschränkt), Porzer Str. 25, 53859 Niederkassel, <a href="mailto:${F.mail}">${F.mail}</a>.</p>
<h2>Diese Website</h2><p>Wir setzen keine Cookies und keine Analyse-Werkzeuge ein. Schriften, Bilder und Videos liegen auf unserem eigenen Server. Beim Aufruf verarbeitet der Hosting-Anbieter technisch nötige Daten wie IP-Adresse und Uhrzeit, damit die Seite ausgeliefert werden kann.</p>
<h2>Eure Anfrage</h2><p>Das Formular schickt nichts an unseren Server. Es öffnet euer Mailprogramm mit einem fertigen Text. Erst wenn ihr die Mail abschickt, bekommen wir eure Angaben. Wir nutzen sie, um die Anfrage zu bearbeiten.</p>
<h2>Links</h2><p>Unsere Beiträge auf Instagram sind nur verlinkt. Daten gehen erst an Instagram, wenn ihr einen Link antippt.</p>
<h2>Eure Rechte</h2><p>Ihr könnt Auskunft, Berichtigung, Löschung und Einschränkung verlangen, der Verarbeitung widersprechen und euch bei einer Datenschutz-Aufsichtsbehörde beschweren.</p></section>` + fuss(R));
schreibe('kontaktformular/index.html', `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Event anfragen | Kehl Event</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=../index.html#anfrage"></head><body><p><a href="../index.html#anfrage">Zum Anfrageformular</a></p></body></html>\n`);
const seiten = ['', ...LEISTUNGEN.map(l => l.slug + '/'), 'barcontainer-drinks/', 'impressum/'];
schreibe('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${seiten.map(s => `<url><loc>${F.url}${s}</loc></url>`).join('\n')}\n</urlset>\n`);
schreibe('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${F.url}sitemap.xml\n`);
console.log(seiten.length + 2, 'Seiten gebaut');
