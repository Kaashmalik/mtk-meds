/* MTK Meds Counter service worker — lets the till open with no network (Master §3).
 * - Static build assets: cache-first (they are content-hashed).
 * - Pages: network-first, falling back to the cached page when offline.
 * - /api/*: never cached; bills live in IndexedDB, not here.
 * Bump VERSION on every release; old caches are removed on activate.
 */
const VERSION = "mtk-pos-v6";
const SHELL = ["/", "/returns", "/receive", "/count", "/khata", "/complaint", "/expiry", "/close", "/setup", "/suppliers", "/reports", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)));
  // Do NOT skipWaiting automatically: updates apply between sales (Design §5).
});

self.addEventListener("message", (event) => {
  if (event.data === "apply-update") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin") || url.pathname.startsWith("/doc") || url.pathname.startsWith("/market")) return; // admin pages are never cached on a till

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(event.request).then((hit) => hit ?? fetch(event.request).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(event.request, copy)); }
        return res;
      })),
    );
    return;
  }

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(event.request, copy)); }
        return res;
      }).catch(async () => (await caches.match(event.request)) ?? (await caches.match("/")) ?? Response.error()),
    );
  }
});
