// Bedient die App wie eine Person – node tests/app.mjs
import {chromium, serve, app, checks, finish} from './helpers.mjs';
const c = checks(), srv = await serve(), b = await chromium.launch(), jobs = [];
const item = (id, n, cents, q = 1) => ({id, n, c: cents, q, cat: null, code: null, brand: '', size: '', img: '', saved: 0});

jobs.push((async () => { // Einkauf von vorn bis hinten
  const p = await app(b, srv.url); await p.open();
  c.eq(await p.total(), '0,00 €', 'Start'); c.eq(await p.text('#left'), 'Noch 20,00 €', 'Limit am Anfang');
  await p.click('#type'); await p.type('129'); c.eq(await p.text('#amount'), '1,29 €', 'Tippen wie an der Kasse');
  await p.click('#ed-ok'); c.eq(await p.total(), '1,29 €', 'Summe nach 1 Artikel'); c.ok(await p.locator('#editor.open').count(), 'Eingabe bleibt offen für den nächsten Preis');
  await p.type('5'); await p.type('00'); c.eq(await p.text('#amount'), '5,00 €', '00-Taste'); await p.click('[data-k=del]'); c.eq(await p.text('#amount'), '0,50 €', 'Löschtaste');
  await p.type('0'); await p.click('#editor .stepper button:last-child'); await p.click('#editor .stepper button:last-child'); c.eq(await p.text('.ed-hint'), 'zusammen 15,00 €', 'Vorschau Menge');
  await p.locator('#editor .chip', {hasText: 'Milch'}).click(); c.eq(await p.inputValue('#ed-name'), 'Milch', 'Name von der Liste'); await p.click('#ed-ok');
  c.eq(await p.total(), '16,29 €', '1,29 + 3 × 5,00'); c.eq(await p.getAttribute('#view-cart', 'data-budget'), 'near', 'ab 80 % warm'); c.eq([await p.text('#say'), await p.getAttribute('#milk .milk', 'data-mood')], ['Da bin ich ja.', 'joy'], 'Liste hakt sich ab, Milch freut sich');
  for (const k of ['4', '9', '9', 'Enter']) await p.keyboard.press(k); c.eq(await p.total(), '21,28 €', 'Echte Tastatur');
  c.eq(await p.getAttribute('#view-cart', 'data-budget'), 'over', 'rot über dem Limit'); c.eq(await p.text('#left'), '1,28 € drüber', 'Betrag darüber');
  await p.click('#editor .ed-head .round'); await p.waitForTimeout(400);
  c.eq(await p.locator('#list li').count(), 3, 'drei Zeilen'); c.eq(await p.text('#count'), '5 Teile', 'Stückzahl');
  await p.locator('#list li').nth(1).locator('.stepper button').first().click(); c.eq(await p.total(), '16,28 €', 'Menge weniger');
  await p.locator('#list li').nth(0).locator('.stepper button').first().click(); c.eq(await p.total(), '11,29 €', 'Entfernen'); await p.click('#toast button'); c.eq(await p.total(), '16,28 €', 'Rückgängig');
  await p.locator('#list .row-main').nth(1).click(); await p.fill('#ed-name', '<img src=x onerror=alert(1)>'); await p.click('.ed-sub', {force: true}).catch(() => {}); await p.locator('#ed-name').blur(); await p.type('250'); c.eq(await p.text('#amount'), '2,50 €', 'Bearbeiten beginnt neu'); await p.click('#ed-ok');
  c.eq(await p.total(), '11,28 €', '1,29 + 2 × 2,50 + 4,99'); c.eq(await p.text('#list li:nth-child(2) strong'), '<img src=x onerror=alert(1)>', 'Name bleibt Text');
  await p.click('#limit'); await p.click('[data-v="10"]'); await p.waitForTimeout(300); c.eq(await p.getAttribute('#view-cart', 'data-budget'), 'over', 'Limit 10');
  await p.click('#limit'); await p.fill('#own', '35,50'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); c.eq(await p.text('#left'), 'Noch 24,22 €', 'Eigenes Limit');
  await p.click('#limit'); await p.click('#nolimit'); await p.waitForTimeout(300); c.eq([await p.text('#left'), await p.getAttribute('#view-cart', 'data-budget')], ['Kein Limit gesetzt', 'none'], 'Ohne Limit');
  await p.click('#limit'); await p.click('[data-v="10"]'); await p.waitForTimeout(300);
  await p.reload(); await p.waitForSelector('html.ready'); c.eq([await p.total(), await p.text('#left')], ['11,28 €', '1,28 € drüber'], 'Nach Neuladen alles da');
  await p.click('#done'); c.eq([await p.text('#fin'), await p.text('#fin-sum'), await p.text('#punch')], ['Nur kurz Milch.', '11,28 €', 'Und die Milch? Liegt im Wagen.'], 'Bon'); await p.click('#save'); await p.waitForTimeout(350);
  c.eq(await p.total(), '0,00 €', 'Neuer Einkauf leer'); await p.click('#tab-history'); c.eq(await p.text('.trip > b'), '11,28 €', 'im Verlauf');
  await p.click('.trip'); c.eq(await p.text('.receipt .end b'), '11,28 €', 'Bon im Verlauf'); await p.locator('dialog .btn.primary').click(); await p.waitForTimeout(350); c.eq(await p.locator('#todo-open li').count(), 1, 'Wieder auf die Liste');
  c.eq(p.errors, [], 'keine Fehler im Einkauf'); await p.context().close();
})());

