self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  const message = event.data?.json() || {};
  event.waitUntil(self.registration.showNotification('Sem Aperto', {
    body: message.body || 'Você tem um novo aviso no Sem Aperto.',
    icon: '/app-192.png',
    tag: message.tag || 'sem-aperto',
    data: { url: '/?avisos=1' },
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const url = new URL(event.notification.data.url, self.location.origin);
    if (pages.length) {
      await pages[0].navigate(url.href);
      return pages[0].focus();
    }
    return self.clients.openWindow(url.href);
  })());
});
