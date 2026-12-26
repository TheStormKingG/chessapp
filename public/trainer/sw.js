// Keeps the app and the engine on the device so saved mistakes work with no connection.
const V = 'chesstrainer-2';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'vendor/chess.js', 'engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm', 'fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2', 'icons/icon-192.png', 'pieces/board.svg', 'icons/icon-180.png',
  ...['app', 'cloud', 'store', 'games', 'analyse', 'facts', 'rules', 'engine', 'board'].map(f => `js/${f}.js`), ...['w', 'b'].flatMap(c => [...'kqrbnp'].map(p => `pieces/${c}${p}.svg`))];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('chesstrainer-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