jobs.push((async () => { // Liste und Sprüche
  const p = await app(b, srv.url, {state: {v: 2, tab: 'list', items: [item(1, 'Chips', 249)], nr: 2, limit: 2000, list: [{id: 1, n: 'Milch', done: false}], ln: 2}}); await p.open();
  c.eq(await p.text('#todo-lead'), 'Ein Ding. Mehr nicht.', 'Liste mit einem Ding'); c.eq(await p.text('#view-list .pill'), 'Noch 17,51 €', 'Budget auch hier sichtbar');
  await p.click('#tab-cart'); await p.click('#done'); c.eq(await p.text('#punch'), 'Und die Milch? Vergessen.', 'Pointe'); await p.click('#back'); await p.waitForTimeout(300);
  await p.click('#tab-list'); await p.fill('#todo', 'Brot'); await p.keyboard.press('Enter'); await p.fill('#todo', 'Käse'); await p.click('#todo-add'); await p.fill('#todo', '  '); await p.keyboard.press('Enter'); c.eq(await p.locator('#todo-open li').count(), 3, 'drei Punkte, leere zählen nicht');
  await p.locator('.tick').first().click(); c.eq(await p.locator('#todo-done li').count(), 1, 'abhaken'); await p.click('#tab-cart'); await p.click('#done'); c.eq([await p.text('#fin'), await p.text('#punch')], ['Nur kurz 3 Sachen.', 'Und Brot und Käse? Vergessen.'], 'mehrere vergessen'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); c.eq(await p.locator('dialog').count(), 0, 'Escape schließt');
  await p.click('#tab-list'); await p.locator('#todo-open .round').first().click(); c.eq(await p.locator('#todo-open li').count(), 1, 'löschen'); await p.click('#toast button'); c.eq(await p.locator('#todo-open li').count(), 2, 'und zurück');
  c.eq(p.errors, [], 'keine Fehler in der Liste'); await p.context().close();
})());

