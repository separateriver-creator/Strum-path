// Strum Path offline cache.
// The app page itself is fetched network-first, so a new version shows up the next time
// the app opens online; the cached copy is only used offline.
const VERSION = 'strum-path-v39';
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const save = (req, res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; };

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isPage = req.mode === 'navigate' || (url.origin === self.location.origin && /\/(index\.html)?$/.test(url.pathname));
  if (isPage) {
    // Network first: always try for the newest app, fall back to the saved copy offline.
    // A navigation request can't be re-sent with extra options, so fetch its URL instead.
    e.respondWith(fetch(url.href, { cache: 'no-store', credentials: 'same-origin' }).then(res => save(req, res)).catch(() => caches.match(req).then(hit => hit || caches.match('./index.html'))));
    return;
  }
  // Other sites (sign-in, the cloud database) are left alone so live connections work.
  // Google's sign-in code is kept too, so a signed-in device still opens offline.
  const sdk = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (url.origin !== self.location.origin && !url.hostname.includes('fonts.g') && !sdk) return;
  // Icons, fonts and other files: saved copy first, refreshed in the background.
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(res => (url.origin === self.location.origin || url.hostname.includes('fonts.g') || sdk) ? save(req, res) : res).catch(() => hit);
    return hit || net;
  }));
});
