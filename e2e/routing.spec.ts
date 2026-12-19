import { test, expect, logInToHome } from './fixtures';

test('a logged-out deep link logs in, skips setup and lands on the page asked for', async ({ page, account }) => {
  await page.goto('/wardrobe');
  await expect(page).toHaveURL(/\/login\?next=%2Fwardrobe$/);
  await expect(page).toHaveTitle('Log in · Fashion Fusion');
  await expect(page.getByText('Your account is kept on our server')).toBeVisible();
  await page.getByLabel('Email or name').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await expect(page).toHaveURL(/\/wardrobe$/);
  await expect(page).toHaveTitle('Wardrobe · Fashion Fusion');
});

test('?next never leaves the site', async ({ page, account }) => {
  await page.goto('/login?next=%2F%2Fevil.example');
  await expect(page.getByText('Your account is kept on our server')).toBeVisible();
  await page.getByLabel('Email or name').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)/ })).toBeVisible();
  expect(new URL(page.url()).host).toBe(new URL(test.info().project.use.baseURL!).host);
});

test('unknown URLs show a not-found page logged out and in; /about is open to everyone @mobile', async ({ page, account }) => {
  const notFound = page.getByRole('heading', { name: "There's nothing on this page" });
  await page.goto('/no-such-page');
  await expect(notFound).toBeVisible();
  await expect(page).toHaveTitle('Page not found · Fashion Fusion');

  await page.goto('/about');
  await expect(page.getByRole('heading', { name: 'How Fashion Fusion works' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Trained heads/ })).toContainText('97.5 %');
  await expect(page.getByRole('row', { name: /most common class/ })).toContainText('30.8 %');

  await logInToHome(page, account);
  await page.goto('/admin'); // the old username-gated screen no longer exists
  await expect(notFound).toBeVisible();
});

test('FusionBot says where an answer came from', async ({ page, account }) => {
  await logInToHome(page, account);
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
  expect(await sitemap.text()).toContain('<loc>https://fashion.nikshith.cv/about</loc>');
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: https://fashion.nikshith.cv/sitemap.xml');
});

test('form errors show the alert icon with the words, never colour alone', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  const error = page.getByText('Enter your password.');
  await expect(error).toBeVisible();
  await expect(error.locator('svg')).toHaveCount(1);
});
