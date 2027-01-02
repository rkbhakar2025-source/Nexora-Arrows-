// =========================================================================
// NEXORA ARROWS - ऑफलाइन PWA मैनेजर (offline.js v1.4.11)
// सर्विस वर्कर रजिस्ट्रेशन, परसिस्टेंट स्टोरेज और ऑटो-अपडेट हैंडलिंग
// =========================================================================
(function () {
  'use strict';

  const SW_URL = './sw.js?v=1.4.11';
  let activeReg = null;
  let reloading = false;

  // ब्राउज़र को गेम का ऑफलाइन कैश व सेव डेटा सुरक्षित रखने को कहें
  function requestPersistentStorage() {
    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        navigator.storage.persisted()
          .then((already) => { if (!already) return navigator.storage.persist(); })
          .catch(() => {});
      }
    } catch (e) {}
  }

  // ऑफलाइन सर्विस वर्कर रजिस्टर और अपडेट चेक करना
  function registerOfflineWorker() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) {
      return;
    }

    const hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloading) {
        reloading = true;
        window.location.reload();
      }
    });

    const startReg = () => {
      navigator.serviceWorker
        .register(SW_URL, { scope: './', updateViaCache: 'none' })
        .then((reg) => {
          activeReg = reg;
          reg.update().catch(() => {});

          // नया वर्कर मिलते ही तुरंत सक्रिय करें
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                newWorker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
        })
        .catch(() => {});
    };

    if (document.readyState === 'complete') {
      startReg();
    } else {
      window.addEventListener('load', startReg, { once: true });
    }

    // ऐप दोबारा खुलने पर अपडेट जांचें
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && activeReg) {
        activeReg.update().catch(() => {});
      }
    });
  }

  // पब्लिक हेल्पर API (जाँच या मैनुअल अपडेट के लिए)
  window.NexoraOffline = {
    isOnline: () => (typeof navigator.onLine === 'boolean' ? navigator.onLine : true),
    updateCache: () => (activeReg ? activeReg.update().catch(() => {}) : Promise.resolve()),
    getCacheStatus: () => new Promise((resolve) => {
      const ctrl = navigator.serviceWorker && navigator.serviceWorker.controller;
      if (!ctrl) {
        resolve({ ready: false, cache: '', count: 0 });
        return;
      }
      const ch = new MessageChannel();
      const timer = setTimeout(() => resolve({ ready: true, cache: '', count: 0 }), 1200);
      ch.port1.onmessage = (ev) => {
        clearTimeout(timer);
        resolve({ ready: true, cache: ev.data.cache || '', count: ev.data.count || 0 });
      };
      ctrl.postMessage({ type: 'CACHE_STATUS' }, [ch.port2]);
    })
  };

  requestPersistentStorage();
  registerOfflineWorker();
})();