jobs.push((async () => { // Vergleich
  const p = await app(b, srv.url, {state: {v: 2, tab: 'compare', items: [], nr: 1, limit: 2000}}); await p.open(); c.ok(await p.locator('#take').isHidden(), 'ohne Werte kein Knopf');
  await p.fill('#n0', 'Klein'); await p.fill('#p0', '1,99'); await p.fill('#m0', '250'); await p.fill('#n1', 'Groß'); await p.fill('#p1', '2,99'); await p.fill('#m1', '500');
  c.eq([await p.text('#verdict'), await p.text('#gain')], ['Groß ist 25 % günstiger.', '1,98 € weniger pro Kilo\nDu sparst 0,99 € auf 500 g.'], 'Ergebnis'); c.eq(await p.texts('.per>b'), ['7,96 €', '5,98 €'], 'Grundpreise');
  await p.click('#take'); await p.click('#tab-cart'); c.eq([await p.total(), await p.text('#saved')], ['2,99 €', 'Durch Vergleichen 0,99 € gespart'], 'Gewinner im Wagen mit Ersparnis');
  await p.locator('#list .stepper button').last().click(); c.eq(await p.text('#saved'), 'Durch Vergleichen 1,98 € gespart', 'Ersparnis zählt mit der Menge');
  await p.click('#tab-compare'); await p.fill('#m1', '0,5'); await p.locator('.pack').nth(1).locator('[data-u=kg]').click(); c.eq(await p.text('#verdict'), 'Groß ist 25 % günstiger.', 'Gramm gegen Kilo'); await p.fill('#p1', '3,98'); c.eq(await p.text('#verdict'), 'Beide kosten gleich viel.', 'Gleichstand');
  await p.click('[data-d=volume], [data-d=vol], #dims button:nth-child(2)'); c.eq(await p.text('.per>span >> nth=0'), 'pro Liter', 'Volumen'); await p.click('#dims button:nth-child(3)'); await p.fill('#p0', '2'); await p.fill('#m0', '10'); await p.fill('#p1', '1,50'); await p.fill('#m1', '6'); c.eq(await p.text('#verdict'), 'Klein ist 20 % günstiger.', 'Stück');
  await p.click('#chk-clear'); c.eq([await p.inputValue('#p0'), await p.inputValue('#n1')], ['', ''], 'geleert'); await p.click('#toast button'); c.eq(await p.inputValue('#p0'), '2', 'Rückgängig'); c.eq(p.errors, [], 'keine Fehler im Vergleich'); await p.context().close();
})());

jobs.push((async () => { // Einstellungen, Wischen, Entwurf
  const p = await app(b, srv.url, {theme: 'dark', state: {v: 2, tab: 'cart', items: [item(2, 'Brot', 249), item(1, 'Cola', 129)], nr: 3, limit: 2000}}); await p.open(); const mode = () => p.evaluate(() => document.documentElement.dataset.mode);
  c.eq(await mode(), 'dark', 'folgt dem Gerät'); await p.click('#gear'); await p.click('[data-theme-pick=light]'); c.eq(await mode(), 'light', 'hell gewählt'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.reload(); await p.waitForSelector('html.ready'); c.eq(await mode(), 'light', 'bleibt nach Neuladen');
  const cdp = await p.context().newCDPSession(p), r = await p.locator('#list .row').first().boundingBox(), y = r.y + 30, t = (type, x) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]});
  await t('touchStart', 320); for (let x = 300; x > 90; x -= 20) await t('touchMove', x); await t('touchEnd'); await p.waitForTimeout(450); c.eq(await p.total(), '1,29 €', 'Wischen löscht'); await p.click('#toast button'); c.eq(await p.total(), '3,78 €', 'Wischen zurück');
  await p.click('#type'); await p.type('777'); await p.reload(); await p.waitForSelector('html.ready'); c.eq(await p.text('#amount'), '7,77 €', 'angefangener Preis bleibt'); await p.click('#editor .ed-head .round'); await p.waitForTimeout(350);
  await p.click('#gear'); await p.click('#wipe'); await p.waitForTimeout(350); c.eq([await p.total(), await mode()], ['0,00 €', 'light'], 'alles gelöscht'); await p.click('#toast button'); c.eq(await p.total(), '3,78 €', 'Löschen zurück'); c.eq(p.errors, [], 'keine Fehler'); await p.context().close();
})());

