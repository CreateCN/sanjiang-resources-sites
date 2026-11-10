// Only this self-contained document is cached. Public pages always use the network.
const fallbackPage = '/loading/';
const cacheName = 'sjrs-navigation-recovery-v1';
const publicPage = /^\/(?:guides(?:\/[^/]+)?|(?:resources|scenarios)\/[^/]+|about|feedback|updates)?\/?$/;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName)
    .then((cache) => cache.add(new Request(fallbackPage, { cache: 'reload' })))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !publicPage.test(url.pathname)) return;
  event.respondWith(loadPage(request));
});

async function loadPage(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let response;
  try {
    response = await fetch(request, { signal: controller.signal });
    if (response.status < 500) return response;
  } catch {
    // The recovery document is available even when the server is unreachable.
  } finally {
    clearTimeout(timer);
  }
  const fallback = await caches.match(fallbackPage, { cacheName });
  if (!fallback) return response ?? Response.error();
  return new Response(fallback.body, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}
