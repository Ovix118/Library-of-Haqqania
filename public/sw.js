const STATIC_CACHE = "haqqania-static-v7";
const RUNTIME_CACHE = "haqqania-runtime-v7";
const APP_SHELL_ASSETS = [
  "/",
  "/favicon.ico",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
  "/icons/icon-maskable-512x512.png",
  "/apple-touch-icon.png",
  "/icon.svg",
  "/screenshots/desktop-catalog.png",
  "/screenshots/mobile-catalog.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .catch(() => {})
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== RUNTIME_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isExcludedRequest(request, url) {
  if (request.method !== "GET") return true;
  if (url.protocol !== "http:" && url.protocol !== "https:") return true;

  // Never cache authenticated requests or requests carrying API keys
  if (request.headers.has("authorization") || request.headers.has("apikey")) {
    return true;
  }

  // Never cache Next.js App Router RSC / dynamic data payloads
  if (request.headers.get("rsc") === "1" || url.searchParams.has("_rsc")) {
    return true;
  }

  // Never cache internal API, auth, admin, SW/manifest, Digital Asset Links, or dev/HMR endpoints
  if (url.origin === self.location.origin) {
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return true;
    if (url.pathname === "/auth" || url.pathname.startsWith("/auth/")) return true;
    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return true;
    if (url.pathname === "/sw.js") return true;
    if (url.pathname === "/manifest.json" || url.pathname === "/manifest.webmanifest") return true;
    if (url.pathname.startsWith("/.well-known/")) return true;
    if (url.pathname.startsWith("/_next/webpack-hmr")) return true;
    if (url.pathname.startsWith("/_next/static/development/")) return true;
    if (url.pathname.startsWith("/_next/data/")) return true;
  }

  // Never cache ANY Supabase or Auth/REST requests (Auth, PostgREST, RPC, Realtime, Storage, Edge Functions)
  if (
    url.hostname === "supabase.co" ||
    url.hostname.endsWith(".supabase.co") ||
    url.hostname.endsWith(".supabase.in") ||
    url.hostname.includes("supabase") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/rest/v1/") ||
    url.pathname.startsWith("/storage/v1/") ||
    url.pathname.startsWith("/realtime/v1/") ||
    url.pathname.startsWith("/functions/v1/")
  ) {
    return true;
  }

  return false;
}

// Cache-first for immutable hashed Next.js static bundles, icons, screenshots, images & fonts
function isStaticAsset(url) {
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/_next/static/")) return true;
    if (url.pathname.startsWith("/icons/")) return true;
    if (url.pathname.startsWith("/screenshots/")) return true;
    if (url.pathname.startsWith("/assets/")) return true;
    if (/\.(?:css|js|mjs|woff2?|ttf|otf|png|jpg|jpeg|webp|svg|ico)$/i.test(url.pathname)) {
      return true;
    }
  }
  if (
    url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com"
  ) {
    return true;
  }
  return false;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (isExcludedRequest(request, url)) {
    return;
  }

  // 1. App shell navigation requests: strict Network-First so live catalog stays fresh, with offline shell fallback
  if (request.mode === "navigate" || request.headers.get("accept")?.includes("text/html")) {
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches
              .open(RUNTIME_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const home = await caches.match("/");
          if (home) return home;
          return new Response("", { status: 503, statusText: "Offline" });
        })
    );
    return;
  }

  // 2. Static assets only (hashed Next.js bundles, CSS/JS, icons, screenshots, fonts): Cache-first with background refresh
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.status === 200 && (res.type === "basic" || res.type === "cors")) {
              cache.put(request, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});
