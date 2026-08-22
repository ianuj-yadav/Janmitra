/*
 * JanMitra AI — service worker
 * Conservative strategy:
 *   • GET /_next/static… + fonts + icons (same-origin static): cache-first
 *   • GET /api/v1/schemes* (page data, any origin): network-first, cache fallback
 *   • navigations: network, offline fallback page (/offline)
 *   • everything else (incl. all POST/PATCH/DELETE): never intercepted
 */
const VERSION = "v1";
const STATIC_CACHE = `janmitra-static-${VERSION}`;
const PAGES_CACHE = `janmitra-pages-${VERSION}`;
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(PAGES_CACHE);
        await cache.add(new Request(OFFLINE_URL, { cache: "reload" }));
      } catch {
        /* offline page precache is best-effort */
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE && key !== PAGES_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

/** cache-first for immutable same-origin assets */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    try {
      await cache.put(request, response.clone());
    } catch {
      /* not cacheable — ignore */
    }
  }
  return response;
}

/** network-first with cache (and optional offline page) fallback */
async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      try {
        await cache.put(request, response.clone());
      } catch {
        /* not cacheable — ignore */
      }
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (fallbackUrl) {
      const offline = await caches.match(fallbackUrl);
      if (offline) return offline;
    }
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // NEVER intercept mutations or non-GET API traffic.
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // same-origin static assets: build output, fonts, icons, images
  // (never cache /sw.js itself)
  const isStaticAsset =
    url.origin === self.location.origin &&
    url.pathname !== "/sw.js" &&
    (url.pathname.startsWith("/_next/static/") ||
      url.pathname.startsWith("/icon-") ||
      /\.(css|js|woff2?|ttf|otf|png|svg|jpg|jpeg|webp|avif|ico)$/.test(url.pathname));
  if (isStaticAsset) {
    event.respondWith(cacheFirst(request, STATIC_CACHE).catch(() => fetch(request)));
    return;
  }

  // scheme page data (works for same-origin proxies and the API origin alike)
  if (url.pathname.startsWith("/api/v1/schemes")) {
    event.respondWith(
      networkFirst(request, PAGES_CACHE, OFFLINE_URL).catch(
        () => new Response("Offline", { status: 503, statusText: "Offline" })
      )
    );
    return;
  }

  // document navigations: network with offline fallback page
  if (request.mode === "navigate") {
    event.respondWith(
      networkFirst(request, PAGES_CACHE, OFFLINE_URL).catch(() => fetch(request))
    );
    return;
  }
});
