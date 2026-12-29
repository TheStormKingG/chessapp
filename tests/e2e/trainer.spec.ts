import { expect, test } from '@playwright/test';

// Its worker would hide the stubbed Chess.com calls from page.route.
test.use({ serviceWorkers: 'block' });

// One short lost game, so the test needs no network.
const pgn = '[Event "Live Chess"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Na5 6. Qf3 Bg4 7. Qg3 Qe7 8. Qxe5 Qxe5+ 0-1';
const game = { url: 'https://www.chess.com/game/live/1', pgn, uuid: 'aaaaaaaa-0000-11f2-98c5-000000000000', end_time: Math.floor(Date.now() / 1000) - 600, time_class: 'rapid', rules: 'chess',
  white: { username: 'tester', rating: 800, result: 'resigned' }, black: { username: 'rival', rating: 800, result: 'win' } };

for (const size of [{ name: 'phone', width: 390, height: 844 }, { name: 'computer', width: 1280, height: 800 }]) {
  test(`trainer turns a loss into a drill (${size.name})`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const now = new Date(), m = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    await page.route('https://api.chess.com/**', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: r.request().url().endsWith('archives') ? { archives: [`https://api.chess.com/pub/player/tester/games/${m}`] } : { games: [game] } }));
    await page.route('https://*.supabase.co/**', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: { external: { google: true } } }));
    await page.goto('./trainer/');
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    await page.getByLabel('Your Chess.com username').fill('tester');
    await page.getByRole('button', { name: 'Load my games' }).click();
    await page.getByRole('button', { name: 'Review your loss' }).click({ timeout: 60_000 });
    const settled = () => page.waitForFunction(() => document.getAnimations().every((m) => m.playState !== 'running'));
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Find the better move');
    await settled(); // The board grows into place.
    const board = await page.locator('.board').boundingBox();
    expect(board!.width).toBeGreaterThan(size.width < 800 ? 380 : 500);
    expect(Math.abs(board!.width - board!.height)).toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // Three hints, the last one with the move drawn on the board.
    await page.getByRole('button', { name: 'Give me a hint' }).click();
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Another hint' }).click();
    await expect(page.getByText('Hint 3 of 3.')).toBeVisible();
    await expect(page.locator('.air .good')).toHaveCount(1);
    await page.getByRole('button', { name: 'Show me' }).click();
    await expect(page.getByRole('heading', { name: /^Why \S+ works$/ })).toBeVisible();
    // Five questions answered, and no chances in numbers.
    await expect(page.locator('.five li')).toHaveCount(5);
    await expect(page.locator('main')).not.toContainText(/out of 100|in 100|chances/i);
    // The words on how he stood, the switch and the step buttons sit right under the board, all in sight at once, and stay put.
    const spot = async (sel: string) => (await page.locator(sel).boundingBox())!;
    const inOrder = async () => {
      const b = await spot('.board'), o = await spot('.view .stood'), t = await spot('.view .seg'), s = await spot('.view .steps'), w = await spot('.why.good');
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(o.y).toBeGreaterThanOrEqual(b.y + b.height);
      expect(t.y).toBeGreaterThanOrEqual(o.y + o.height);
      expect(s.y + s.height).toBeLessThanOrEqual(page.viewportSize()!.height);
      if (page.viewportSize()!.width < 820) expect(w.y).toBeGreaterThanOrEqual(s.y + s.height);
      return [b.width, t.y, s.y, s.height, (await page.getByRole('button', { name: 'Next', exact: true }).boundingBox())!.x];
    };
    await settled();
    const first = await inOrder();
    // Buttons: big enough under a finger, and more room beside the label than above it.
    for (const b of await page.locator('.steps .second, .seg button, .pcol .main').all()) {
      const r = await b.evaluate((e) => { const q = document.createRange(), o = e.getBoundingClientRect(); q.selectNodeContents(e); const i = q.getBoundingClientRect(); return { h: o.height, side: Math.max(i.left - o.left, o.right - i.right), over: i.left < o.left || i.right > o.right }; });
      expect(r.h).toBeGreaterThanOrEqual(42);
      expect(r.side).toBeGreaterThanOrEqual(12);
      expect(r.over).toBe(false);
    }
    for (const line of ['Better move', 'Your game']) {
      await page.getByRole('button', { name: line }).click();
      const go = page.getByRole('button', { name: 'Next', exact: true });
      while (await go.isEnabled()) {
        const was = await page.locator('.cap').textContent();
        await go.click();
        expect(await page.locator('.cap').textContent()).not.toBe(was);
        expect(await inOrder()).toEqual(first);
      }
      while (await page.getByRole('button', { name: 'Back', exact: true }).isEnabled()) await page.getByRole('button', { name: 'Back', exact: true }).click();
      expect(await inOrder()).toEqual(first);
    }
    for (const other of size.width < 800 ? [[375, 553], [375, 667], [428, 745]] : [[1440, 789], [1280, 680], [1920, 992]]) {
      await page.setViewportSize({ width: other[0]!, height: other[1]! });
      await page.evaluate(() => scrollTo(0, 0));
      await inOrder();
    }
    await page.setViewportSize(size);
    // A lesson opens from the answer, plays its example through, and leads back to the same answer.
    const said = await page.locator('.five').textContent();
    await page.getByRole('button', { name: 'Open this lesson' }).click();
    const step = page.getByRole('button', { name: 'Next', exact: true });
    while (await step.isEnabled()) await step.click();
    await page.getByRole('button', { name: 'Back to your game' }).first().click();
    expect(await page.locator('.five').textContent()).toBe(said);
    await page.screenshot({ path: `test-results/trainer-${size.name}.png`, fullPage: true });
    // Every lesson opens and fits the screen.
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Lessons', exact: true }).click();
    await expect(page.locator('.lessons .row')).toHaveCount(21);
    for (let i = 0; i < 21; i++) {
      await page.locator('.lessons .row').nth(i).click();
      await expect(page.locator('.lesson .cap')).not.toBeEmpty();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.getByRole('button', { name: 'All lessons' }).click();
    }
    // The menu: one row height and one gap, nothing under it, and a number only where something is waiting.
    const nav = page.getByRole('navigation', { name: 'Main' }), rows = nav.locator('.tabs .item'), number = (n: string) => nav.getByRole('button', { name: n, exact: true }).locator('.badge');
    await settled();
    const boxes = await rows.evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((n) => Math.round(n)); }));
    expect(boxes).toHaveLength(4);
    const along = size.width < 800 ? 0 : 1, gaps = boxes.slice(1).map((b, i) => b[along]! - boxes[i]![along]!);
    expect(new Set(gaps.map((g) => Math.abs(g - gaps[0]!) < 2)).size).toBe(1);
    expect(new Set(boxes.map((b) => b[1 - along])).size).toBe(1);
    expect(new Set(boxes.map((b) => b[3])).size).toBe(1);
    expect(Math.min(...boxes.map((b) => b[3]!))).toBeGreaterThanOrEqual(42);
    await expect(number('Today')).toHaveCount(0);
    await expect(number('Drills')).toHaveText('8');
    await nav.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
    if (size.width > 800) {
      const clear = async () => { await settled(); const m = (await page.locator('.menu').boundingBox())!, p = (await page.locator('.shell > main').boundingBox())!; expect(p.x).toBeGreaterThanOrEqual(m.x + m.width + 24); return m.width; };
      const wide = await clear();
      await nav.getByRole('button', { name: 'Fold the menu' }).click();
      expect(await clear()).toBeLessThan(wide / 2);
      await page.reload();
      await nav.getByRole('button', { name: 'Settings', exact: true }).click(); // The light round the board on Today never stops.
      expect(await clear()).toBeLessThan(wide / 2);
      await nav.getByRole('button', { name: 'Open the menu' }).click();
      expect(await clear()).toBe(wide);
    }
    // A day of drills: eight fresh positions, each with its reason, all of them inside the screen.
    await page.getByRole('button', { name: 'Drills', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('8 drills picked for you');
    await expect(page.getByText('Nothing to judge yet')).toBeVisible();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    const shown = new Set<string>();
    for (let i = 1; i <= 8; i++) {
      await expect(page.locator('.dtop')).toContainText(`${i} of 8`);
      await page.getByRole('button', { name: 'Show me', exact: true }).first().click();
      await expect(page.getByText('Why you got this one')).toBeVisible();
      await settled();
      await inOrder();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      shown.add(await page.evaluate(() => JSON.parse(localStorage.getItem('chesstrainer.v1')!).tries.at(-1)[0]));
      if (i < 8) await page.getByRole('button', { name: 'Next drill' }).first().click();
    }
    expect(shown.size).toBe(8);
    await page.getByRole('button', { name: 'Done for today' }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Done for today');
    await expect(page.locator('.marks .no')).toHaveCount(8);
    await expect(number('Drills')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
