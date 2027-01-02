// =========================================================================
// NEXORA ARROWS - सर्विस वर्कर (100% ऑफलाइन कैशिंग के लिए)
// =========================================================================

// कैश का नाम और वर्जन (अपडेट होने पर इसे बदलें)
const CACHE_NAME = 'nexora-arrows-v1.4.8';

// वे सभी फाइलें जो ऑफलाइन चलाने के लिए सेव की जाएंगी (सिर्फ relative path ./)
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon.png',
  './icon-192.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './icon.svg'
];

// इंस्टॉल इवेंट: पहली बार खुलने पर सारी फाइलें कैश में भरना
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        ASSETS_TO_CACHE.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {
            // अगर कोई विकल्पिक आइकन उपलब्ध न हो तो इंस्टॉल फेल न हो
            return Promise.resolve();
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// ऐप से तुरंत अपडेट सक्रिय करने के लिए मैसेज हैंडलर
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// एक्टिवेट इवेंट: पुराने वर्जन के बेकार कैश को हटाना
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// फेच इवेंट: HTML के लिए Network-First (ताकि अपडेट तुरंत दिखें) और बाकी फाइलों के लिए Cache-First
self.addEventListener('fetch', (event) => {
  // केवल GET और एक ही ओरिजिन के अनुरोध संभालें
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // सर्विस वर्कर फ़ाइल को खुद कैश न करें ताकि अपडेट हमेशा मिलें
  if (url.pathname.endsWith('/service-worker.js')) return;

  const isHtmlRequest =
    event.request.mode === 'navigate' ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/');

  // HTML पेज के लिए पहले नेटवर्क से ताज़ा फाइल लो, ऑफलाइन होने पर कैश दिखाओ (शॉर्टकट query सहित)
  if (isHtmlRequest) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME)
              .then((cache) => cache.put('./index.html', clone))
              .catch(() => {});
          }
          return networkRes;
        })
        .catch(() =>
          caches.match('./index.html', { ignoreSearch: true })
            .then((c) => c || caches.match('./', { ignoreSearch: true }))
            .then((c) => c || new Response('Offline', { status: 503, statusText: 'Offline' }))
        )
    );
    return;
  }

  // अन्य सभी फाइलों (आइकन, मैनिफेस्ट आदि) के लिए Cache-First रणनीति
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;

      return fetch(event.request).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
          return networkResponse;
        }
        const clone = networkResponse.clone();
        caches.open(CACHE_NAME)
          .then((cache) => cache.put(event.request, clone))
          .catch(() => {});
        return networkResponse;
      }).catch(() => new Response('', { status: 404, statusText: 'Not Found' }));
    })
  );
});
