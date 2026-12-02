// Service worker di Carify (generato da pwa/build.mjs — non modificare web-build/sw.js a mano).
const VERSION = '__VERSION__';
const CACHE = `carify-${VERSION}`;
const PRECACHE = __PRECACHE__;

// una pagina HTML al posto di un file (script, font, immagine) è un errore del server: mai salvarla
const isFile = (path) => /\.[^/]+$/.test(path) && !path.endsWith('.html');
const usable = (path, res) => res.ok && res.type === 'basic' && !(isFile(path) && (res.headers.get('content-type') || '').includes('text/html'));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) =>
        Promise.all(
          PRECACHE.map((path) =>
            fetch(path, { cache: 'no-cache' }).then((res) => {
              if (!usable(path, res)) throw new Error(`Carify: file non valido ${path}`);
              return c.put(path, res);
            }),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('carify-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Firebase, Google e ogni altro dominio passano sempre dalla rete
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;
  // percorsi riservati di Firebase (accesso, configurazione) e pagina di accesso dall'app: sempre e solo rete
  if (url.pathname.startsWith('/__/') || url.pathname === '/accedi.html') return;
  // solo le pagine dell'app (senza estensione) diventano la copia offline di index.html
  if (req.mode === 'navigate' && /\.[^/]+$/.test(url.pathname)) return;

  // pagine dell'app: prima la rete (versione aggiornata), senza rete l'app salvata
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put('/index.html', res.clone()));
          return res;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }

  // file con l'impronta nel nome: non cambiano mai, quindi prima la copia salvata
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (usable(url.pathname, res)) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});

// ---------- notifiche push (inviate dal server di Carify tramite Firebase Cloud Messaging) ----------

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { data: { title: 'Carify', body: event.data ? event.data.text() : '' } };
  }
  const d = payload.data || payload.notification || payload;
  event.waitUntil(
    self.registration.showNotification(d.title || 'Carify', {
      body: d.body || '',
      tag: d.tag || undefined,
      icon: '/icons/icon-192.png',
      badge: '/icons/maskable-192.png',
      data: { url: typeof d.url === 'string' && d.url.startsWith('/') ? d.url : '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) return open.focus().then((c) => (c && 'navigate' in c ? c.navigate(url) : c));
      return self.clients.openWindow(url);
    }),
  );
});
