import { expect, test } from '@playwright/test';

// The alarm has to work on a morning with no connection, once the page has been opened before.
test('the alarm link opens and sounds with no connection', async ({ page, context }) => {
  await page.goto('./trainer/');
  await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; const w = r.active!; if (w.state !== 'activated') await new Promise<void>((ok) => w.addEventListener('statechange', () => { if (w.state === 'activated') ok(); })); });
  await context.setOffline(true);
  await page.goto('./trainer/?alarm=1&ask=find');
  const start = page.getByRole('button', { name: 'Start' });
  await expect(start.or(page.locator('.find')).first()).toBeVisible();
  if (await start.isVisible()) await start.click();
  const h1 = page.getByRole('heading', { level: 1 });
  await expect(h1).toHaveText(/^Find [a-h][1-8]$/);
  await page.locator(`[data-sq=${(await h1.textContent())!.slice(5)}]`).click();
  await expect(h1).toContainText('The alarm is off');
});
