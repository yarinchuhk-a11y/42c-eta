/* Network-first for this app's own files, so a GitHub Pages deploy
   replaces the home-screen copy after the new page has loaded once.
   Leaflet and the home-screen icons are cache-first.
   Cross-origin ETA, timetable, map-tile and walking-route requests
   are left to the page. */
const CACHE = "eta42c-v7";
const PRECACHE = [
  "./",
  "./index.html",
  "./eta-core.js",
  "./walk.js",
  "./onboard.js",
  "./manifest.webmanifest",
  "./vendor/leaflet/leaflet.js",
  "./vendor/leaflet/leaflet.css",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png"
];
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener("install", function (event) {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(PRECACHE);
  }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil((async function () {
    const keys = await caches.keys();
    await Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) {
      return caches.delete(key);
    }));
    await self.clients.claim();
  })());
});

function isCacheFirst(url) {
  return url.pathname.indexOf("/vendor/leaflet/") !== -1 || /\/icon-\d+\.png$/.test(url.pathname);
}

function cacheFirst(req) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (fresh) {
        if (fresh && fresh.ok) cache.put(req, fresh.clone());
        return fresh;
      });
    });
  });
}

function networkFirst(event, req) {
  return caches.open(CACHE).then(function (cache) {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, NETWORK_TIMEOUT_MS);
    return fetch(req, { cache: "no-store", signal: ctrl.signal }).then(function (fresh) {
      clearTimeout(timer);
      if (fresh && fresh.ok) cache.put(req, fresh.clone());
      return fresh;
    }).catch(function (err) {
      clearTimeout(timer);
      return cache.match(req).then(function (cached) {
        if (!cached) throw err;
        if (err && err.name === "AbortError") {
          event.waitUntil(fetch(req, { cache: "no-store" }).then(function (fresh) {
            if (fresh && fresh.ok) return cache.put(req, fresh.clone());
          }).catch(function () {}));
        }
        return cached;
      });
    });
  });
}

self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isCacheFirst(url)) {
    event.respondWith(cacheFirst(req));
    return;
  }
  event.respondWith(networkFirst(event, req));
});
