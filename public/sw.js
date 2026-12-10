// Offline support. After one visit, Ankahi opens and works with no internet:
// the app, face model, phrase bank and lip examples are served from cache.
// API calls (/api/*) always go to the network; the app falls back on its own.
const CACHE = "ankahi-v5";
const CORE = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icon.svg",
  "/phrases.json",
  "/starter-examples.json",
  "/model/lipword.json",
  "/model/lipword.bin",
  "/model/lipenc.json",
  "/model/lipenc.bin",
  "/mediapipe/face_landmarker.task",
  "/mediapipe/wasm/vision_wasm_internal.js",
  "/mediapipe/wasm/vision_wasm_internal.wasm",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const networkFirst = async (req) => {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req)) || (await cache.match("/index.html")) || Response.error();
  }
};

const cacheFirst = async (req) => {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
};

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  // Hashed build files and the face model never change: serve from cache.
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/mediapipe/")) {
    event.respondWith(cacheFirst(event.request));
    return;
  }
  // Pages and data: fresh when online, cached when offline.
  event.respondWith(networkFirst(event.request));
});
