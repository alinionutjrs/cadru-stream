/* CADRU STREAM — Service Worker (PWA pentru toate sistemele de operare)
   Strategii:
   - /_next/static + iconițe + imagini TMDB/AniList → cache-first (offline complet)
   - navigări (pagini) → network-first cu fallback la ultimul HTML din cache → /offline
   - API GET citire (tmdb, veziaici, subtitles) → stale-while-revalidate (browse din cache)
   - EXCLUDE complet fluxul media (/api/proxy/*, /api/resolve) — niciodată cache pe player
*/
const VERSION = "v1";
const STATIC_CACHE = `cadru-static-${VERSION}`;
const PAGES_CACHE = `cadru-pages-${VERSION}`;
const API_CACHE = `cadru-api-${VERSION}`;
const IMG_CACHE = `cadru-img-${VERSION}`;
const OFFLINE_URL = "/offline";

const PRECACHE = [OFFLINE_URL, "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];

// NICIODATĂ cache pe fluxul media / player:
const NEVER_CACHE = [/\/api\/proxy\//, /\/api\/resolve/];
// API-uri de citire cache-uite SWR (browse offline):
const API_CACHEABLE = /\/api\/(title|tmdb|veziaici|recommendations|search|calendar)\//;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(PAGES_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function trimCache(cacheName, maxEntries) {
  caches.open(cacheName).then((c) =>
    c.keys().then((keys) => {
      if (keys.length <= maxEntries) return;
      c.delete(keys.slice(0, keys.length - maxEntries));
    })
  );
}

async function cacheFirst(request, cacheName, maxEntries = 200) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && (res.ok || res.type === "opaque")) {
    cache.put(request, res.clone());
    trimCache(cacheName, maxEntries);
  }
  return res;
}

async function networkFirst(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res && res.ok) {
      cache.put(request, res.clone());
      trimCache(cacheName, maxEntries);
    }
    return res;
  } catch {
    const hit = await cache.match(request);
    if (hit) return hit;
    const offline = await cache.match(OFFLINE_URL);
    if (offline) return offline;
    return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
  }
}

async function staleWhileRevalidate(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const network = fetch(request)
    .then((res) => {
      if (res && res.ok) {
        cache.put(request, res.clone());
        trimCache(cacheName, maxEntries);
      }
      return res;
    })
    .catch(() => hit);
  return hit || network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // flux media — lasă-l să treacă netrus, fără cache:
  if (NEVER_CACHE.some((re) => re.test(url.pathname))) return;

  // 1. pagini (navigări)
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, PAGES_CACHE, 30));
    return;
  }
  // 2. static Next.js (hash-uri imutabile)
  if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE, 250));
    return;
  }
  // 3. iconițe + manifest
  if (url.origin === self.location.origin && (url.pathname.startsWith("/icon-") || url.pathname === "/manifest.webmanifest")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }
  // 4. imagini postere TMDB/AniList (browse offline al catalogului)
  if (/image\.tmdb\.org|s4\.anilist\.co/.test(url.hostname)) {
    event.respondWith(cacheFirst(request, IMG_CACHE, 300));
    return;
  }
  // 5. API de citire → SWR
  if (url.origin === self.location.origin && API_CACHEABLE.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, API_CACHE, 80));
    return;
  }
  // restul cererilor trec normal (RSC payloads, subtitrări mari etc.)
});
