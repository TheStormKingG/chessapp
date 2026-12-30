// Draws the trainer's screens in WebKit at iPhone size and in Chromium at computer size, for a look before publishing.
// Pictures and a short film of the movement go to test-results/shots. With PRINT=1 they are also written to the log, as text.
import { chromium, devices, webkit } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const ROOT = join(process.cwd(), 'public', 'trainer'), DIR = join('test-results', 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
mkdirSync(DIR, { recursive: true });
const print = (name, file) => { if (process.env.PRINT) { const t = readFileSync(file).toString('base64'); for (let i = 0; i < t.length; i += 4000) console.log(`SHOT ${name} ${t.slice(i, i + 4000)}`); } };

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

// Every button on the screen: how much room its label has, how big it is under a finger, and what is wrong with it.
const seen = new Set();
function buttons() {
  const r1 = (n) => Math.round(n * 10) / 10, out = [], taps = [];
  for (const e of document.querySelectorAll('button, a.main, summary, select')) {
    if (e.matches('.sq, .table, .promo *') || !e.checkVisibility()) continue;
    const b = e.getBoundingClientRect(); if (!b.width) continue;
    const bar = !!e.closest('.tabs') && getComputedStyle(e.closest('.tabs')).position === 'fixed', texts = [], walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    // Words that wait unseen beside a folded menu, and names cut short with dots on purpose, are not spilling over.
    while (walk.nextNode()) { const p = walk.currentNode.parentElement; if (walk.currentNode.data.trim() && getComputedStyle(p.closest('.l') ?? p).opacity !== '0' && (!p.closest('.t') || p.closest('.t').offsetWidth > 1) && getComputedStyle(p).textOverflow !== 'ellipsis') { const q = document.createRange(); q.selectNodeContents(walk.currentNode); texts.push(...q.getClientRects()); } }
    let l = Infinity, r = -Infinity, t = Infinity, m = -Infinity;
    for (const q of [...texts, ...[...e.querySelectorAll(':scope > svg, :scope > .badge')].map((n) => n.getBoundingClientRect())]) if (q.width > 1) { l = Math.min(l, q.left); r = Math.max(r, q.right); t = Math.min(t, q.top); m = Math.max(m, q.bottom); }
    const filled = e.matches('.main, .second, .danger.solid, .seg button, .item'), a = getComputedStyle(e, '::after'), n = (v) => (a.content !== 'none' && a.position === 'absolute' ? Math.max(0, -parseFloat(v) || 0) : 0);
    const tap = { l: b.left - n(a.left), r: b.right + n(a.right), t: b.top - n(a.top), b: b.bottom + n(a.bottom) }, line = parseFloat(getComputedStyle(e).lineHeight), up = (b.height - Math.max(line, 0)) / 2, faults = [];
    const sideMost = Math.max(l - b.left, b.right - r);
    if (tap.r - tap.l < 44 || tap.b - tap.t < 44) faults.push('small under a finger'); if (l < b.left || r > b.right || t < b.top - .5 || m > b.bottom + .5) faults.push('label spills over');
    if (e.matches('.main, .second, .danger.solid, .seg button') && sideMost < up * 1.5) faults.push('tight at the sides');
    for (const o of taps) if (o.bar === bar && Math.min(o.r, tap.r) - Math.max(o.l, tap.l) > .6 && Math.min(o.b, tap.b) - Math.max(o.t, tap.t) > .6) faults.push('overlaps ' + o.label);
    const label = (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 40); taps.push({ ...tap, label, bar });
    out.push({ kind: e.className.split(' ')[0] || e.parentElement.className.split(' ')[0] || e.tagName, label, filled, w: r1(b.width), h: r1(b.height), tap: [r1(tap.r - tap.l), r1(tap.b - tap.t)], side: [r1(l - b.left), r1(b.right - r)], up: r1(up), faults });
  }
  return out;
}

async function draw(name, type, device, scheme, part) {
  const browser = await type.launch(), context = await browser.newContext({ ...device, colorScheme: scheme, serviceWorkers: 'block' }), page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERROR', name, e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/apply a stylesheet/.test(m.text())) console.log('CONSOLE', name, m.text()); });
  let held = false;
  const shot = async (what, full = false) => {
    // Everything that moves once has finished, unless it is held on purpose.
    if (!held) await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: 8000 }).catch(() => console.log('PAGE ERROR still moving', name, what));
    if (!held) for (const b of await page.evaluate(buttons)) { const id = [name, page.viewportSize().width, b.kind, b.label].join('|'); if (!seen.has(id)) { seen.add(id); console.log(`BUTTON ${JSON.stringify({ screen: name, view: page.viewportSize(), what, ...b })}`); } }
    const file = join(DIR, `${name}-${what}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 84, fullPage: full, animations: 'allow' });
    print(`${name}-${what}`, file);
  };
  // Holds every running movement at one moment, so a picture can be taken in the middle of it.
  const hold = (ms) => { held = true; return page.evaluate((t) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t; } return document.getAnimations().length; }, ms); };
  const play = () => { held = false; return page.evaluate(() => { for (const a of document.getAnimations()) a.play(); }); };
  const put = (events, more = {}) => page.evaluate(([s, e, m]) => localStorage.setItem('chesstrainer.v1', JSON.stringify({ ...s, events: e, ...m })), [seed, events, more]);
  const press = (label) => page.getByRole('button', { name: label, exact: true }).click();

  await page.goto(origin); await page.waitForTimeout(900);
  if (part === 'main') {
  await shot('welcome');
  await put([]); await page.reload(); await page.waitForTimeout(1600); await shot('today'); await shot('today-full', true);
  await page.evaluate(() => { requestAnimationFrame(() => document.querySelector('.table').click()); }); await page.waitForTimeout(70);
  console.log(name, 'moving parts:', await hold(130)); await shot('morph-1'); await hold(220); await shot('morph-2'); await play(); await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Give me a hint' }).waitFor(); await page.waitForTimeout(600); await shot('ask');
  await press('Give me a hint'); await page.waitForTimeout(700); await shot('hint');
  await press('Show me'); await page.waitForTimeout(60); await hold(420); await shot('answer-moving'); await play(); await page.waitForTimeout(1500); await shot('answer'); await shot('answer-full', true);
  await press('Show on the board: What is loose?'); await page.waitForTimeout(900); await shot('answer-loose'); await page.evaluate(() => scrollTo(0, 900)); await page.waitForTimeout(300); await shot('answer-reading');
  for (const [w, t] of name === 'desk' ? [[1440, 789], [1440, 900], [1280, 680], [820, 1180], [1920, 1000]] : [[375, 667], [375, 553]]) {
    const was = page.viewportSize(); await page.setViewportSize({ width: w, height: t }); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(500); await shot(`answer-${w}x${t}`);
    while (await page.getByRole('button', { name: 'Back', exact: true }).isEnabled()) await press('Back'); await page.waitForTimeout(300); await shot(`start-${w}x${t}`); await press('Next'); await page.setViewportSize(was);
  }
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
  await press('Settings'); await page.waitForTimeout(900); await shot('settings'); await shot('settings-full', true);
  // The menu at other sizes, folded and open, and with everything waiting.
  await put(newest.slice(3).map((d, i) => [d.id, Date.now() - 86400000 * 4, i % 2 ? 2 : 1])); await page.reload(); await page.waitForTimeout(1500);
  const sizes = name === 'desk' ? [[1440, 800], [1280, 720], [1024, 768], [820, 1180], [1920, 1000], [1280, 600]] : [[375, 667], [390, 844]];
  for (const [w, t] of sizes) for (const tab of ['Today', 'Mistakes', 'Lessons', 'Settings']) {
    if (tab !== 'Today' && w !== 1280 && w !== 1024 && w !== 1920 && w !== 375) continue;
    await page.setViewportSize({ width: w, height: t }); await press(tab); await page.waitForTimeout(900); await shot(`menu-${w}x${t}-${tab}`);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) console.log('PAGE ERROR too wide', name, w, tab, over);
  }
  if (name === 'desk') {
    await page.setViewportSize({ width: 1440, height: 800 }); await press('Today'); await page.waitForTimeout(900);
    await page.evaluate(() => { requestAnimationFrame(() => document.querySelector('.fold').click()); }); await page.waitForTimeout(60); await hold(120); await shot('fold-moving'); await play(); await page.waitForTimeout(600); await shot('fold');
    await page.getByRole('button', { name: 'Mistakes', exact: true }).hover(); await page.waitForTimeout(500); await shot('fold-name');
    await page.evaluate(() => { requestAnimationFrame(() => document.querySelector('[data-k=lessons]').click()); }); await page.waitForTimeout(60); await hold(90); await shot('slide-moving'); await play();
  }
  }
  if (part === 'squares') {
    // The square drill and the alarm, at the sizes a phone's browser leaves once its bars are drawn.
    const settle = (ms = 700) => page.waitForTimeout(ms), sizes = name === 'desk' ? [[1440, 800], [1280, 640], [820, 1180]] : [[390, 664], [375, 553], [430, 932]];
    const right = async (yes = true) => { const t = await page.locator('h1').textContent(), find = t.startsWith('Find'), q = find ? t.slice(5) : await page.locator('.sq.hint').getAttribute('data-sq'), a = yes ? q : q[0] === 'c' ? 'f6' : 'c5'; if (find) await page.locator(`[data-sq=${a}]`).click(); else { await press(`Column ${a[0]}`); await press(`Row ${a[1]}`); } };
    for (const [w, t] of sizes) {
      const at = `${w}x${t}`; await page.setViewportSize({ width: w, height: t }); await page.goto(origin + '?alarm=4&side=both'); await settle(); await shot(`wake-${at}`);
      console.log('SOUND', name, at, 'asks for a tap first:', await page.locator('.wake').count() > 0);
      if (await page.locator('.wake').count()) await press('Start'); await settle(); await shot(`find-${at}`); await right(false); await settle(); await shot(`find-wrong-${at}`);
      await press('Go on'); await settle(); await shot(`name-${at}`); await press('Column d'); await settle(300); await shot(`name-half-${at}`); await right(false); await settle(); await shot(`name-wrong-${at}`);
      console.log('SOUND', name, at, 'playing in the drill:', await page.evaluate(async () => { const { ui } = await import('/js/app.js'); return ui.squares.ringing && !ui.squares.noise.a.paused && ui.squares.noise.a.currentTime; }));
      await press('Go on'); await settle(300); await right(); await settle(200); await shot(`right-${at}`); await settle(900); await right(); await settle(1100); await shot(`turn-${at}`); await press('Go on'); await settle(); await shot(`black-${at}`);
      await right(false); await settle(); await shot(`black-wrong-${at}`); await press('Go on'); await settle(300); await right(); await settle(1100); await right(); await settle(1300); await shot(`over-${at}`);
    }
    await page.goto(origin); await put([]); await page.reload(); await settle(1500); await page.setViewportSize(name === 'desk' ? { width: 1440, height: 800 } : { width: 390, height: 844 });
    await press('Drills'); await settle(1200); await shot('squares-card-full', true); await press('Practise squares'); await settle(); await shot('squares-home'); await shot('squares-home-full', true);
    await page.setViewportSize(name === 'desk' ? { width: 1024, height: 768 } : { width: 375, height: 667 }); await settle(300); await shot('squares-home-small-full', true);
  }
  if (part === 'drills') {
  // Drills: the first day, each kind of question, and a page with three weeks of answers behind it.
  const clean = newest.map((d) => [d.id, Date.now() - 3600000, 2]), bank = JSON.parse(readFileSync(join(ROOT, 'bank-2.json'), 'utf8')).drills;
  const settle = async (ms = 1100) => { await page.waitForTimeout(ms); };
  await put(clean); await page.reload(); await settle(1800); await shot('drills-today-full', true);
  await press('Drills'); await settle(); await shot('drills-first'); await shot('drills-first-full', true);
  const only = async (how, ask) => { const id = bank.find((b) => b[2] === how && (!ask || b[5] === ask) && b[3] > 850)[0]; await page.evaluate(async (i) => { const m = await import('/js/app.js'); const x = m.ui.bank.get(i); m.open([{ x, s: { reviewed: false }, c: { pick: { id: i }, idea: x.train, why: 'lead', fresh: true } }], 'drills'); }, id); await settle(); return bank.find((b) => b[0] === id); };
  await only('win'); await shot('drill-win'); await press('Show me'); await settle(1600); await shot('drill-win-done-full', true); await press('Close'); await settle();
  await only('hold'); await shot('drill-hold'); await press('Give me a hint'); await settle(700); await shot('drill-hold-hint'); await press('Close'); await settle();
  const no = await only('safe', 'no'); await shot('drill-safe'); await press('No, it is not'); await settle(800); await shot('drill-prove');
  const u = no[20].split(' ')[0]; await page.locator(`[data-sq=${u.slice(0, 2)}]`).click(); await page.locator(`[data-sq=${u.slice(2, 4)}]`).click(); await settle(1600); await shot('drill-safe-done'); await shot('drill-safe-done-full', true); await press('Close'); await settle();
  const ideas = { force: [6, 24], threat: [2, 26], count: [5, 17], king: [7, 12], fork: [8, 26], guard: [4, 9], backrank: [7, 8], loose: [2, 3] }, tries = []; let n = 0;
  for (const [idea, [good, all]] of Object.entries(ideas)) bank.filter((b) => b[1] === idea).slice(0, all).forEach((b, k) => { const late = k >= all - 8; tries.push([b[0], Date.now() - (all - k) * 86400000 * 0.8 - n++ * 1000 - 90000000, idea, b[2], b[3], (late ? k - all + 8 < good : idea === 'fork' ? k % 4 === 0 : k % 2) ? 2 : k % 3 ? 0 : 1, 0, 0, 40000, 1]); });
  for (let k = 0; k < 3; k++) { const b = bank.filter((q) => q[1] === 'threat')[60 + k]; tries.push([b[0], Date.now() - 60000 * (4 - k), 'threat', b[2], b[3], k === 1 ? 0 : 2, 0, 0, 40000, 1]); }
  await put(clean, { tries, focus: { lead: 'threat', also: ['force'], rest: [], start: {}, size: null, note: 'Most of your lost games turn on a threat you did not see. For the next two weeks, stop on every move and ask what their last move wants.', at: Date.now() - 86400000, until: Date.now() + 864000000 } });
  await page.reload(); await settle(1800); await press('Drills'); await settle(); await shot('drills-later'); await shot('drills-later-full', true);
  }
  await browser.close();
}
// A short film of the movement, at phone size: opening a loss, moving a piece by hand, stepping through the answer, and going back.
async function film() {
  const browser = await chromium.launch({ args: ['--force-device-scale-factor=2', '--window-size=428,926'] }), context = await browser.newContext({ viewport: null, colorScheme: 'dark', serviceWorkers: 'block' }), page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERROR film', e.message));
  const x = newest[0], wait = (ms) => page.waitForTimeout(ms);
  await page.goto(origin); await page.evaluate((s) => localStorage.setItem('chesstrainer.v1', JSON.stringify(s)), seed); await page.reload(); await wait(1800);
  // A soft dot stands for the finger.
  const dot = () => page.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:99;left:0;top:0;width:44px;height:44px;margin:-22px;border-radius:50%;background:rgba(255,255,255,.34);box-shadow:0 0 0 1px rgba(0,0,0,.25);pointer-events:none;opacity:0;transition:opacity .15s'; document.documentElement.append(d); let off; const at = (e) => { d.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }; addEventListener('pointermove', at, true); addEventListener('pointerdown', (e) => { at(e); clearTimeout(off); d.style.opacity = 1; }, true); addEventListener('pointerup', () => { off = setTimeout(() => { d.style.opacity = 0; }, 160); }, true); });
  await dot(); console.log('film page', JSON.stringify(await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])));
  const cdp = await context.newCDPSession(page), frames = [];
  cdp.on('Page.screencastFrame', (f) => { frames.push([f.metadata.timestamp, f.data]); void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 856, maxHeight: 1852, everyNthFrame: 1 });
  const middle = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const tap = async (l) => { const [a, b] = await middle(l); await page.mouse.move(a, b); await page.mouse.down(); await wait(70); await page.mouse.up(); };
  const sq = (n) => page.locator(`.board [data-sq=${n}]`), key = (n) => page.getByRole('button', { name: n, exact: true });
  await wait(700); await tap(page.locator('.table')); await wait(1300);
  const u = x.best.u, [a, b] = await middle(sq(u.slice(0, 2))), [c, d] = await middle(sq(u.slice(2, 4)));
  await page.mouse.move(a, b); await page.mouse.down(); await wait(180); for (let i = 1; i <= 26; i++) { const t = i / 26, k = t * t * (3 - 2 * t); await page.mouse.move(a + (c - a) * k + 9 * k, b + (d - b) * k - 12 * Math.sin(Math.PI * t) + 7 * k); await wait(15); } await page.mouse.up();
  await key('Back').waitFor({ timeout: 40000 }); await wait(1700);
  await tap(key('Next')); await wait(900); if (await key('Next').isEnabled()) { await tap(key('Next')); await wait(900); } await tap(key('Back')); await wait(700); await tap(key('Your game')); await wait(1300); if (await key('Next').isEnabled()) { await tap(key('Next')); await wait(1100); }
  await tap(page.locator('.quit')); await wait(1200); await tap(page.locator('[data-k=drills]')); await wait(1100); await tap(page.locator('[data-k=lessons]')); await wait(1300);
  await cdp.send('Page.stopScreencast'); await browser.close();
  // Frames come only when something changed, so each one is held until the next. Playwright brings a small ffmpeg of its own.
  const home = join(homedir(), '.cache/ms-playwright'), tool = join(home, readdirSync(home).find((d) => d.startsWith('ffmpeg')) ?? '', 'ffmpeg-linux'), file = join(DIR, 'film.webm'), even = []; let k = 0;
  for (let t = frames[0][0]; t < frames.at(-1)[0] + 0.4; t += 1 / 50) { while (k + 1 < frames.length && frames[k + 1][0] <= t) k++; even.push(Buffer.from(frames[k][1], 'base64')); }
  execFileSync(tool, ['-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '50', '-i', 'pipe:0', '-y', '-an', '-c:v', 'vp8', '-qmin', '0', '-qmax', '24', '-crf', '6', '-b:v', '9M', '-deadline', 'good', '-threads', '4', file], { input: Buffer.concat(even), maxBuffer: 1e9 });
  console.log('film frames', frames.length, (even.length / 50).toFixed(1), 'seconds'); print('film.webm', file);
}
const only = process.env.ONLY, jobs = [];
if (!only || only === 'phone') for (const part of ['main', 'drills']) jobs.push(draw('phone', webkit, { ...devices['iPhone 14 Pro Max'], deviceScaleFactor: 2, viewport: { width: 428, height: 926 } }, 'dark', part));
if (!only || only === 'squares') { jobs.push(draw('phone', webkit, { ...devices['iPhone 14 Pro Max'], deviceScaleFactor: 2, viewport: { width: 390, height: 664 } }, 'dark', 'squares'), draw('desk', chromium, { viewport: { width: 1440, height: 800 }, deviceScaleFactor: 1 }, 'light', 'squares')); }
if (!only || only === 'desk') for (const part of ['main', 'drills']) jobs.push(draw('desk', chromium, { viewport: { width: 1440, height: 800 }, deviceScaleFactor: 1 }, 'light', part));
await Promise.all(jobs);
if (!only || only === 'film') await film();
server.close();
