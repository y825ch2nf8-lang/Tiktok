// Prüft die veröffentlichte Kopie in docs/ so, wie GitHub Pages sie ausliefert: https und Unterordner
import {chromium, shot, pngFrom, camera, checks, finish, watchCamera, live, norm} from './helpers.mjs';
import https from 'node:https'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import {execFileSync} from 'node:child_process'; import {fileURLToPath} from 'node:url';
const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), docs = path.resolve(app, '../docs'), c = checks(), key = fs.mkdtempSync(path.join(os.tmpdir(), 'nurkurz-tls-'));
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.png': 'image/png', '.txt': 'text/plain'};
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key + '/k', '-out', key + '/c', '-days', '1', '-subj', '/CN=localhost'], {stdio: 'ignore'});
const missing = [], srv = https.createServer({key: fs.readFileSync(key + '/k'), cert: fs.readFileSync(key + '/c')}, (q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = u.startsWith('/Tiktok/') ? path.join(docs, u.slice(8) || 'index.html') : ''; if (!f.startsWith(docs) || !fs.existsSync(f)) { missing.push(u); r.writeHead(404); return r.end(); } r.writeHead(200, {'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600'}); r.end(fs.readFileSync(f)); });
await new Promise(ok => srv.listen(0, ok)); const url = `https://localhost:${srv.address().port}/Tiktok/`;

const walk = (d, b = d) => fs.readdirSync(d, {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name), b) : path.relative(b, path.join(d, e.name)));
c.eq(walk(docs).filter(f => !['.nojekyll', '.nurkurz'].includes(f) && !(fs.existsSync(path.join(app, f)) && fs.readFileSync(path.join(app, f)).equals(fs.readFileSync(path.join(docs, f))))), [], 'docs/ entspricht der App');
c.eq(walk(docs).filter(f => /test|README|\.mjs|\.sh$/.test(f)), [], 'keine Tests oder Anleitung im Netz');

const s = shot('4006381333931', 'EAN13'), b0 = await chromium.launch(), b = await chromium.launch({args: ['--ignore-certificate-errors', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + camera(await pngFrom(b0, s, 'pages'), s.filter, 'pages')]});
await finish('Veröffentlichung', c, [(async () => {
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, locale: 'de-DE'}), p = await ctx.newPage(), err = []; p.setDefaultTimeout(12000); p.on('pageerror', e => err.push(e.message));
  await ctx.route(/openfoodfacts/, r => r.fulfill({status: 404, json: {status: 0}})); await watchCamera(p);
  await p.goto(url); await p.waitForSelector('html.ready'); c.eq(await p.evaluate(() => isSecureContext), true, 'sichere Verbindung, Kamera erlaubt');
  await p.waitForFunction(() => navigator.serviceWorker.controller); c.eq(await p.evaluate(async () => new URL((await navigator.serviceWorker.ready).scope).pathname), '/Tiktok/', 'Offline-Speicher gilt nur für den Unterordner');
  const m = await p.evaluate(async () => { const l = document.querySelector('link[rel=manifest]').href, j = await (await fetch(l)).json(); return [new URL(j.start_url, l).pathname, ...await Promise.all(j.icons.map(async i => (await fetch(new URL(i.src, l))).status))]; }); c.eq(m, ['/Tiktok/', 200, 200, 200], 'als App installierbar');
  await p.click('#scan'); await p.waitForSelector('#editor.open'); c.eq(await live(p), 0, 'Kamera nach dem Scan aus'); for (const k of '249') await p.click(`.keys [data-k="${k}"]`); await p.click('#ed-ok'); const total = async () => norm(await p.locator('#total .sr').textContent()); c.eq(await total(), '2,49 €', 'gescannt und im Wagen');
  c.eq(missing, [], 'keine fehlenden Dateien'); srv.close(); srv.closeAllConnections(); await ctx.setOffline(true); await p.reload(); await p.waitForSelector('html.ready'); c.eq(await total(), '2,49 €', 'startet ohne Netz'); c.eq(err, [], 'keine Fehler');
})()]);
await b.close(); await b0.close(); srv.close(); fs.rmSync(key, {recursive: true, force: true});
