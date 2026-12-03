/* Generated into sw.js during static export. */
const VERSION = '__BUILD_VERSION__';
const FILES = __PRECACHE_FILES__;
const PREFIX = 'boca-shell-';
const CACHE = PREFIX + VERSION;
const scope = new URL(self.registration.scope);
const urlFor = path => new URL(path, scope).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(urlFor))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const relative = url.pathname.slice(scope.pathname.length);
  // JSON data always goes to the network; the app owns the validated snapshot.
  if (relative.startsWith('data/') || relative === 'data-config.json') return;
  if (req.mode === 'navigate') {
    const route = relative.replace(/\/$/,'').replace(/\.html$/,'');
    const candidates = route === '' || route === 'index' ? ['index.html'] :
      ['calendario','competiciones'].includes(route) ? [route+'.html',route+'/index.html'] : [];
    if (!candidates.length) return;
    event.respondWith((async () => {
      try { const response = await fetch(req); if (response.ok) return response; } catch {}
      const cache = await caches.open(CACHE);
      for (const candidate of candidates) { const hit = await cache.match(urlFor(candidate)); if (hit) return hit; }
      return new Response('Sin conexión. Volvé a abrir la app cuando tengas Internet.', {status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
    })());
    return;
  }
  if (relative.startsWith('_next/static/') || relative.startsWith('images/') || relative === 'manifest.webmanifest') {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(req)) || fetch(req)));
  }
});
