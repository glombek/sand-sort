// Network-first service worker: always fetch the latest files when online,
// fall back to the cache when offline.
// tools/build.js replaces this name with a hash of the files when the site is deployed.
const CACHE = 'sandsort-preview-1748b3534526';
const ASSETS = [
  './', 'index.html', 'style.css', 'solver.js', 'par-worker.js', 'manifest.webmanifest',
  'js/palette.js', 'js/analytics.js', 'js/generator.js', 'js/state.js', 'js/score.js', 'js/audio.js',
  'js/canvas.js', 'js/jars.js', 'js/render.js', 'js/ui.js', 'js/input.js', 'js/moves.js',
  'js/win.js', 'js/replay.js', 'js/share.js', 'js/menu.js', 'js/limit.js', 'js/friend.js',
  'js/daily.js', 'js/boot.js',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('sandsort-preview-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 4000);
      const res = await fetch(req, { cache: 'no-cache', signal: ctl.signal });
      clearTimeout(timer);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return (await cache.match(req, { ignoreSearch: true })) ||
             (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
    }
  })());
});
