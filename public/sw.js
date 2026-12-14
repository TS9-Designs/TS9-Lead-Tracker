// Shows the tracker's alerts while it is closed, and opens the lead when one is tapped.
// It caches nothing: the tracker always loads fresh from the site.

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { title: 'TS9 Lead Tracker', body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'TS9 Lead Tracker', {
      body: data.body || '',
      tag: data.tag,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: data.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const tab = open.find((c) => new URL(c.url).origin === self.location.origin)
      if (tab) {
        // The tracker moves itself to the lead, without reloading.
        tab.postMessage({ type: 'open', url })
        return tab.focus()
      }
      return self.clients.openWindow(url)
    })(),
  )
})
