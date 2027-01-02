// =========================================================================
// NEXORA ARROWS - ऑफलाइन PWA सर्विस वर्कर (sw.js v1.4.11)
// =========================================================================

const CACHE_NAME = 'nexora-arrows-v1.4.11';

// वे सभी फाइलें जो 100% ऑफलाइन खेलने के लिए कैश की जाएंगी (सिर्फ relative path ./)
const OFFLINE_ASSETS = [
  './',
  './index.html',
  './offline.js',
  './manifest.json',
  './icon.png',
  './icon-192.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './icon.svg'
];

// इंस्टॉल: सभी ज़रूरी गेम और PWA फाइलें ऑफलाइन कैश में सेव करना
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(
        OFFLINE_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => Promise.resolve())
        )
      ))
      .then(() => self.skipWaiting())
  );
});

// ऐप से तुरंत नया वर्जन एक्टिवेट करने के लिए मैसेज हैंडलर
self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data.type === 'CACHE_STATUS' && event.ports && event.ports[0]) {
    caches.open(CACHE_NAME)
      .then((cache) => cache.keys())
      .then((keys) => event.ports[0].postMessage({ cache: CACHE_NAME, count: keys.length }))
      .catch(() => event.ports[0].postMessage({ cache: CACHE_NAME, count: 0 }));
  }
});

// एक्टिवेट: पुराने कैश हटाकर नया कैश तुरंत लागू करना
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// फेच: HTML और offline.js के लिए Network-First, बाकी फाइलों (आइकन/मैनिफेस्ट) के लिए Cache-First
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // सर्विस वर्कर स्क्रिप्ट को खुद कैश न करें ताकि अपडेट हमेशा मिलें
  if (url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/service-worker.js')) return;

  const isHtmlRequest =
    event.request.mode === 'navigate' ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/');

  const isOfflineJs = url.pathname.endsWith('/offline.js');

  if (isHtmlRequest || isOfflineJs) {
    const cacheKey = isOfflineJs ? './offline.js' : './index.html';
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME)
              .then((cache) => cache.put(cacheKey, clone))
              .catch(() => {});
          }
          return networkRes;
        })
        .catch(() =>
          caches.match(cacheKey, { ignoreSearch: true })
            .then((c) => c || (isHtmlRequest ? caches.match('./', { ignoreSearch: true }) : null))
            .then((c) => c || new Response(isOfflineJs ? '' : 'Offline', { status: 503, statusText: 'Offline' }))
        )
    );
    return;
  }

  // आइकन, मैनिफेस्ट और अन्य स्टैटिक फाइलों के लिए तेज़ Cache-First
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;
      return fetch(event.request)
        .then((networkResponse) => {
          if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
            return networkResponse;
          }
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME)
            .then((cache) => cache.put(event.request, clone))
            .catch(() => {});
          return networkResponse;
        })
        .catch(() => new Response('', { status: 404, statusText: 'Not Found' }));
    })
  );
});
