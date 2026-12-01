/* Network-first for this app's own files, so a GitHub Pages deploy
   replaces the home-screen copy after the new page has loaded once.
   Cross-origin ETA, timetable, map-tile and walking-route requests
   are left to the page. */
const CACHE = "eta42c-v5";

self.addEventListener("install", function (event) {
  self.skipWaiting();
  event.waitUntil(Promise.resolve());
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

self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async function () {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(req, { cache: "no-store" });
      if (fresh && fresh.ok) cache.put(req, fresh.clone());
      return fresh;
    } catch (err) {
      const cached = await cache.match(req);
      if (cached) return cached;
      throw err;
    }
  })());
});
