// Render-Treiber: startet lokalen Server, lädt scene.html in headless Chromium,
// ruft renderAt(t) pro Frame auf und speichert JPGs (oder Vorschau-PNGs).
// Nutzung: node render.js preview 0.5 8.9 ...   |   node render.js frames <start> <end>
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = __dirname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
      fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(d); });
    }).listen(0, () => res(srv));
  });
}
(async () => {
  const [mode, ...args] = process.argv.slice(2);
  const srv = await serve(); const port = srv.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
  page.on('pageerror', e => { console.log('[pageerror]', e.message); process.exit(1); });
  await page.goto(`http://localhost:${port}/${process.env.PAGE || "scene.html"}${process.env.QS ? "?" + process.env.QS : ""}`);
  await page.waitForFunction('window.READY === true', null, { timeout: 60000 });
  const stage = await page.$('#stage');
  if (mode === 'preview') {
    fs.mkdirSync(path.join(ROOT, 'preview'), { recursive: true });
    for (const a of args) { const t = parseFloat(a); await page.evaluate(t => window.renderAt(t), t);
      await stage.screenshot({ path: path.join(ROOT, 'preview', `t${t.toFixed(2)}.jpg`), type: 'jpeg', quality: 80 }); console.log('preview', t); }
  } else {
    const fps = 30, s = parseInt(args[0]), e = parseInt(args[1]); const t0 = Date.now();
    for (let f = s; f < e; f++) {
      await page.evaluate(t => window.renderAt(t), f / fps);
      await stage.screenshot({ path: path.join(ROOT, 'frames', `f${String(f).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 93 });
      if ((f - s) % 30 === 0) console.log(`frame ${f} (${((Date.now() - t0) / (f - s + 1)).toFixed(0)} ms/frame)`);
    }
  }
  await browser.close(); srv.close();
})();
