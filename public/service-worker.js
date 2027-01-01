// =========================================================================
// NEXORA ARROWS - सर्विस वर्कर (100% ऑफलाइन कैशिंग के लिए)
// =========================================================================

// कैश का नाम और वर्जन (अपडेट होने पर इसे बदलें)
const CACHE_NAME = 'nexora-arrows-v1.2.0';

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

  const isHtmlRequest =
    event.request.mode === 'navigate' ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/');

  // HTML पेज के लिए पहले नेटवर्क से ताज़ा फाइल लो, ऑफलाइन होने पर कैश दिखाओ
  if (isHtmlRequest) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('./index.html', clone);
            });
          }
          return networkRes;
        })
        .catch(() => caches.match('./index.html').then((c) => c || caches.match('./')))
    );
    return;
  }

  // अन्य सभी फाइलों (आइकन, मैनिफेस्ट आदि) के लिए Cache-First रणनीति
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;

      return fetch(event.request).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200) {
          return networkResponse;
        }
        const clone = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, clone);
        });
        return networkResponse;
      }).catch(() => {
        // ऑफलाइन फॉलबैक
        return caches.match('./index.html');
      });
    })
  );
});
