// Rechnen, Barcodes und gespeicherte Daten – läuft mit: node tests/unit.mjs
import assert from 'node:assert/strict';
const mem = {}; globalThis.localStorage = {getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; }};
globalThis.window ??= globalThis;
const m = await import('../js/money.js'), s = await import('../js/store.js');
let n = 0; const eq = (a, b, t) => { assert.deepEqual(a, b, t); n++; }, ok = (v, t) => eq(!!v, true, t), sp = x => x.replace(/\u00a0|\u202f/g, ' ');

eq(sp(m.euro(0)), '0,00 €'); eq(sp(m.euro(5)), '0,05 €'); eq(sp(m.euro(123456)), '1.234,56 €'); eq(sp(m.short(2000)), '20 €'); eq(sp(m.short(1650)), '16,50 €');
eq(m.num('35,50'), 35.5); eq(m.num('1.29'), 1.29); eq(m.num(' 12 '), 12);
const cart = [{c: 129, q: 3, saved: 0}, {c: 10, q: 1, saved: 20}, {c: 20, q: 2, saved: 5}, {c: 0, q: 1}];
eq(m.sum(cart), 387 + 10 + 40, 'Summe in Cent, keine Rundungsfehler'); eq(m.pieces(cart), 7); eq(m.savings(cart), 30, 'Ersparnis mal Menge');
eq(m.sum(Array.from({length: 1000}, () => ({c: 10, q: 1}))), 10000);
const st = (t, l) => m.budget(t, l).state;
eq([st(0, 2000), st(1599, 2000), st(1600, 2000), st(1999, 2000), st(2000, 2000), st(2001, 2000), st(5, null)], ['safe', 'safe', 'near', 'near', 'full', 'over', 'none'], 'Rot erst wirklich über dem Limit');
eq(m.budget(2185, 2000).left, -185);
const c = (a, b) => m.compare([a, b]), P = (p, mm, u) => ({n: '', p, m: mm, u});
let r = c(P('1,99', '250', 'g'), P('2,99', '500', 'g')); eq([r.winner, r.percent, r.saved], [1, 25, 99]); eq(r.per.map(x => +x.toFixed(2)), [7.96, 5.98]);
r = c(P('1,00', '500', 'g'), P('2,00', '1', 'kg')); eq([r.ready, r.winner], [true, null], 'g gegen kg: gleich teuer');
r = c(P('0,89', '330', 'ml'), P('1,29', '1,5', 'l')); eq(r.winner, 1); eq(+r.per[1].toFixed(2), .86);
eq(c(P('', '500', 'g'), P('2', '1', 'kg')).ready, false); eq(c(P('1', '0', 'g'), P('2', '1', 'kg')).ready, false);
eq(m.normalizeCode('4006381333931', 'EAN13'), '4006381333931'); eq(m.normalizeCode('4006381333932', 'EAN13'), null, 'falsche Prüfziffer');
eq(m.normalizeCode('96385074', 'EAN8'), '96385074'); eq(m.normalizeCode('036000291452', 'UPCA'), '0036000291452'); eq(m.normalizeCode('4006 3813-33931'), '4006381333931'); eq(m.normalizeCode('123'), null); eq(m.normalizeCode('01234565', 'UPCE'), '0012345000065', 'UPC-E ausgeschrieben');

