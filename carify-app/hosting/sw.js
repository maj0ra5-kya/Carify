// Vecchio indirizzo di Carify: sostituisce il service worker dell'app, cancella la copia offline e si toglie da solo,
// così si vede la pagina "Carify si è spostato" invece della vecchia app salvata.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) await caches.delete(k);
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach((c) => c.navigate(c.url));
    })(),
  );
});
