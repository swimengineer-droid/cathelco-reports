/* Offline cache for the service report app. Bump VERSION when files change. */
const VERSION = 'cr-v4.7.0';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'template.js', 'zip.js', 'report-core.js', 'brand-presets.js', 'brand.js', 'docx-build.js', 'print-view.js',
  'app-data.js', 'app-store.js', 'app-ai.js', 'app-aiset.js', 'app-brand.js', 'app.js', 'app-military.js', 'app-steps.js', 'app-service.js', 'app-events.js', 'app-sysread.js', 'app-photonotes.js', 'app-onboard.js', 'app-testread.js', 'pdf-file.js', 'app-preview.js', 'app-clear.js', 'app-checkbar.js', 'app-voice.js', 'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-semi-condensed-latin-600-normal.woff2', 'fonts/barlow-semi-condensed-latin-700-normal.woff2', 'sample.json', 'icon-192.png', 'icon-512.png'];
// Each file is fetched with ?v=VERSION so the web host can't hand back an old copy, then stored under its plain name.
// If any file fails, the install fails and the phone keeps the previous complete version.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(FILES.map(async (f) => {
    const r = await fetch(new Request(f + (f.includes('?') ? '&' : '?') + 'v=' + VERSION, { cache: 'reload' }));
    if (!r.ok) throw new Error('Update download failed: ' + f);
    await c.put(new Request(f), r);
  }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Claude API calls go straight to the network
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((r) => {
    const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r;
  }).catch(() => caches.match('index.html'))));
});
