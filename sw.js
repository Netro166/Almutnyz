/* كاشير المتميز — service worker
   غيّر رقم النسخة عند كل تحديث لـ index.html ليظهر شريط «يوجد تحديث جديد» */
const VERSION = 'v3';
const SHELL = 'kasher-shell-' + VERSION;
const RUNTIME = 'kasher-rt-' + VERSION;
const PRECACHE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-180.png'];
const CDN = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'storage.googleapis.com', 'cdnjs.cloudflare.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => Promise.all(PRECACHE.map(u => c.add(u).catch(() => {})))));
  /* ما نعمل skipWaiting تلقائياً: ينتظر ضغطة «تحديث الآن» حتى ما ينقطع بيع جارٍ */
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== SHELL && k !== RUNTIME && k.startsWith('kasher-')).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function swr(req, cacheName, key) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(key || req, { ignoreSearch: !!key });
  const net = fetch(req).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(key || req, res.clone()).catch(() => {});
    return res;
  }).catch(() => null);
  if (hit) { net.catch(() => {}); return hit; }
  const res = await net;
  return res || new Response('', { status: 504, statusText: 'offline' });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  /* لا نخزّن Supabase أبداً (REST ولا websocket) */
  if (/supabase\.(co|in)$/.test(url.hostname) || url.pathname.startsWith('/rest/') || url.pathname.startsWith('/realtime/') || url.pathname.startsWith('/auth/')) return;
  if (req.headers.get('upgrade') === 'websocket') return;

  if (req.mode === 'navigate') {
    e.respondWith(swr(req, SHELL, './index.html').then(r => r.status === 504 ? caches.match('./index.html').then(x => x || r) : r));
    return;
  }
  if (url.origin === self.location.origin) { e.respondWith(swr(req, SHELL)); return; }
  if (CDN.includes(url.hostname)) { e.respondWith(swr(req, RUNTIME)); return; }
});
