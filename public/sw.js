/* TIXORA V32. Only public static offline resources are stored.
 * Never cache live HTML, Next.js responses, API requests, tickets or user data.
 * Bump the cache version when the offline pages change.
 */
const CACHE_PREFIX = 'tixora-offline-';
const CACHE_NAME = CACHE_PREFIX + 'v32-1';
const OFFLINE = { fr: '/pwa/offline-fr.html', ar: '/pwa/offline-ar.html' };
const ICON = '/branding/icon-192.png';
const STATIC = [OFFLINE.fr, OFFLINE.ar, ICON];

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
  const locale = /^\/ar(?:\/|$)/.test(url.pathname) ? 'ar' : 'fr';
  const response = await caches.open(CACHE_NAME).then(cache => cache.match(OFFLINE[locale])).catch(() => undefined);
  return response || new Response(locale === 'ar' ? 'تيكسورا — لا يوجد اتصال بالإنترنت. أعد المحاولة عند الاتصال.' : 'TIXORA — Hors connexion. Réessayez lorsque vous êtes connecté.', {
    status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // No API, RSC, document downloads, event covers or account data are intercepted.
  if (request.mode === 'navigate' && (url.pathname === '/' || /^\/(fr|ar)(?:\/|$)/.test(url.pathname)) && !/\.[^/]+$/.test(url.pathname)) {
    event.respondWith(fetch(request, { cache: 'no-store' }).catch(() => offlinePage(url)));
    return;
  }
  // The sole image cached is the public, fixed branding icon used by offline pages.
  if (url.pathname === ICON && !url.search && request.destination === 'image') {
    event.respondWith(fetch(request).catch(async () => (await (await caches.open(CACHE_NAME)).match(ICON)) || Response.error()));
  }
});

// V41: intentionally generic. No order ID, customer identity or ticket data on the lock screen.
self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('TIXORA', {
    body: 'Nouvelle activité. Ouvrez votre compte. | نشاط جديد، افتح حسابك.',
    icon: ICON, tag: 'tixora-activity', data: { path: '/fr/account#activite' },
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const account = windows.find(client => {const u=new URL(client.url);return u.origin===self.location.origin&&/^\/(fr|ar)\/account\/?$/.test(u.pathname);});
    if(account){const u=new URL(account.url);u.hash='activite';await account.navigate(u.href);return account.focus();}
    const arabic = windows.some(client => {const u=new URL(client.url);return u.origin===self.location.origin&&/^\/ar(?:\/|$)/.test(u.pathname);});
    return self.clients.openWindow((arabic?'/ar':'/fr')+'/account#activite');
  })());
});
