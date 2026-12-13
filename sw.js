/* Service worker: zorgt dat de app ook zonder internet opent.
   Eigen bestanden komen eerst uit de cache en worden op de achtergrond ververst,
   dus een nieuwe versie zie je de keer daarna. Verzoeken naar Apps Script lopen er niet door. */
const CACHE = "vriezer-v3";
const FILES = ["./", "./index.html", "./manifest.json", "./icon-180.png", "./icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const key = req.mode === "navigate" ? "./index.html" : req;
    const cached = await cache.match(key, { ignoreSearch: true });
    const fresh = fetch(req).then(r => {
      if (r.ok) cache.put(key, r.clone());
      return r;
    });
    if (cached) { e.waitUntil(fresh.catch(() => {})); return cached }
    return fresh;
  }));
});
