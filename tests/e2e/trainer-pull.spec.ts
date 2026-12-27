import { chromium, devices, expect, test, webkit, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';

// Publishes new versions of the trainer to a browser that already has one saved, and pulls down once.
// iPhones run WebKit, so this runs there as well as in Chromium.
const ROOT = join(process.cwd(), 'public', 'trainer');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

// Two short lost games. Chess.com and the sign-in service are answered here, never by the real ones.
const pgn = '[Event "Live Chess"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Na5 6. Qf3 Bg4 7. Qg3 Qe7 8. Qxe5 Qxe5+ 0-1';
const game = (n: number) => ({ url: `https://www.chess.com/game/live/${n}`, pgn, uuid: `aaaaaaa${n}-000${n}-11f2-98c5-00000000000${n}`, end_time: Math.floor(Date.now() / 1000) - 600 * n, time_class: 'rapid', rules: 'chess',
  white: { username: 'tester', rating: 800, result: 'resigned' }, black: { username: 'rival', rating: 800, result: 'win' } });

let server: Server, origin = '', version = 1, down = false;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (down) { req.socket.destroy(); return; }
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    const send = (type: string, body: string | Buffer, status = 200) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'max-age=600' }); res.end(body); };
    if (path.startsWith('/api/')) {
      const now = new Date(), m = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      send('application/json', JSON.stringify(path.endsWith('archives') ? { archives: [`https://api.chess.com/pub/player/tester/games/${m}`] } : { games: [game(2), game(1)] }));
      return;
    }
    if (path.startsWith('/off/') || !path.startsWith('/trainer/')) { send('application/json', '{}', 503); return; }
    const file = join(ROOT, normalize(path.slice('/trainer/'.length) || 'index.html'));
    let body: Buffer;
    try { body = readFileSync(file); } catch { send('text/plain', 'missing', 404); return; }
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    if (!/\.(js|html)$/.test(file) || path.includes('/engine/')) { send(type, body); return; }
    send(type, body.toString('utf8').replace('fetcher(url,', `fetcher(url.replace('https://api.chess' + '.com', '${origin}/api'),`).replaceAll('https://api.chess.com', `${origin}/api`).replace(/https:\/\/\w+\.supabase\.co/g, `${origin}/off`)
      .replace(/chesstrainer-\d+/g, `chesstrainer-${9000 + version}`).replace("'Chess Trainer'),", `'Chess Trainer ${version}'),`));
  });
  await new Promise<void>((done) => server.listen(0, 'localhost', done));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => { await new Promise((done) => server.close(done)); });

// A finger that goes down at `on`, moves by dy and lifts. Answers how tall the pull became.
const drag = (page: Page, on: string, dy: number) => page.evaluate(({ on, dy }) => {
  const el = document.querySelector(on)!, b = el.getBoundingClientRect(), x = b.x + 30, y = b.y + 10;
  const fire = (type: string, at: number) => {
    const e = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: at }] });
    el.dispatchEvent(e);
  };
  fire('touchstart', y);
  for (let k = 1; k <= 8; k++) fire('touchmove', y + (dy * k) / 8);
  const high = parseFloat(document.querySelector<HTMLElement>('.pull')!.style.height) || 0;
  fire('touchend', y + dy);
  return high;
}, { on, dy });
type Marked = { same?: boolean };
const mark = (page: Page) => page.evaluate(() => { (window as unknown as Marked).same = true; });
const same = (page: Page) => page.evaluate(() => (window as unknown as Marked).same === true).catch(() => true);
// Pulls down once and waits for the page to be a new one, running the version that was just published.
async function pullInto(page: Page, on: string, next: number) {
  version = next;
  // Pressing a low button may have scrolled the page, and a pull only counts from the top.
  await page.evaluate(() => { scrollTo(0, 0); });
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await mark(page);
  await drag(page, on, 200);
  await expect.poll(() => same(page), { timeout: 40_000 }).toBe(false);
  await expect(page.getByText('You have the newest version.')).toBeVisible();
  expect(await page.evaluate(async () => (await fetch('js/app.js')).text())).toContain(`'Chess Trainer ${next}'`);
}
const results = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('chesstrainer.v1')!) as { events: unknown[] }).events.length);
const saved = (page: Page) => page.evaluate(async () => { await navigator.serviceWorker.ready; return navigator.serviceWorker.controller !== null; });

