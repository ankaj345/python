// Offline support: the app's own files are cached on install; everything else is cached the first time it loads.
const VERSION = 'rx-v3'
const CORE = [
  './', 'index.html', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'lib/view.js', 'lib/epub.js', 'lib/epubcfi.js', 'lib/mobi.js', 'lib/fb2.js', 'lib/comic-book.js',
  'lib/fixed-layout.js', 'lib/paginator.js', 'lib/pdf.js', 'lib/progress.js', 'lib/overlayer.js',
  'lib/text-walker.js', 'lib/search.js', 'lib/vendor/zip.js', 'lib/vendor/fflate.js',
  'lib/vendor/pdfjs/pdf.mjs', 'lib/vendor/pdfjs/pdf.worker.mjs',
  'lib/vendor/pdfjs/text_layer_builder.css', 'lib/vendor/pdfjs/annotation_layer_builder.css',
]
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (!/^https?:$/.test(url.protocol)) return
  const own = url.origin === location.origin
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)
  if (!own && !fonts) return
  // own pages: network first so updates arrive, cache as fallback; everything else: cache first
  if (own && (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/app.js'))) {
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res })
      .catch(() => caches.match(req).then(r => r || caches.match('index.html'))))
    return
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)) }
    return res
  })))
})
