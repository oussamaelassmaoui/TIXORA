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

// V41.1: only the selected public language persists on the device.
// This separate cache contains a synthetic locale string, never account or API data.
const PREF_CACHE = 'tixora-push-preferences-v1';
const PREF_KEY = new URL('/pwa/push-locale-v1', self.location.origin).href;
const PUSH_TEXT = {
  reservation_created: ['Réservation enregistrée. Consultez vos billets.', 'تم تسجيل الحجز. راجع تذاكرك.'],
  payment_confirmed: ['Paiement confirmé. Vos billets sont disponibles.', 'تم تأكيد الدفع. تذاكرك متاحة.'],
  reservation_cancelled: ['Réservation annulée. Consultez votre compte.', 'تم إلغاء الحجز. راجع حسابك.'],
  reservation_expired: ['Réservation expirée. Consultez votre compte.', 'انتهت مهلة الحجز. راجع حسابك.'],
  refund_requested: ['Demande de remboursement en attente.', 'طلب الاسترجاع قيد الانتظار.'],
  refund_confirmed: ['Remboursement confirmé. Consultez votre compte.', 'تم تأكيد الاسترجاع. راجع حسابك.'],
  event_changed: ['Les informations de votre événement ont changé.', 'تم تعديل معلومات فعاليتك.'],
  event_unavailable: ['Un événement a été retiré du catalogue. Consultez votre compte.', 'تم سحب فعالية من القائمة. راجع حسابك.'],
  event_available: ['Un événement est de nouveau publié.', 'تم نشر فعالية مجدداً.'],
  event_reminder: ['Votre événement commence dans moins de 24 h.', 'تبدأ فعاليتك خلال أقل من 24 ساعة.'],
};
const GENERIC_PUSH = ['Nouvelle activité. Ouvrez votre compte.', 'نشاط جديد. افتح حسابك.'];
const publicLocale = value => value === 'ar' || value === 'fr' ? value : null;
self.addEventListener('message', event => {
  if (event.data?.type !== 'TIXORA_PUSH_LOCALE') return;
  const locale = publicLocale(event.data.locale);
  let source;
  try { source = new URL(event.source?.url); } catch { return; }
  if (!locale || source.origin !== self.location.origin || !new RegExp('^/'+locale+'(?:/|$)').test(source.pathname)) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(PREF_CACHE);
      await cache.put(PREF_KEY, new Response(locale, { headers: { 'Content-Type': 'text/plain' } }));
    } catch { /* The notification still works with a default language. */ }
  })());
});
async function pushLocale() {
  try {
    const cache = await caches.open(PREF_CACHE);
    const saved = await cache.match(PREF_KEY);
    const locale = saved && publicLocale(await saved.text());
    if (locale) return locale;
  } catch { /* Storage might be unavailable. */ }
  try {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const visible = windows.find(client => client.visibilityState === 'visible' && new URL(client.url).origin === self.location.origin && /^\/(fr|ar)(?:\/|$)/.test(new URL(client.url).pathname));
    if (visible) return new URL(visible.url).pathname.split('/')[1];
  } catch { /* No open page is needed for receiving alerts. */ }
  return /^ar(?:-|$)/i.test(self.navigator?.language ?? '') ? 'ar' : 'fr';
}
async function currentPushKind() {
  // Empty-body VAPID transport remains untouched. Resolve only an allowlisted
  // kind using the existing same-origin HttpOnly session and the device hash.
  let timer;
  try {
    const subscription = await self.registration.pushManager?.getSubscription();
    if (!subscription?.endpoint) return null;
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(subscription.endpoint));
    const device = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
    const abort = new AbortController();
    timer = setTimeout(() => abort.abort(), 3500);
    const response = await fetch(new URL('/api/customer/notifications/push/preview', self.location.origin), {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ device }), signal: abort.signal,
    });
    if (!response.ok) return null;
    const result = await response.json();
    return typeof result?.kind === 'string' && Object.prototype.hasOwnProperty.call(PUSH_TEXT, result.kind) ? result.kind : null;
  } catch { return null; }
  finally { if (timer !== undefined) clearTimeout(timer); }
}
self.addEventListener('push', event => {
  event.waitUntil((async () => {
    const [locale, kind] = await Promise.all([pushLocale(), currentPushKind()]);
    const body = (kind ? PUSH_TEXT[kind] : GENERIC_PUSH)[locale === 'ar' ? 1 : 0];
    await self.registration.showNotification('TIXORA', {
      body, icon: ICON, tag: 'tixora-activity', lang: locale, dir: locale === 'ar' ? 'rtl' : 'ltr',
      data: { locale },
    });
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const locale = publicLocale(event.notification.data?.locale) || await pushLocale();
    const path = '/'+locale+'/account#activite';
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const account = windows.find(client => {const u=new URL(client.url);return u.origin===self.location.origin&&/^\/(fr|ar)\/account\/?$/.test(u.pathname);});
    if(account){
      await account.navigate(new URL(path,self.location.origin).href);
      return account.focus();
    }
    return self.clients.openWindow(path);
  })());
});
