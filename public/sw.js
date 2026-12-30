/* Makes the game an installable app that runs with no internet.
   server.js replaces the version automatically. On a static host, change it by hand after every edit. */
const VERSION = "usiku-rush-v2";
const FILES = ["./", "index.html", "css/style.css", "js/data.js", "js/audio.js", "js/world.js", "js/creatures.js",
  "js/game.js", "js/ui.js", "js/online.js", "js/arena.js", "js/brand.js", "manifest.webmanifest", "icons/icon.svg",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("usiku-rush-") && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Saved copy first (instant, works offline). A new version is downloaded in the background and used next launch.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((cache) =>
    cache.match(e.request, { ignoreSearch: true }).then((hit) =>
      hit || fetch(e.request).catch(() => (e.request.mode === "navigate" ? cache.match("index.html") : Response.error())))));
});
