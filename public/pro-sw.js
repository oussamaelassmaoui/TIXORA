/* TIXORA PRO V51. Static scanner shell only, no authenticated responses.
 * Never cache live HTML, Next.js responses, API requests, tickets or user data.
 * Bump the cache version when the offline pages change.
 */
const CACHE_PREFIX = 'tixora-pro-offline-';
const CACHE_NAME = CACHE_PREFIX + 'v51-1';
const OFFLINE = { fr: '/pwa/pro-offline-fr.html', ar: '/pwa/pro-offline-ar.html' };
const ICON = '/branding/pro-icon-192.png';
const STATION = ['/pro/offline-scanner.html','/pro/offline-scanner-v51.js','/pro/offline-scanner-v51.css'];
const STATIC = [OFFLINE.fr, OFFLINE.ar, ICON,...STATION];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(STATIC.map(path => new Request(new URL(path, self.location.origin), {
      cache: 'reload', credentials: 'omit', redirect: 'error',
    })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function offlinePage(url) {
  const locale = /^\/pro\/ar(?:\/|$)/.test(url.pathname) ? 'ar' : 'fr';
  const response = await caches.open(CACHE_NAME).then(cache => cache.match(OFFLINE[locale])).catch(() => undefined);
  return response || new Response(locale === 'ar' ? 'تيكسورا برو — لا يوجد اتصال بالإنترنت. أعد المحاولة عند الاتصال.' : 'TIXORA PRO — Hors connexion. Réessayez lorsque vous êtes connecté.', {
    status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // No API, RSC, document downloads, event covers or account data are intercepted.
  // Cache only the exact static station shell. Language query does not change HTML.
  // No authenticated request or mutation is intercepted or background queued.
  if (STATION.includes(url.pathname) && (url.pathname===STATION[0] ? request.mode==='navigate' : !url.search)) {
    event.respondWith((async () => {
      const cache=await caches.open(CACHE_NAME);
      return (await cache.match(url.pathname)) || fetch(request,{cache:'no-store'});
    })());
    return;
  }

  if (request.mode === 'navigate' && (url.pathname === '/pro/' || /^\/pro\/(fr|ar)\/?$/.test(url.pathname))) {
    event.respondWith(fetch(request, { cache: 'no-store' }).catch(() => offlinePage(url)));
    return;
  }
  // The sole image cached is the public, fixed branding icon used by offline pages.
  if (url.pathname === ICON && !url.search && request.destination === 'image') {
    event.respondWith(fetch(request).catch(async () => (await (await caches.open(CACHE_NAME)).match(ICON)) || Response.error()));
  }
});