// Daten der ersten Version werden übernommen
mem['nurkurz.v1'] = JSON.stringify({items: [{id: 2, n: 'Brot', c: 249, q: 1}, {id: 1, n: '', c: 129, q: 3}], limit: 3000, cents: 0, goal: 'Milch', got: false, tab: 'check', edit: null, nr: 3, chk: [{p: '1,99', m: '250', u: 'g'}, {p: '', m: '', u: 'g'}]});
s.boot(); eq(s.S.items.length, 2); eq(m.sum(s.S.items), 249 + 387); eq(s.S.limit, 3000); eq(s.S.list.map(l => l.n), ['Milch']); eq(s.S.tab, 'compare'); eq(s.S.chk[0].p, '1,99');
s.addItem({n: 'Cola', c: 129, q: 1, code: '4006381333931'}); s.addItem({n: 'Cola', c: 129, q: 1, code: '4006381333931'}); eq(s.S.items.filter(i => i.code).map(i => i.q), [2], 'gleicher Barcode zählt hoch');
s.addItem({n: 'Cola', c: 99, q: 1, code: '4006381333931'}); eq(s.S.items.filter(i => i.code).length, 2, 'anderer Preis bleibt getrennt');
const back = s.snapshot(); eq(!!s.tickList('Hafermilch'), false, 'Hafermilch hakt Milch nicht ab'); eq(s.tickList('Milch 1,5 %')?.n, 'Milch');
const total = m.sum(s.S.items); s.finishShopping(); eq(s.S.items.length, 0); eq(s.S.history[0].total, total); s.restore(back); eq(m.sum(s.S.items), total, 'Rückgängig stellt alles her');
mem['nurkurz.v1'] = '{kaputt'; s.boot(); eq(Array.isArray(s.S.items), true, 'kaputter Speicher stürzt nicht ab');
mem['nurkurz.v1'] = JSON.stringify({v: 2, items: 'x', limit: -5, history: null, products: 7, theme: 'lila', tab: '__proto__'}); s.boot(); eq([Array.isArray(s.S.items), Array.isArray(s.S.history), typeof s.S.products], [true, true, 'object']);
mem['nurkurz.v1'] = JSON.stringify({v: 2, items: [], limit: null, history: null, products: 7, theme: 'lila', tab: '__proto__', chk: []}); s.boot(); eq([s.S.limit, s.S.history, s.S.products, s.S.theme, s.S.tab, s.S.chk.length], [null, [], {}, 'auto', 'cart', 2], 'falsche Werte fallen auf den Standard zurück');
// Produktdaten, wie Open Food Facts sie wirklich liefert
globalThis.navigator ??= {}; const {parseProduct, guessCat, lookup} = await import('../js/products.js');
let p = parseProduct({product_name_de: 'Spaghetti Nº5', brands: 'Barilla, BARILLA NORGE', quantity: '500g', product_quantity: 500, product_quantity_unit: 'g', image_front_small_url: 'https://images.openfoodfacts.org/a.jpg', categories_tags: ['en:plant-based-foods-and-beverages', 'en:pastas']});
eq([p.n, p.brand, p.size, p.cat, p.amt, p.unit, p.img], ['Spaghetti Nº5', 'Barilla', '500 g', 'vorrat', 500, 'g', 'https://images.openfoodfacts.org/a.jpg']);
eq(parseProduct({product_name: 'Coca-Cola', brands: 'COCA-COLA SERVICES', categories_tags: ['en:beverages', 'en:sodas']}).brand, '', 'Marke nicht doppelt'); eq(parseProduct({product_name: 'Pizza', categories_tags: ['en:frozen-foods', 'en:meals']}).cat, 'tk'); eq(parseProduct({product_name: 'Kaffee', categories_tags: ['en:beverages', 'en:coffees']}).cat, 'vorrat');
eq(parseProduct({}), null); eq(parseProduct({product_name: 'X', image_front_small_url: 'https://boese.example/a.jpg'}).img, '', 'fremde Bilder werden nicht geladen');
eq(['Vollmilch', 'Bananen', 'Toastbrot', 'Klopapier', 'Reis', 'Eis', 'Eier', 'Xyz'].map(guessCat), ['kuehl', 'obst', 'brot', 'haushalt', 'vorrat', 'tk', 'kuehl', null], 'Kategorie aus dem Namen');
let tries = 0; eq((await lookup('4008400401621', {fetcher: async () => ++tries === 1 ? {ok: false, status: 503} : {ok: true, status: 200, json: async () => ({product: {product_name: 'Nutella'}})}})).st, 'found', 'zweiter Versuch bei Überlastung'); eq(tries, 2);
// Prozent, Packungsgröße, Grundpreis, Produktmodell
const M = await import('../js/model.js'), pct = (t, l) => m.percent(m.budget(t, l));
eq([pct(0, 2000), pct(1562, 3000), pct(1999, 2000), pct(2000, 2000), pct(2001, 2000), pct(4000, 2000), pct(5, null)], [0, 52, 99, 100, 101, 200, null], 'Prozent lügt nie um die Grenze');
eq(['500 g', '1,5 l', '6 x 0,33 l', '6x1,5l', '10 Stück', '1 kg', '33 cl', 'groß', '', '0 g'].map(x => { const p = M.parsePack(x); return p && p.amt + p.unit; }), ['500g', '1500ml', '1980ml', '9000ml', '10st', '1000g', '330ml', null, null, null]);
eq([sp(M.baseText({c: 199, amt: 500, unit: 'g'})), sp(M.baseText({c: 89, amt: 330, unit: 'ml'})), sp(M.baseText({c: 300, amt: 10, unit: 'st'})), M.baseText({c: 0, amt: 500, unit: 'g'}), M.baseText({c: 5, amt: null, unit: null})], ['1 kg = 3,98 €', '1 l = 2,70 €', '1 Stück = 0,30 €', '', '']);
const it = M.makeItem({n: ' Milch ', c: 129.4, q: 0, amt: 1000, unit: 'ml', code: 'böse', t: 5}); eq([it.n, it.c, it.q, it.code, it.amt, it.unit, it.t], ['Milch', 129, 1, null, 1000, 'ml', 5]); eq(M.makeItem({c: NaN, q: 500, amt: 5, unit: 'meter'}).unit, null); ok(M.makeItem({n: 'x'}).t > 1e12, 'Datum wird gesetzt');
// Gedächtnis: zählt, merkt sich den alten Preis, füllt sich einmalig aus dem Verlauf
mem['nurkurz.v1'] = JSON.stringify({v: 2, items: [], history: [{id: 2, t: 200, items: [{id: 1, n: 'Butter', c: 229, q: 1}, {id: 2, n: 'Brot', c: 199, q: 1}]}, {id: 1, t: 100, items: [{id: 1, n: 'butter', c: 209, q: 2}, {id: 3, n: '', c: 99, q: 1}]}]}); s.boot();
eq(s.knownProducts().map(x => [x.n, x.c, x.prev, x.uses, x.t0]), [['Butter', 229, 209, 2, 100], ['Brot', 199, 0, 1, 200]], 'aus dem Verlauf gelernt'); s.forgetProduct('n:butter'); s.save(); s.boot(); eq(s.knownProducts().map(x => x.n), ['Brot'], 'Vergessenes bleibt vergessen');
s.rememberProduct({n: 'Buttermilch', c: 99}); s.rememberProduct({n: 'Bio Butter', c: 299}); s.rememberProduct({n: 'Bio Butter', c: 0}); eq(s.knownProducts('butter').map(x => [x.n, x.c]), [['Buttermilch', 99], ['Bio Butter', 299]], 'Suche: Wortanfang zuerst, Preis geht nicht verloren'); s.rememberProduct({n: 'Ohne Preis', c: 0}); eq(s.knownProducts('ohne').length, 0);
for (let i = 0; i < 520; i++) s.rememberProduct({n: 'P' + i, c: 1}); eq(Object.keys(s.S.products).length, 500, 'höchstens 500 Produkte');
// Offline gescannt, später ergänzt
s.boot({v: 2, mem: 1, items: [{id: 1, n: '', code: '4008400401621', c: 399, q: 2}], products: {'4008400401621': {n: '', code: '4008400401621', c: 399, t: 1}}}); const prod = await import('../js/products.js'); let asked = 0;
const web = async () => { asked++; return {ok: true, status: 200, json: async () => ({product: {product_name: 'Nutella', brands: 'Ferrero', quantity: '450g', product_quantity: 450, product_quantity_unit: 'g'}})}; };
eq(await prod.fillMissing({fetcher: web}), 1); eq([s.S.items[0].n, s.S.items[0].brand, s.S.items[0].amt, s.S.items[0].c, s.S.items[0].q, s.S.products['4008400401621'].n], ['Nutella', 'Ferrero', 450, 399, 2, 'Nutella'], 'Name nachgetragen, Preis und Menge bleiben'); await prod.fillMissing({fetcher: web}); eq(asked, 1, 'fragt nicht doppelt');
s.boot({v: 2, mem: 1, items: [], products: {'4006381333931': {n: '', code: '4006381333931', c: 150, t: 1}}}); asked = 0; const none = async () => { asked++; return {ok: false, status: 404}; }; await prod.fillMissing({fetcher: none}); await prod.fillMissing({fetcher: none}); eq(asked, 1, 'Unbekanntes erst nach einer Woche wieder');
console.log(`Alle ${n} Rechenprüfungen bestanden`);
