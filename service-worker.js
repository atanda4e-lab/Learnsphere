/* ============================================================
   LEARNSPHERE SERVICE WORKER
   Updated PWA cache and offline support
============================================================ */

const CACHE_NAME = "learnsphere-v2";

const APP_FILES = [
    "/",
    "/index.html",
    "/manifest.json",

    // App icons
    "/images/icon-192.png",
    "/images/icon-512.png",
    "/images/favicon-48.png",
    "/images/apple-touch-icon.png"
];


/* ============================================================
   INSTALL
============================================================ */

self.addEventListener("install", (event) => {

    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                return cache.addAll(APP_FILES);
            })
            .then(() => {
                return self.skipWaiting();
            })
    );

});


/* ============================================================
   ACTIVATE
============================================================ */

self.addEventListener("activate", (event) => {

    event.waitUntil(

        caches.keys().then((cacheNames) => {

            return Promise.all(

                cacheNames
                    .filter((cacheName) => {
                        return cacheName.startsWith("learnsphere-") &&
                               cacheName !== CACHE_NAME;
                    })
                    .map((cacheName) => {
                        return caches.delete(cacheName);
                    })

            );

        }).then(() => {

            return self.clients.claim();

        })

    );

});


/* ============================================================
   FETCH
============================================================ */

self.addEventListener("fetch", (event) => {

    if (event.request.method !== "GET") {
        return;
    }

    const requestURL = new URL(event.request.url);

    if (requestURL.origin !== self.location.origin) {
        return;
    }

    event.respondWith(

        fetch(event.request)
            .then((response) => {

                if (response && response.status === 200) {

                    const responseClone = response.clone();

                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(event.request, responseClone);
                    });

                }

                return response;

            })
            .catch(() => {

                return caches.match(event.request)
                    .then((cachedResponse) => {

                        return cachedResponse || caches.match("/index.html");

                    });

            })

    );

});