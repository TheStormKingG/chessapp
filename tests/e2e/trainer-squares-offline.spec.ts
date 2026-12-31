import { chromium, devices, expect, test, webkit } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';

// The alarm has to work on a morning with no connection, once the page has been opened before.
const ROOT = join(process.cwd(), 'public', 'trainer');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let server: Server, origin = '', down = false;
test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (down) { req.socket.destroy(); return; }
    const path = new URL(req.url ?? '/', 'http://x').pathname.slice('/trainer/'.length) || 'index.html';
    try { const body = readFileSync(join(ROOT, normalize(path))); res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end(); }
  });
  await new Promise<void>((done) => server.listen(0, 'localhost', done));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
test.beforeEach(() => { test.skip(!/ALARM = true/.test(readFileSync(join(ROOT, 'js/round.js'), 'utf8')), 'the alarm is off'); });
test.afterAll(async () => { await new Promise((done) => server.close(done)); });

for (const [name, type, device] of [['iPhone', webkit, devices['iPhone 14']], ['Android', chromium, devices['Pixel 5']]] as const) {
  test(`the alarm link opens and sounds with no connection (${name} kind of browser)`, async () => {
    down = false;
    const browser = await type.launch(), page = await (await browser.newContext(device)).newPage(), log: string[] = [];
    page.on('pageerror', (e) => log.push('error ' + e.message)); page.on('requestfailed', (r) => log.push('failed ' + r.url()));
    try {
      await page.goto(`${origin}/trainer/`);
      await expect.poll(() => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r?.active?.state; }), { timeout: 30_000 }).toBe('activated');
      down = true;
      await page.goto(`${origin}/trainer/?alarm=1&ask=find`);
      const start = page.getByRole('button', { name: 'Start' }), h1 = page.getByRole('heading', { level: 1 });
      await expect(start.or(page.locator('.find')).first(), (await page.content()).slice(0, 1500) + log.join('\n')).toBeVisible();
      if (await start.isVisible()) await start.click();
      await expect(h1).toHaveText(/^Find [a-h][1-8]$/);
      await page.locator(`[data-sq=${(await h1.textContent())!.slice(5)}]`).click();
      await expect(h1).toContainText('The alarm is off');
    } finally { await browser.close(); }
  });
}
