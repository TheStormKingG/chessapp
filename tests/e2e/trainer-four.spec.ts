import { expect, test, type Page } from '@playwright/test';

// The four short drills in a row, with a real board, real taps and no network.
test.use({ serviceWorkers: 'block' });
type Ui = { ui: { skills: { _q: () => string; _fen: () => string } } };
const head = (page: Page) => page.getByRole('heading', { level: 1 }), rows = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('chesstrainer.v1')!) as { skills: unknown[][]; events: unknown[] }).skills);
const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).click(), tap = (page: Page, q: string) => page.locator(`.board [data-sq=${q}]`).click();

for (const [width, height] of [[390, 664], [1280, 720]] as const) {
  test(`squares, written moves, positions and an opening line (${width} by ${height})`, async ({ page }) => {
    test.setTimeout(150_000); await page.setViewportSize({ width, height });
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (/Content Security/.test(m.text()) && !/stylesheet/.test(m.text())) errors.push(m.text()); });
    await page.route('https://**', (r) => r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
    // What the version before this one had saved: no list for the new drills yet.
    await page.addInitScript(() => { if (!localStorage.getItem('chesstrainer.v1')) localStorage.setItem('chesstrainer.v1', JSON.stringify({ v: 1, user: 'tester', start: 1, plan: 2, drills: {}, log: {}, todo: {}, months: {}, events: [['aaaaaaaaaaaa', 5, 2]], tries: [['abcde', 5, 'fork', 'win', 900, 2, 0, 0, 100, 1]], checked: 1 })); });
    await page.goto('./trainer/'); await press(page, 'Drills'); await press(page, 'Start the four drills');
    for (let i = 0; i < 10; i++) {
      await expect(head(page)).toHaveText(/^(Find [a-h][1-8]|Name this square)$/); const t = (await head(page).textContent())!;
      if (t.startsWith('Find')) await tap(page, t.slice(5)); else { const s = (await page.locator('.sq.hint').getAttribute('data-sq'))!; await press(page, `Column ${s[0]}`); await press(page, `Row ${s[1]}`); }
      await expect(head(page)).toHaveText(/^Yes/);
    }
    await expect(head(page)).toHaveText('10 of 10 right first time'); await press(page, 'Go on: written moves');
    for (let i = 0; i < 10; i++) {
      await expect(head(page)).toHaveText(/^(Play |Write)/); const [san, from, to] = await page.evaluate(async () => { const at = '/trainer/js/', { ui } = (await import(/* @vite-ignore */ at + 'app.js')) as Ui, { Chess } = (await import(/* @vite-ignore */ at + 'rules.js')) as { Chess: new (f: string) => { move: (s: string) => { from: string; to: string } } }; const s = ui.skills._q(), m = new Chess(ui.skills._fen()).move(s); return [s, m.from, m.to]; });
      if ((await head(page).textContent())!.startsWith('Play')) { await tap(page, from!); await tap(page, to!); } else { await page.keyboard.type(san!); await expect(page.locator('.typed b')).toHaveText(san!); await page.keyboard.press('Enter'); }
      await expect(head(page)).toHaveText(`Yes, ${san}`);
    }
    await expect(head(page)).toHaveText('10 of 10 right first time'); await press(page, 'Go on: positions');
    for (let k = 0; k < 2; k++) {
      await expect(head(page)).toHaveText(/^Remember these/); const set = await page.locator('.board .sq').evaluateAll((l) => l.map((e) => [(e as HTMLElement).dataset['sq']!, /, (white|black) (\w+)$/.exec(e.getAttribute('aria-label')!)] as const).filter((x) => x[1]).map((x) => [x[0], x[1]![1]!, x[1]![2]!] as const));
      await press(page, 'Hide it and build it'); await expect(page.locator('.board .pc')).toHaveCount(0);
      for (const [q, c, p] of set) { await press(page, `${c === 'white' ? 'White' : 'Black'} ${p}`); await tap(page, q); }
      await press(page, 'Check'); await expect(head(page)).toHaveText(`All ${set.length} right`); await press(page, k ? 'Go on: openings' : 'Next position');
    }
    await expect(page.getByRole('button', { name: 'Now play it yourself' })).toBeVisible(); expect(errors).toEqual([]);
    // Everything he had is still there, and so are the new results after a reload.
    await page.reload(); expect((await rows(page)).map((r) => r[0])).toEqual(['square', 'move', 'memory', 'memory']);
    expect(await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('chesstrainer.v1')!) as { events: unknown[]; tries: unknown[] }; return [d.events.length, d.tries.length]; })).toEqual([1, 1]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
