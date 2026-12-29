// App startet und scannt ohne Netz – node tests/offline.mjs
import {chromium, serve, app, checks, finish, shot, pngFrom, camera, withCamera} from './helpers.mjs';
const c = checks(), srv = await serve(), base = await chromium.launch(), s = shot('8076800195057', 'EAN13', {}), b = await withCamera(camera(await pngFrom(base, s, 'off'), s.filter, 'off'));
await finish('Offline', c, [(async () => {
  const p = await app(b, srv.url); await p.open(); await p.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, {once: true})); });
  await p.click('#type'); await p.type('129'); await p.click('#ed-ok'); srv.stop(); await p.context().setOffline(true); await p.reload(); await p.waitForSelector('html.ready'); c.eq(await p.total(), '1,29 €', 'Start ohne Netz');
  await p.click('#scan'); await p.waitForSelector('#editor.open .ed-sub', {timeout: 12000}); await p.waitForTimeout(200); c.eq(await p.text('.ed-sub'), 'Du bist offline. Name bitte selbst eingeben.', 'Scanner liest ohne Netz'); await p.type('250'); await p.click('#ed-ok'); c.eq(await p.total(), '3,79 €', 'Rechnen ohne Netz'); c.eq(p.errors, [], 'keine Fehler');
})()]); await Promise.all([b, base].map(x => x.close()));
