// Baut js/app.js (alles in einer Datei) und dist/kehl-event.html (komplette Seite als eine einzige Datei).
import { build } from 'esbuild';
import fs from 'node:fs';
await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2020', outfile: 'js/app.js', legalComments: 'none' });
const mime = { webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2' };
const data = p => `data:${mime[p.split('.').pop()]};base64,${fs.readFileSync(p).toString('base64')}`;
const css = fs.readFileSync('style.css', 'utf8').replace(/url\((fonts\/[^)]+)\)/g, (_, p) => `url(${data(p)})`);
const js = fs.readFileSync('js/app.js', 'utf8').replace(/<\/script/g, '<\\/script');
const html = fs.readFileSync('index.html', 'utf8')
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>${css}</style>`)
  .replace('<script src="js/app.js" defer></script>', '')
  .replace(/(src|href)="(img\/[^"]+)"/g, (_, a, p) => `${a}="${data(p)}"`)
  .replace('</body>', () => `<script>${js}</script></body>`);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/kehl-event.html', html);
console.log('js/app.js', fs.statSync('js/app.js').size >> 10, 'KB | dist/kehl-event.html', fs.statSync('dist/kehl-event.html').size >> 10, 'KB');
