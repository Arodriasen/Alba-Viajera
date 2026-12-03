/* Avisos de Alba Viajera (Web Push). Lo carga el service worker de vite-plugin-pwa (workbox.importScripts).
   El servidor manda { titulo, cuerpo, url, etiqueta } cifrado (server/webPush.ts). */
self.addEventListener('push', (evento) => {
  let d = {};
  try {
    d = evento.data ? evento.data.json() : {};
  } catch {
    d = { cuerpo: evento.data ? evento.data.text() : '' };
  }
  evento.waitUntil(
    self.registration.showNotification(d.titulo || 'Alba Viajera', {
      body: d.cuerpo || '',
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      tag: d.etiqueta || undefined,
      data: { url: d.url || '/hoy' },
    }),
  );
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const url = new URL((evento.notification.data && evento.notification.data.url) || '/hoy', self.location.origin).href;
  evento.waitUntil(
    (async () => {
      const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const v of ventanas) {
        if ('navigate' in v) {
          await v.focus();
          // Recarga completa: así la app abre el viaje de la reserva (?viaje=).
          return v.navigate(url);
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
