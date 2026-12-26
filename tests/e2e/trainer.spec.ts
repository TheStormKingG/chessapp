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
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Find the better move');
    const board = await page.locator('.board').boundingBox();
    expect(board!.width).toBeGreaterThan(size.width < 800 ? 380 : 500);
    expect(Math.abs(board!.width - board!.height)).toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Show me' }).click();
    await expect(page.getByText('Why it works')).toBeVisible();
    await page.screenshot({ path: `test-results/trainer-${size.name}.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}
