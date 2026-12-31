// Alerts, and a friendly page without internet. Pages and data are never stored, so nobody sees old numbers or another person's data.
const OFFLINE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No internet</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:17px/1.5 system-ui,sans-serif;background:#f5f5f7;color:#191817;text-align:center;padding:24px}h1{font-size:26px;letter-spacing:-.02em;margin:0 0 6px}p{margin:0 0 22px;color:#55534d}a{display:inline-block;background:#36560a;color:#fff;text-decoration:none;border-radius:99px;padding:14px 28px;font-weight:600}@media(prefers-color-scheme:dark){body{background:#121311;color:#f3f3ee}p{color:#b5b4ab}a{background:#b4e35c;color:#191817}}</style>
<div><h1>No internet</h1><p>Your timer keeps running on our side.<br>Check your connection and try again.</p><a href="">Try again</a></div></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* shown with the default text */ }
  e.waitUntil(self.registration.showNotification(d.title || 'WEFIK HR', { body: d.body || '', tag: d.tag, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { link: d.link || '/notifications' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Only pages of this site.
  const raw = String(e.notification.data?.link || '/');
  const url = new URL(raw.startsWith('/') && !raw.startsWith('//') ? raw : '/notifications', self.location.origin).href;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (open) { await open.focus(); return open.navigate(url).catch(() => self.clients.openWindow(url)); }
    return self.clients.openWindow(url);
  })());
});
