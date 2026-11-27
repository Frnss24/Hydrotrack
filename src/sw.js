import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching'
import { registerRoute } from 'workbox-routing'
import { NetworkFirst } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'

// 1. Aktivasi cepat & precaching aset utama (HTML, JS, CSS, ikon) agar aplikasi bisa dibuka saat offline
self.skipWaiting()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// 2. Caching request API katalog (/api/beverages & /api/categories) dengan NetworkFirst:
// /api/logs dibiarkan NetworkOnly agar sinkronisasi offline di logService.js tidak tertimpa cache lama
registerRoute(
  ({ url }) =>
    url.pathname.startsWith('/api/beverages') ||
    url.pathname.startsWith('/api/categories'),
  new NetworkFirst({
    cacheName: 'hydrotrack-api-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 60 * 60 * 24,
      }),
    ],
  }),
)

// 3. Listener Web Push: membangunkan Service Worker & menampilkan notifikasi
// meskipun tab atau aplikasi PWA sedang ditutup
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Waktunya Minum Air - HydroTrack',
    body: 'Yuk minum segelas air sekarang agar target hidrasi harianmu terjaga.',
    url: '/',
  }

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() }
    } catch {
      payload.body = event.data.text()
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'hydrotrack-web-push',
      renotify: true,
      data: { url: payload.url || '/' },
    }),
  )
})

// 4. Listener klik notifikasi: menutup notifikasi lalu membuka atau memfokuskan tab HydroTrack
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = event.notification.data?.url || '/'

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            return client.focus()
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl)
        }
      }),
  )
})
