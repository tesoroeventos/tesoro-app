const CACHE = 'tesoro-v35';
const SHELL = ['./', 'index.html', 'estilos.css', 'app.js', 'base.js', 'fechas-app.js', 'novedades.js', 'presupuestos.js', 'finanzas.js', 'gastos.js', 'catalogos.js', 'importar.js', 'consultas.js', 'metas.js', 'hoja/comun.js', 'hoja/guardado.js', 'hoja/editor.js', 'hoja/dibujo.js', 'hoja/pestanas-plano-luces.js', 'hoja/pestana-lista.js', 'hoja/lectura.js', 'hoja/pdf.js', 'hoja/copias.js', 'vendor/jspdf.umd.min.js', 'documento-presupuesto.js', 'montos.js', 'manifest.webmanifest', 'iconos/logo.png', 'iconos/icono-192.png',
  'fuentes/barlow-latin-400-normal.woff2', 'fuentes/barlow-latin-500-normal.woff2', 'fuentes/barlow-latin-600-normal.woff2', 'fuentes/barlow-condensed-latin-600-normal.woff2', 'fuentes/barlow-condensed-latin-700-normal.woff2', 'fuentes/permanent-marker-latin-400-normal.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// La API nunca se cachea acá: la app guarda su última agenda por su cuenta.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      const copia = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copia));
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))),
  );
});

// Avisos push: consultas del bot de WhatsApp. Al tocarlos se abre la app en esa pantalla.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { cuerpo: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Tesoro Eventos', {
    body: d.cuerpo || '', tag: d.tag, data: { url: d.url || '/' }, icon: 'iconos/icono-192.png', badge: 'iconos/icono-192.png',
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
    const abierta = ventanas.find((v) => v.url.startsWith(self.location.origin));
    // Si la ventana no se deja mover (no la controla este service worker), se abre una nueva.
    if (abierta) return abierta.focus().then(() => abierta.navigate(url)).catch(() => self.clients.openWindow(url));
    return self.clients.openWindow(url);
  }));
});
