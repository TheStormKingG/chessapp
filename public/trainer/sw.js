// Keeps the app and the engine on the device so saved mistakes work with no connection.
// Raise V after any change to the app. BIG holds what never changes under the same name, so a new version is quick to fetch.
const V = 'chesstrainer-17', BIG = 'chesstrainer-big-1';
const CODE = ['./', 'style.css', 'manifest.webmanifest', 'vendor/chess.js', ...['app', 'pull', 'cloud', 'progress', 'drills', 'store', 'games', 'analyse', 'facts', 'rules', 'coach', 'teach', 'ideas', 'engine', 'board', 'squares', 'round', 'noise', 'skills', 'practice', 'notation', 'recall', 'openings', 'shelf'].map(f => `js/${f}.js`)];
const SAME = ['bank-2.json', 'book-1.json', 'engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm', 'fonts/mona-sans-latin-wdth-normal.woff2', 'fonts/newsreader-display.woff2', 'img/grain.png', 'img/down.svg', 'icons/icon-192.png', 'icons/icon-180.png', 'pieces/board.svg', 'pieces/small.svg',
  ...['w', 'b'].flatMap(c => [...'kqrbnp'].map(p => `pieces/${c}${p}.svg`))];
async function keepSame() {
  const c = await caches.open(BIG);
  await Promise.all(SAME.map(async f => {
    if (await c.match(f)) return;
    const r = await caches.match(f) || await fetch(new Request(f, { cache: 'reload' }));
    if (!r.ok) throw new Error('could not fetch ' + f);
    await c.put(f, r);
  }));
}
self.addEventListener('install', e => e.waitUntil(Promise.all([keepSame(), caches.open(V).then(c => c.addAll(CODE.map(f => new Request(f, { cache: 'reload' }))))]).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('chesstrainer-') && x !== V && x !== BIG).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const want = e.request.mode === 'navigate' ? './' : e.request, any = { ignoreSearch: true };
  e.respondWith((async () => (await (await caches.open(V)).match(want, any)) || (await (await caches.open(BIG)).match(want, any)) || fetch(e.request))());
});
