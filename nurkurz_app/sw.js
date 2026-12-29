// Offline-Betrieb: Schale der App liegt im Speicher, Netz hat Vorrang (so kommen Updates an)
const NAME = 'nurkurz-2';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'font.woff2', 'icon-192.png', 'icon-512.png', 'css/tokens.css', 'css/components.css', 'css/screens.css',
  ...['main', 'store', 'money', 'icons', 'ui', 'meter', 'products', 'scanner', 'editor', 'screen-cart', 'screen-list', 'screen-compare', 'screen-history', 'settings'].map(f => `js/${f}.js`), 'vendor/zxing-reader.js', 'vendor/zxing_reader.wasm'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('nurkurz-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Produktsuche läuft direkt
  const store = r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(NAME).then(c => c.put(e.request, copy))); } return r; }, cached = () => caches.match(e.request, {ignoreSearch: true}).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()));
  if (u.pathname.includes('/vendor/')) return e.respondWith(cached().then(r => r.ok ? r : fetch(e.request).then(store))); // groß und unveränderlich
  // Schlechtes Netz im Supermarkt: nach 2,5 s lieber aus dem Speicher
  e.respondWith(new Promise(ok => { const t = setTimeout(() => cached().then(r => r.ok && ok(r)), 2500); fetch(e.request).then(store).then(r => { clearTimeout(t); ok(r); }, () => { clearTimeout(t); cached().then(ok); }); }));
});
