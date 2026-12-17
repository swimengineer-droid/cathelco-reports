/* Offline cache for the Cathelco report app. Bump VERSION when files change. */
const VERSION = 'cr-v1.5.0';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'template.js', 'zip.js', 'report-core.js', 'docx-build.js', 'print-view.js',
  'app-data.js', 'app-store.js', 'app.js', 'app-steps.js', 'app-events.js', 'app-sysread.js', 'sample-holmes.json', 'logo.png', 'footer.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Claude API calls go straight to the network
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((r) => {
    const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r;
  }).catch(() => caches.match('index.html'))));
});
