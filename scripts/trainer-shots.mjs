// Draws the trainer's screens in WebKit at iPhone size and in Chromium at computer size, for a look before publishing.
// Pictures go to test-results/shots. With PRINT=1 they are also written to the log, as text.
import { chromium, devices, webkit } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const ROOT = join(process.cwd(), 'public', 'trainer'), DIR = join('test-results', 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
mkdirSync(DIR, { recursive: true });

const server = createServer((q, a) => {
  const path = new URL(q.url, 'http://x').pathname;
  if (path.endsWith('/archives')) { a.writeHead(200, { 'content-type': 'application/json' }); a.end('{"archives":[]}'); return; }
  try {
    const file = join(ROOT, normalize(path === '/' ? 'index.html' : path)), type = TYPES[extname(file)] ?? 'application/octet-stream';
    let body = readFileSync(file);
    if (/games\.js$|index\.html$/.test(file)) body = String(body).replace(/https:\/\/api\.chess\.com(?=[/ ])/g, `http://localhost:${server.address().port}`);
    a.writeHead(200, { 'content-type': type }); a.end(body);
  } catch { a.writeHead(404); a.end(); }
});
await new Promise((ok) => server.listen(0, 'localhost', ok));
const origin = `http://localhost:${server.address().port}/`;

// Ten real positions with made-up names, moved so that the newest game ended two hours ago.
const seed = JSON.parse(readFileSync('scripts/trainer-shots.json', 'utf8'));
const shift = Date.now() - 7200000 - Math.max(...Object.values(seed.drills).map((x) => x.end));
for (const x of [...Object.values(seed.drills), ...Object.values(seed.log)]) x.end += shift;
seed.start += shift; seed.events = [];
const newest = Object.values(seed.drills).sort((a, b) => b.end - a.end);

async function draw(name, type, device, scheme) {
  const browser = await type.launch(), context = await browser.newContext({ ...device, colorScheme: scheme, serviceWorkers: 'block' }), page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERROR', name, e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', name, m.text()); });
  const shot = async (what, full = false) => {
    const file = join(DIR, `${name}-${what}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 72, fullPage: full, animations: 'allow' });
    if (process.env.PRINT) { const t = readFileSync(file).toString('base64'); for (let i = 0; i < t.length; i += 4000) console.log(`SHOT ${name}-${what} ${t.slice(i, i + 4000)}`); }
  };
  // Holds every running movement at one moment, so a picture can be taken in the middle of it.
  const hold = (ms) => page.evaluate((t) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t; } return document.getAnimations().length; }, ms);
  const play = () => page.evaluate(() => { for (const a of document.getAnimations()) a.play(); });
  const put = (events) => page.evaluate(([s, e]) => localStorage.setItem('chesstrainer.v1', JSON.stringify({ ...s, events: e })), [seed, events]);
  const press = (label) => page.getByRole('button', { name: label, exact: true }).click();

  await page.goto(origin); await page.waitForTimeout(900); await shot('welcome');
  await put([]); await page.reload(); await page.waitForTimeout(1600); await shot('today'); await shot('today-full', true);
  await page.evaluate(() => { requestAnimationFrame(() => document.querySelector('.table').click()); }); await page.waitForTimeout(70);
  console.log(name, 'moving parts:', await hold(130)); await shot('morph-1'); await hold(220); await shot('morph-2'); await play(); await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Give me a hint' }).waitFor(); await page.waitForTimeout(600); await shot('ask');
  await press('Give me a hint'); await page.waitForTimeout(700); await shot('hint');
  await press('Show me'); await page.waitForTimeout(60); await hold(420); await shot('answer-moving'); await play(); await page.waitForTimeout(1500); await shot('answer'); await shot('answer-full', true);
  await press('Show on the board: What is loose?'); await page.waitForTimeout(900); await shot('answer-loose'); await page.evaluate(() => scrollTo(0, 900)); await page.waitForTimeout(300); await shot('answer-reading');
  await press('Open this lesson'); await page.waitForTimeout(1000); await shot('lesson-in-drill'); await press('Next'); await page.waitForTimeout(800); await shot('lesson-step'); await page.locator('.quit').click(); await page.waitForTimeout(500); await shot('back-in-drill');
  await press('Your game'); await press('Next'); await page.waitForTimeout(400); await press('Next'); await press('Back'); await page.waitForTimeout(600); await shot('answer-game'); await shot('answer-game-full', true);
  // A move by hand: the best one, then the verdict.
  const x = newest[1]; await page.getByRole('button', { name: 'Next loss' }).click(); await page.waitForTimeout(900); await shot('ask-2');
  await page.locator(`[data-sq=${x.played.u.slice(0, 2)}]`).click(); await page.waitForTimeout(600); await shot('picked');
  await page.locator(`[data-sq=${x.played.u.slice(2, 4)}]`).click(); await page.getByRole('button', { name: 'Try again' }).waitFor({ timeout: 40000 }); await page.waitForTimeout(1300); await shot('wrong');
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.locator(`[data-sq=${x.best.u.slice(0, 2)}]`).click(); await page.locator(`[data-sq=${x.best.u.slice(2, 4)}]`).click();
  await page.getByRole('button', { name: 'Back', exact: true }).waitFor({ timeout: 40000 }); await page.waitForTimeout(1600); await shot('right');
  await press('Close'); await page.waitForTimeout(60); await hold(150); await shot('closing'); await play(); await page.waitForTimeout(800);
  // Everything reviewed once.
  await put(newest.map((d, i) => [d.id, Date.now() - 86400000 * (i % 3), i % 2 ? 2 : 1])); await page.reload(); await page.waitForTimeout(1400); await shot('clear-full', true);
  await press('Mistakes'); await page.waitForTimeout(1200); await shot('mistakes'); await shot('mistakes-full', true);
  await press('Lessons'); await page.waitForTimeout(1200); await shot('lessons'); await shot('lessons-full', true);
  for (const l of await page.locator('.lessons .row').all()) if (/Five questions|Loose pieces/.test(await l.textContent())) { await l.click(); await page.waitForTimeout(900); await shot(`lesson-${(await page.locator('.ask').textContent()).slice(0, 5).trim()}-full`, true); await page.locator('.quit').click(); await page.waitForTimeout(700); }
  await press('Settings'); await page.waitForTimeout(900); await shot('settings-full', true);
  await browser.close();
}
const only = process.env.ONLY;
if (!only || only === 'phone') await draw('phone', webkit, { ...devices['iPhone 14 Pro Max'], deviceScaleFactor: 2, viewport: { width: 428, height: 926 } }, 'dark');
if (!only || only === 'desk') await draw('desk', chromium, { viewport: { width: 1440, height: 800 }, deviceScaleFactor: 1 }, 'light');
server.close();
