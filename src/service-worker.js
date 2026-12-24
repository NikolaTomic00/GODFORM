// The build supplies a content version and a list of public assets only.
const prefix = 'ascension-shell-';
const cacheName = prefix + version;
const core = files.filter(path => !path.endsWith('.png') || path.startsWith('/icon-'));
const cachePath = path => path === '/index.html' ? '/' : path;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(core.map(path => new Request(cachePath(path), { cache: 'reload' })));
    // Large illustrations are optional. Don't block offline use on them.
    await Promise.allSettled(files.filter(path => !core.includes(path)).map(path => cache.add(path)));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  if (!files.includes(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if (request.mode === 'navigate') {
      try { return await fetch(request); } catch { return cache.match(cachePath(path)); }
    }
    return (await cache.match(cachePath(path))) || fetch(request);
  })());
});
