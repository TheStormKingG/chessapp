import { expect, test, type Page } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

type Sound = Window & { sounds: HTMLAudioElement[] };
test.beforeEach(async ({ page }) => {
  // Keeps every sound the page makes within reach, and no test talks to the network.
  await page.addInitScript(() => { const w = window as unknown as Sound & { Audio: typeof Audio }, Real = w.Audio; w.sounds = []; w.Audio = class extends Real { constructor(src?: string) { super(src); w.sounds.push(this); } }; });
  await page.route('https://**', (r) => r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
});
const noisy = (page: Page) => page.evaluate(() => (window as unknown as Sound).sounds.some((a) => !a.paused));
const head = (page: Page) => page.getByRole('heading', { level: 1 });
const lit = (page: Page) => page.locator('.sq.hint').getAttribute('data-sq');
const start = async (page: Page) => { const b = page.getByRole('button', { name: 'Start' }); await expect(b.or(page.locator('.keys, .find')).first()).toBeVisible(); if (await b.isVisible()) await b.click(); };
// One question, right or wrong. Answers the name of the square it was about.
async function answer(page: Page, right = true) {
  await expect(head(page)).toHaveText(/^(Find [a-h][1-8]|Name this square)$/);
  const text = await head(page).textContent(), find = text!.startsWith('Find'), sq = find ? text!.slice(5) : (await lit(page))!, say = right ? sq : sq === 'a1' ? 'b2' : 'a1';
  if (find) await page.locator(`[data-sq=${say}]`).click();
  else { await page.getByRole('button', { name: `Column ${say[0]}`, exact: true }).click(); await page.getByRole('button', { name: `Row ${say[1]}`, exact: true }).click(); }
  await expect(head(page)).toHaveText(right ? `Yes, ${sq}` : find ? `That was ${say}` : `It is ${sq}, not ${say}`);
  return sq;
}
const inSight = async (page: Page) => expect(await page.evaluate(() => [document.documentElement.scrollHeight <= innerHeight, document.documentElement.scrollWidth <= innerWidth])).toEqual([true, true]);

for (const [width, height] of [[390, 664], [375, 553], [430, 932], [1280, 720]] as const) {
  test(`the alarm sounds until enough answers are right (${width} by ${height})`, async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (/Content Security/.test(m.text())) errors.push(m.text()); });
    await page.setViewportSize({ width, height });
    await page.goto('./trainer/?alarm=4&ask=both&side=both');
    await start(page);
    await expect.poll(() => noisy(page)).toBe(true);
    await inSight(page);
    await expect(page.locator('.squares .quit')).toHaveCount(0);
    // A wrong answer shows the right square, does not count, and the noise goes on.
    const missed = await answer(page, false);
    await expect(page.locator('.sq.good')).toHaveAttribute('data-sq', missed);
    await expect(page.getByText('0 of 4')).toBeVisible(); await inSight(page);
    await page.getByRole('button', { name: 'Go on' }).click();
    await answer(page, false); await inSight(page); await page.getByRole('button', { name: 'Go on' }).click();
    // If the phone pauses the sound, it comes back.
    await page.evaluate(() => (window as unknown as Sound).sounds.forEach((a) => a.pause()));
    await expect.poll(() => noisy(page)).toBe(true);
    await answer(page); await answer(page);
    await expect(head(page)).toHaveText('Now from the other side'); await page.getByRole('button', { name: 'Go on' }).click();
    await expect(page.getByText("Black's side is at the bottom")).toBeVisible();
    // Black's view: h1 is top left.
    const box = (await page.locator('.board').boundingBox())!, h1 = (await page.locator('[data-sq=h1]').boundingBox())!;
    expect(Math.abs(h1.x - box.x) + Math.abs(h1.y - box.y)).toBeLessThan(2);
    await answer(page); expect(await noisy(page)).toBe(true); await answer(page);
    await expect(head(page)).toContainText('The alarm is off');
    expect(await noisy(page)).toBe(false); await page.waitForTimeout(800); expect(await noisy(page)).toBe(false);
    await expect(page.getByText('with 2 wrong')).toBeVisible(); expect(page.url()).not.toContain('alarm');
    await page.getByRole('button', { name: 'Open Chess Trainer' }).click();
    await expect(page.getByRole('button', { name: 'Load my games' })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('squares can be practised without the alarm, and the link keeps the choices', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.addInitScript(() => localStorage.setItem('chesstrainer.v1', JSON.stringify({ v: 1, user: 'tester', start: 1, plan: 2, drills: {}, log: {}, todo: {}, months: {}, events: [], tries: [], checked: 1 })));
  await page.goto('./trainer/');
  await page.getByRole('button', { name: 'Drills', exact: true }).click();
  await page.getByRole('button', { name: 'Practise squares' }).click();
  await page.locator('[data-sq=g6]').click(); await expect(page.getByText('g6: column g, row 6.')).toBeVisible();
  await page.getByText('Name it', { exact: true }).click(); await page.getByText('5', { exact: true }).click(); await page.getByText('Black', { exact: true }).click();
  await page.getByRole('button', { name: 'Copy the alarm link' }).click();
  await expect(page.locator('#alarmlink')).toHaveValue(/\/trainer\/\?alarm=5&ask=name&side=b$/);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  for (let i = 0; i < 5; i++) {
    await expect(head(page)).toHaveText('Name this square');
    if (i % 2) await answer(page); else { const s = (await lit(page))!; await page.keyboard.press(s[0]); await page.keyboard.press(s[1]); await expect(head(page)).toHaveText(`Yes, ${s}`); }
  }
  await expect(head(page)).toHaveText('All done');
  expect(await page.evaluate(() => (window as unknown as Sound).sounds.length)).toBe(0);
  await page.getByRole('button', { name: 'Done', exact: true }).click(); await expect(page.locator('input[value=name]')).toBeChecked();
  await page.getByRole('button', { name: 'Your drills' }).click(); await expect(page.getByRole('button', { name: 'Practise squares' })).toBeVisible();
});
