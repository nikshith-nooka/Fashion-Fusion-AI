import { test, expect, skipToHome } from './fixtures';

test('a deep link on a first visit goes through setup and lands on the page asked for', async ({ page }) => {
  await page.goto('/wardrobe');
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await expect(page).toHaveURL(/\/wardrobe$/);
  await expect(page).toHaveTitle('Wardrobe · Fashion Fusion');
});

test('unknown URLs and the old account pages show a not-found page; /about is open to everyone @mobile', async ({ page }) => {
  const notFound = page.getByRole('heading', { name: "There's nothing on this page" });
  for (const path of ['/no-such-page', '/login', '/signup', '/admin']) {
    await page.goto(path);
    await expect(notFound, path).toBeVisible();
    await expect(page).toHaveTitle('Page not found · Fashion Fusion');
  }

  await page.goto('/about');
  await expect(page.getByRole('heading', { name: 'How Fashion Fusion works' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Trained heads/ })).toContainText('97.5 %');
  await expect(page.getByRole('row', { name: /most common class/ })).toContainText('30.8 %');

  await skipToHome(page);
  await page.goto('/admin');
  await expect(notFound).toBeVisible();
});

test('a fresh visit makes no request to /api and logs no console error', async ({ page }) => {
  const errors: string[] = [];
  const api: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/api/')) api.push(r.url()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: "Style isn't found. It's created." })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(api).toEqual([]);
  expect(errors).toEqual([]);
});

test('FusionBot says where an answer came from', async ({ page }) => {
  await skipToHome(page);
  await page.goto('/bot');
  await page.getByLabel('Ask a style question').fill('what is cottagecore');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const source = page.getByRole('link', { name: 'Source: Style library (Wikipedia)' });
  await expect(source).toBeVisible();
  await source.click();
  await expect(page).toHaveURL(/\/about$/);
});

test('sitemap and robots', async ({ request }) => {
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  const text = await sitemap.text();
  expect(text).toContain('<loc>https://fashion.nikshith.cv/about</loc>');
  expect(text).toContain('<loc>https://fashion.nikshith.cv/your-data</loc>');
  expect(text).not.toContain('/login');
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: https://fashion.nikshith.cv/sitemap.xml');
});

test('when storage is blocked, the error shows the alert icon with the words, never colour alone', async ({ page }) => {
  await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('blocked', 'SecurityError'); }; });
  await page.goto('/');
  const error = page.getByRole('alert').filter({ hasText: "Fashion Fusion couldn't open its storage in this browser." });
  await expect(error).toBeVisible();
  await expect(error.locator('svg')).toHaveCount(1);
});
