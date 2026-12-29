self.addEventListener('install', e => {
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request)
      .then((cacheRes) => {
        // Если есть в кэше — возвращаем
        if (cacheRes) return cacheRes;

        // Иначе идём в сеть
        return fetch(event.request)
          .then((networkRes) => {
            return networkRes;
          })
          .catch(() => {
            // Сеть недоступна — возвращаем запасной Response
            return new Response('Offline', {
              status: 503,
              headers: { 'Content-Type': 'text/plain' }
            });
          });
      })
      .catch(() => {
        // Подстраховка на случай ошибки в caches.match
        return new Response('Offline', {
          status: 503,
          headers: { 'Content-Type': 'text/plain' }
        });
      })
  );
});