// Gemeinsames für die Browser-Tests: kleiner Server, Barcode-Bilder, simulierte Kamera
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import {fileURLToPath} from 'node:url';
export const {chromium} = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml'};
export const serve = () => new Promise(ok => { const s = http.createServer((q, r) => { let p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { r.writeHead(e || !p.startsWith(ROOT) ? 404 : 200, {'content-type': MIME[path.extname(p)] || 'application/octet-stream'}); r.end(d); }); }).listen(0, () => ok({url: `http://localhost:${s.address().port}/`, stop: () => s.close()})); });

// Eigene Strichcode-Erzeugung, unabhängig vom Leser in der App
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], inv = c => [...c].map(b => 1 - b).join(''), R = L.map(inv), G = R.map(c => [...c].reverse().join(''));
const P13 = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'], PE = ['GGGLLL', 'GGLGLL', 'GGLLGL', 'GGLLLG', 'GLGGLL', 'GLLGGL', 'GLLLGG', 'GLGLGL', 'GLGLLG', 'GLLGLG'];
export function bits(code, type) {
  const d = [...code].map(Number);
  if (type === 'EAN8') return '101' + d.slice(0, 4).map(x => L[x]).join('') + '01010' + d.slice(4).map(x => R[x]).join('') + '101';
  if (type === 'UPCE') return '101' + d.slice(1, 7).map((x, i) => (PE[d[7]][i] === 'L' ? L : G)[x]).join('') + '010101';
  const e = type === 'UPCA' ? [0, ...d] : d;
  return '101' + e.slice(1, 7).map((x, i) => (P13[e[0]][i] === 'L' ? L : G)[x]).join('') + '01010' + e.slice(7).map(x => R[x]).join('') + '101';
}
// Bild wie aus der Hand: Packung mit Barcode, etwas gedreht, unscharf, verrauscht
export function shot(code, type, {w = 720, h = 1280, module = 3.4, turn = 4, blur = .8, y = .44, light = 1} = {}) {
  const b = bits(code, type), bw = b.length * module, bh = module * 62, q = module * 11;
  const bars = [...b].map((v, i) => v === '1' ? `<rect x="${i * module}" width="${module + .05}" height="${bh}"/>` : '').join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#7b5a3c"/><circle cx="${w * .2}" cy="${h * .8}" r="${w * .3}" fill="#c2402a"/><g transform="translate(${w / 2} ${h * y}) rotate(${turn})"><rect x="${-w * .46}" y="${-bh * 1.1}" width="${w * .92}" height="${bh * 2.4}" rx="18" fill="#2f6f4f"/><g transform="translate(${-bw / 2} ${-bh / 2})"><rect x="${-q}" y="-14" width="${bw + 2 * q}" height="${bh + 52}" fill="#f4f1ea"/>${bars}</g></g></svg>`;
  return {svg, filter: `gblur=sigma=${blur},eq=brightness=${(light - 1).toFixed(2)},noise=alls=9:allf=t`};
}
export const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nurkurz-'));
export async function pngFrom(browser, {svg}, name) { const w = +svg.match(/width="(\d+)"/)[1], h = +svg.match(/height="(\d+)"/)[1], p = await browser.newPage({viewport: {width: w, height: h}}); await p.setContent(`<body style="margin:0">${svg}`); const f = path.join(tmp, name + '.png'); await p.screenshot({path: f}); await p.close(); return f; }
export function camera(png, filter, name) { const f = path.join(tmp, name + '.mjpeg'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-i', png, '-t', '1', '-r', '10', '-vf', filter, '-q:v', '4', '-pix_fmt', 'yuvj420p', f]); return f; }
export const withCamera = file => chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(file ? [`--use-file-for-fake-video-capture=${file}`] : [])]});

// Merkt sich jede Kamera-Spur, damit geprüft werden kann, ob sie wirklich aus ist
export const watchCamera = page => page.addInitScript(() => {
  window.__tracks = []; const md = navigator.mediaDevices; if (!md) return; const real = md.getUserMedia.bind(md);
  md.getUserMedia = async c => { window.__asked = c; if (window.__fail) throw new DOMException('x', window.__fail); if (window.__slow) await new Promise(r => setTimeout(r, window.__slow)); const s = await real(c); window.__tracks.push(...s.getTracks()); return s; };
});
export const live = page => page.evaluate(() => window.__tracks.filter(t => t.readyState === 'live').length);
// Text, wie ihn eine Vorlesestimme hört: ohne die rein optischen Preis-Ziffern
const seen = e => { const off = [...e.querySelectorAll('.price [aria-hidden=true]')]; off.forEach(x => { x.style.display = 'none'; }); const t = e.innerText; off.forEach(x => { x.style.display = ''; }); return t; };
export const norm = t => t.replace(/[\u00a0\u202f]/g, ' ').trim();
export async function app(browser, url, {w = 390, h = 844, state, theme, touch = w < 800} = {}) {
  const ctx = await browser.newContext({viewport: {width: w, height: h}, hasTouch: touch, isMobile: touch, locale: 'de-DE', colorScheme: theme || 'light'}), page = await ctx.newPage(); page.setDefaultTimeout(6000); page.setDefaultNavigationTimeout(30000);
  page.errors = []; page.on('pageerror', e => page.errors.push(e.message)); page.on('dialog', d => { page.errors.push('Dialog: ' + d.message()); d.dismiss(); });
  if (state) await page.addInitScript(d => { if (!localStorage.getItem('nurkurz.v1')) localStorage.setItem('nurkurz.v1', d); }, JSON.stringify(state));
  await watchCamera(page); page.text = async s => norm(await page.locator(s).evaluate(seen)); page.texts = async s => (await page.locator(s).evaluateAll((l, f) => l.map(eval(f)), String(seen))).map(norm); page.total = async () => norm(await page.locator('#total .sr').textContent()); page.type = async d => { for (const k of d.match(/00|\d/g)) await page.click(`.keys [data-k="${k}"]`); };
  page.open = async () => { await page.goto(url); await page.waitForSelector('html.ready'); };
  return page;
}
export function checks() { const bad = []; let n = 0; return {bad, get n() { return n; }, eq(a, b, t) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${t}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); }, ok(v, t) { n++; if (!v) bad.push(t); }}; }
export async function finish(name, c, jobs) { const res = await Promise.allSettled(jobs); res.forEach(r => r.status === 'rejected' && c.bad.push(String(r.reason.stack || r.reason).split('\n').slice(0, 6).join('\n  '))); console.log(c.bad.length ? `${name}: ${c.bad.length} Fehler\n- ${c.bad.join('\n- ')}` : `${name}: alle ${c.n} Prüfungen bestanden`); fs.rmSync(tmp, {recursive: true, force: true}); process.exitCode = c.bad.length ? 1 : 0; }