jobs.push((async () => { // Ein Tipp auf ein bekanntes Produkt hakt die Liste ab; Enter nach Ziffern legt hinein statt den letzten Knopf zu drücken
  const p = await app(b, srv.url, {state: {v: 2, tab: 'cart', items: [], nr: 1, limit: 1000, list: [{id: 1, n: 'Milch', done: false}], ln: 2, history: [{id: 1, t: 1.79e12, limit: 2000, total: 119, missed: [], items: [item(1, 'Milch', 119)]}]}}); await p.open();
  await p.locator('#again-list .row-main').click(); c.eq([await p.total(), await p.text('#state'), await p.text('#say')], ['1,19 €', 'Liste: 1 von 1', 'Da bin ich ja.'], 'bekanntes Produkt hakt ab');
  await p.click('#type'); for (const k of ['2', '5', '0', 'Enter']) await p.keyboard.press(k); c.eq(await p.total(), '3,69 €', 'Enter direkt nach Preis eingeben'); await p.type('1'); for (const k of ['0', '0', 'Enter']) await p.keyboard.press(k); c.eq(await p.total(), '4,69 €', 'Enter nach getippter Bildschirmtaste'); c.eq(p.errors, [], 'keine Fehler'); await p.context().close();
})());

jobs.push((async () => { // Assistent: Prozent, Vorwarnung, Vorschläge, leeren, Packung
  const past = {id: 1, t: 1.79e12, limit: 2000, total: 458, missed: [], items: [item(1, 'Butter', 229), item(2, 'Milch', 119), item(3, 'Kaffee', 599)]};
  const p = await app(b, srv.url, {state: {v: 2, tab: 'cart', items: [], nr: 1, limit: 1000, list: [{id: 1, n: 'Milch', done: false}], ln: 2, history: [past, {...past, id: 2, items: [item(1, 'Butter', 209)]}]}}); await p.open();
  c.eq(await p.text('#lim'), '0 % von 10 €', 'Prozent am Anfang'); c.eq(await p.locator('#again-list strong').allInnerTexts(), ['Butter', 'Milch', 'Kaffee'], 'Kaufst du öfter: häufigstes zuerst');
  await p.locator('#again-list .row-main').first().click(); c.eq([await p.total(), await p.text('#lim'), await p.text('#state')], ['2,29 €', '22 % von 10 €', 'Liste: 0 von 1'], 'ein Tipp legt es wieder hinein');
  await p.click('#type'); c.eq((await p.locator('#editor .chip').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')), ['Milch 1,19 €', 'Kaffee 5,99 €'], 'Vorschläge mit letztem Preis');
  await p.locator('#editor .chip').first().click(); c.eq([await p.text('#amount'), await p.text('.ed-hint')], ['1,19 €', 'Preis vom letzten Mal'], 'Vorschlag füllt den Preis'); await p.type('139'); c.eq([await p.text('#amount'), await p.text('.ed-hint')], ['1,39 €', '0,20 € teurer als letztes Mal'], 'Preisänderung fällt auf'); await p.click('#ed-ok'); c.eq([await p.total(), await p.text('#state')], ['3,68 €', 'Liste: 1 von 1'], 'Liste zählt mit');
  await p.type('700'); c.eq(await p.text('.ed-hint'), 'Damit 0,68 € drüber', 'Warnung vor dem Hinzufügen'); c.eq(await p.getAttribute('#view-cart', 'data-budget'), 'safe', 'rot erst wenn es im Wagen liegt'); await p.type('0'); await p.click('[data-k=del]'); await p.click('[data-k=del]'); c.eq(await p.text('#amount'), '0,70 €', 'korrigiert');
  await p.fill('#ed-name', 'kaf'); await p.waitForTimeout(50); c.eq(await p.locator('#editor .chip').count(), 1, 'Tippen findet das Produkt'); await p.locator('#editor .chip').first().click(); c.eq([await p.inputValue('#ed-name'), await p.text('#amount')], ['Kaffee', '0,70 €'], 'getippter Preis bleibt'); await p.locator('#editor .chip').first().click(); c.eq(await p.inputValue('#ed-name'), '', 'Vorschlag abwählen');
  await p.fill('#ed-name', 'Nudeln'); await p.locator('#ed-name').blur(); await p.click('.catbtn'); await p.fill('#ed-pack', '500 g'); await p.locator('#ed-pack').blur(); await p.click('[data-cat=vorrat]'); c.eq(await p.text('.ed-sub'), '500 g, 1 kg = 1,40 €', 'Grundpreis live'); await p.click('#ed-ok'); await p.click('#editor .ed-head > .round'); await p.waitForTimeout(350);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('nurkurz.v1')).items[0]); c.eq([saved.n, saved.c, saved.amt, saved.unit, saved.cat, saved.t > 1.7e12], ['Nudeln', 70, 500, 'g', 'vorrat', true], 'Produktmodell vollständig gespeichert');
  await p.click('#clear'); c.eq([await p.total(), await p.locator('#list li').count()], ['0,00 €', 0], 'Wagen geleert'); await p.click('#toast button'); c.eq(await p.total(), '4,38 €', 'Leeren rückgängig');
  await p.click('#more-products'); await p.waitForTimeout(350); c.eq(await p.locator('#prod-list li').count(), 4, 'alle Produkte'); await p.fill('#prod-find', 'butt'); c.eq(await p.locator('#prod-list strong').allInnerTexts(), ['Butter'], 'Suche'); await p.locator('#prod-list .row-main').click(); await p.locator('#prod-list .row-main').click(); c.eq([await p.total(), await p.text('#prod-list .plus')], ['8,96 €', '3'], 'mehrmals tippen zählt hoch'); await p.fill('#prod-find', '');
  await p.click('#prod-edit'); await p.locator('.bin-it').first().click(); c.eq(await p.locator('#prod-list li').count(), 3, 'einzeln vergessen'); await p.click('#toast button'); c.eq(await p.locator('#prod-list li').count(), 4, 'auch das geht zurück'); await p.click('#prod-wipe'); c.eq(await p.locator('#prod-list li').count(), 0, 'alle vergessen'); await p.click('#toast button'); c.eq(await p.locator('#prod-list li').count(), 4, 'alle wieder da'); await p.locator('dialog .primary').click(); await p.waitForTimeout(300); c.eq(await p.locator('dialog').count(), 0, 'zurück im Wagen');
  // iPhone-Tastatur: 336 px von unten verdeckt
  await p.click('#limit'); await p.waitForTimeout(350); await p.evaluate(() => { Object.defineProperty(window.visualViewport, 'height', {value: innerHeight - 336, configurable: true}); window.visualViewport.dispatchEvent(new Event('resize')); }); const box = await p.getByRole('button', {name: 'Limit setzen'}).boundingBox(); c.ok(box.y + box.height <= 844 - 336, 'Knopf bleibt über der Tastatur');
  c.eq(p.errors, [], 'keine Fehler beim Assistenten'); await p.context().close();
})());