for (const [name, type, device] of [['iPhone', webkit, devices['iPhone 14']], ['Android', chromium, devices['Pixel 5']]] as const) {
  test(`one pull brings in a new trainer version (${name} kind of browser)`, async () => {
    test.setTimeout(180_000);
    version = 1; down = false;
    const browser = await type.launch();
    try {
      const page = await (await browser.newContext({ ...device })).newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${origin}/trainer/`);
      await page.getByLabel('Your Chess.com username').fill('tester');
      await page.getByRole('button', { name: 'Load my games' }).click();
      await expect(page.getByRole('button', { name: 'Review your newest loss' })).toBeVisible({ timeout: 90_000 });
      await expect.poll(() => saved(page), { timeout: 30_000 }).toBe(true);
      await expect(page.locator('.brand')).toHaveText('Chess Trainer 1');

      // A small pull, and a pull further down the page, do nothing.
      version = 2;
      await mark(page);
      expect(await drag(page, '.brand', 60)).toBeLessThan(60);
      await page.evaluate(() => { document.body.style.minHeight = '3000px'; scrollTo(0, 500); });
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(400);
      expect(await drag(page, '#app', 200)).toBe(0);
      await page.evaluate(() => { scrollTo(0, 0); document.body.style.minHeight = ''; });
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
      await page.waitForTimeout(700);
      expect(await same(page)).toBe(true);

      // One pull on Today.
      await pullInto(page, '.brand', 2);
      await expect(page.locator('.brand')).toHaveText('Chess Trainer 2');

      // In a drill: never from the board, and the place is kept.
      await page.getByRole('button', { name: 'Review your newest loss' }).click();
      expect(await drag(page, '[data-sq=d4]', 200)).toBe(0);
      await page.getByRole('button', { name: 'Give me a hint' }).click();
      const before = await results(page);
      await pullInto(page, 'h1', 3);
      await expect(page.getByRole('button', { name: 'Another hint' })).toBeVisible();
      await expect(page.getByText('1 of 2')).toBeVisible();
      expect(await results(page)).toBe(before);

      // On the answer: it stays, and is not counted twice.
      await page.getByRole('button', { name: 'Show me' }).click();
      const title = await page.getByRole('heading', { level: 1 }).textContent();
      expect(await results(page)).toBe(before + 1);
      await pullInto(page, '.board', 4);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title!);
      expect(await results(page)).toBe(before + 1);
      await page.getByRole('button', { name: 'Close' }).click();
      await expect(page.locator('.brand')).toHaveText('Chess Trainer 4');

      // Nothing new: it says so. No signal: it says so and stays put.
      await drag(page, '.brand', 200);
      await expect(page.getByText('This is already the newest version.')).toBeVisible({ timeout: 40_000 });
      await mark(page);
      down = true;
      await drag(page, '.brand', 200);
      await expect(page.getByText('No connection. Your saved mistakes still work.')).toBeVisible({ timeout: 20_000 });
      expect(await same(page)).toBe(true);
      await expect.poll(() => page.locator('.pull').evaluate((e) => e.getBoundingClientRect().height), { timeout: 10_000 }).toBe(0);
      // And the saved copy still opens with no signal.
      await page.reload();
      await expect(page.locator('.brand')).toHaveText('Chess Trainer 4');
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  });
}

test('a real finger can pull, and can still scroll', async () => {
  version = 1; down = false;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ ...devices['Pixel 5'] }), page = await context.newPage();
    await page.goto(`${origin}/trainer/`);
    await expect.poll(() => saved(page), { timeout: 30_000 }).toBe(true);
    await page.evaluate(() => { document.body.style.minHeight = '3000px'; });
    const cdp = await context.newCDPSession(page);
    const swipe = async (y: number, dy: number) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y }] });
      for (let k = 1; k <= 12; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: y + (dy * k) / 12 }] }); await page.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await swipe(500, -300);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(150);
    // Let the page stop gliding first, or it moves on from the top again.
    await expect.poll(async () => { const a = await page.evaluate(() => scrollY); await page.waitForTimeout(300); return (await page.evaluate(() => scrollY)) - a; }).toBe(0);
    await page.evaluate(() => { scrollTo(0, 0); });
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    version = 2;
    await mark(page);
    await swipe(60, 260);
    await expect.poll(() => same(page), { timeout: 40_000 }).toBe(false);
    await expect(page.getByText('You have the newest version.')).toBeVisible({ timeout: 40_000 });
  } finally {
    await browser.close();
  }
});