jobs.push((async () => { // Die Milch zeigt den echten Stand, sagt jeden Kommentar nur einmal, Töne sind abschaltbar
  const p = await app(b, srv.url, {state: {v: 2, tab: 'cart', items: [], nr: 1, limit: 1000, list: [{id: 1, n: 'Milch', done: false}, {id: 2, n: 'Brot', done: false}], ln: 3, history: []}}), mood = () => p.getAttribute('#milk .milk', 'data-mood'), said = async () => (await p.locator('#say').isVisible()) ? p.text('#say') : '';
  await p.addInitScript(() => { window.__tones = 0; const o = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function () { window.__tones++; return o.call(this); }; }); const tones = () => p.evaluate(() => window.__tones);
  await p.open(); c.eq([await mood(), await tones(), await said()], ['calm', 0, ''], 'ruhig und still beim Öffnen');
  await p.click('#milk'); c.eq(await said(), 'Fehlt noch: Milch und 1 mehr', 'Antippen nennt die Liste');
  await p.click('#type'); await p.type('500'); await p.click('#ed-ok'); c.eq([await mood(), await said(), await tones() > 0], ['calm', 'Halbzeit.', true], 'Hälfte erreicht, mit Ton');
  await p.type('350'); await p.click('#ed-ok'); c.eq([await mood(), await said()], ['near', 'Jetzt wird’s eng.'], 'ab 80 % besorgt');
  await p.type('300'); c.eq([await mood(), await p.getAttribute('#view-cart', 'data-budget')], ['near', 'near'], 'Tippen ändert den Wagen nicht'); await p.click('#ed-ok'); c.eq([await mood(), await said()], ['over', 'Nur kurz, ja?'], 'über dem Limit erschrocken'); await p.click('#editor .ed-head > .round'); await p.waitForTimeout(350);
  await p.locator('#list .stepper button').first().click(); await p.waitForTimeout(300); c.eq([await mood(), await said()], ['near', 'Puh. Passt wieder.'], 'wieder darunter'); await p.waitForTimeout(3200); c.eq(await said(), '', 'Sprechblase geht von allein weg');
  await p.click('#toast button').catch(() => {}); await p.reload(); await p.waitForSelector('html.ready'); c.eq(await p.evaluate(() => JSON.parse(localStorage.getItem('nurkurz.v1')).said.includes('half')), true, 'Kommentare sind gemerkt');
  await p.click('#gear'); await p.click('#sound'); c.eq(await p.evaluate(() => JSON.parse(localStorage.getItem('nurkurz.v1')).sound), false, 'Töne aus'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const before = await tones(); await p.click('#type'); await p.type('10'); await p.click('#ed-ok'); c.eq(await tones(), before, 'aus heißt still'); await p.click('#editor .ed-head > .round'); await p.waitForTimeout(350);
  await p.click('#done'); await p.waitForTimeout(300); c.eq(await p.getAttribute('.printer .milk', 'data-mood'), 'miffed', 'beleidigt, wenn sie vergessen wurde'); c.eq(p.errors, [], 'keine Fehler bei der Milch'); await p.context().close();
})());

// Layout auf neun Größen, alle Bereiche, hell und dunkel
const many = {v: 2, items: [item(9, 'Bio-Vollkornhaferflocken extra zart Familienpackung', 123456, 99), ...Array.from({length: 8}, (_, i) => item(8 - i, 'Artikelname ' + i, 199 + i))], nr: 10, limit: 2000, list: Array.from({length: 12}, (_, i) => ({id: i, n: i ? 'Punkt ' + i : 'Donaudampfschifffahrtsgesellschaftskapitän', done: i > 8})), ln: 13, chk: [{n: 'Sehr langer Produktname hier', p: '1234,56', m: '1500', u: 'ml'}, {n: '', p: '2,99', m: '1,5', u: 'l'}], history: [{id: 1, t: 1.79e12, items: [item(1, 'X', 123456), item(2, 'Bio-Vollkornhaferflocken extra zart', 299)], limit: 2000, total: 123456, missed: []}]};
for (const [w, h] of [[320, 568], [360, 640], [375, 553], [390, 664], [390, 844], [430, 932], [820, 1180], [1280, 720], [1366, 800]]) jobs.push((async () => {
  for (const theme of ['light', 'dark']) { const p = await app(b, srv.url, {w, h, theme, state: many}); await p.open();
    const test = async where => { const r = await p.evaluate(() => { const css = document.head.appendChild(document.createElement('style')); css.textContent = '.sr{display:none!important}'; const W = innerWidth, H = innerHeight, out = [], seen = e => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width && b.height && s.visibility !== 'hidden' && e.checkVisibility({opacityProperty: true}); };
        if (document.scrollingElement.scrollWidth > W || document.scrollingElement.scrollHeight > H) out.push('Seite scrollt');
        document.querySelectorAll('.scroller,dialog,#editor,#hero').forEach(e => { if (seen(e) && e.scrollWidth > e.clientWidth + 1 && e.id !== 'hero') out.push('zu breit: ' + (e.id || e.className)); });
        const top = document.querySelector('dialog[open]') || document; top.querySelectorAll('button,input,.foot *,#amount,.per>b,.cost,.shelf').forEach(e => { if (!seen(e) || e.closest('.chips:not(.wrap)') || e.closest('[inert]')) return; const b = e.getBoundingClientRect(); if (b.left < -1 || b.right > W + 1) out.push(`ragt raus: ${e.id || e.textContent.slice(0, 20)}`); if (!e.closest('.scroller,dialog') && (b.top < -1 || b.bottom > H + 1)) out.push(`unten abgeschnitten: ${e.id || e.textContent.slice(0, 20)}`); const g = document.createRange(); g.selectNodeContents(e); const x = g.getBoundingClientRect(); if (e.tagName === 'BUTTON' && !e.matches('.chip,.row-main,.catbtn') && x.width && (x.left < b.left - 1 || x.right > b.right + 1)) out.push(`Text passt nicht: ${e.id || e.textContent.slice(0, 20)}`); if (e.tagName === 'BUTTON' && !e.closest('.stepper,.units') && (b.height < 36 || b.width < 36)) out.push(`zu klein: ${e.id || e.textContent.slice(0, 20)} ${b.width | 0}×${b.height | 0}`); });
        const t = document.querySelector('#total .tag'), mk = document.querySelector('#milk'), hr = document.querySelector('#hero').getBoundingClientRect(); if (seen(t)) { const a = t.getBoundingClientRect(), m = mk.getBoundingClientRect(); if (a.right > m.left + 1) out.push(`Summe stößt an die Milch ${a.right | 0}>${m.left | 0}`); if (m.right > hr.right - 8 || a.top < document.querySelector('.hero-top h1').getBoundingClientRect().bottom - 1) out.push('Kopfbereich zu eng'); const s = document.querySelector('#say'); if (!s.hidden) { const q = s.getBoundingClientRect(); if (q.left < hr.left + 4 || q.right > Math.min(...['#gear', '#milk'].map(x => document.querySelector(x).getBoundingClientRect()).filter(x => x.width && x.top < q.bottom && x.bottom > q.top).map(x => x.left)) + 14) out.push('Sprechblase zu breit'); } }
        const ed = document.querySelector('#editor.open'), f = document.querySelector('.foot'); if (ed && seen(ed) && seen(f) && f.getBoundingClientRect().bottom > ed.getBoundingClientRect().top + 1) out.push('Budget verdeckt'); css.remove(); return [...new Set(out)]; }); c.eq(r, [], `${w}×${h} ${theme} ${where}`); };
    await p.waitForTimeout(900); await p.click('#milk'); await p.waitForTimeout(350); await test('Wagen');
    if (w < 820) { await p.click('#type'); await p.waitForTimeout(700); await test('Eingabe'); await p.click('.catbtn'); await p.waitForTimeout(80); await test('Kategorien'); await p.click('#editor .ed-head > .round'); await p.waitForTimeout(400); }
    await p.evaluate(() => document.querySelector('#more-products').click()); await p.waitForTimeout(400); await test('Produkte'); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    await p.click('#done'); await p.waitForTimeout(400); await test('Bon'); await p.keyboard.press('Escape'); await p.waitForTimeout(250); await p.click('#gear'); await p.waitForTimeout(400); await test('Einstellungen'); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    for (const t of ['list', 'compare', 'history']) { await p.click('#tab-' + t); await p.waitForTimeout(150); await test(t); }
    c.eq(p.errors, [], `${w}×${h} Fehler`); await p.context().close(); }
})());
await finish('App', c, jobs); await b.close(); srv.stop();
