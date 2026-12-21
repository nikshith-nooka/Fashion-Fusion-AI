import { readFile } from 'node:fs/promises';
import { test, expect, skipToHome } from './fixtures';

test('Your data lists what is stored, downloads it as JSON and deletes everything after a confirmation @mobile', async ({ page }) => {
  await skipToHome(page);
  await page.goto('/shop/9175');
  await page.getByRole('button', { name: 'Add Locomotive Men Banks Blue Jeans to your wishlist' }).click();
  await expect(page.getByText('Added to your wishlist')).toBeVisible();

  // Reached from the menu, like every other screen.
  await page.goto('/more');
  await page.getByRole('button', { name: /^Your data/ }).click();
  await expect(page).toHaveURL(/\/your-data$/);
  await expect(page).toHaveTitle('Your data · Fashion Fusion');
  await expect(page.getByRole('heading', { level: 1, name: 'Your data' })).toBeVisible();
  const wishlist = page.getByText('Wishlist pieces', { exact: true }).locator('..');
  await expect(wishlist).toContainText('1');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download my data (JSON)' }).click();
  const file = await (await download).path();
  const data = JSON.parse(await readFile(file, 'utf8'));
  expect(data.app).toBe('Fashion Fusion');
  expect(data.wishlist).toEqual([expect.objectContaining({ catalogueId: 9175 })]);
  expect(data).not.toHaveProperty('account');

  await page.getByRole('button', { name: 'Delete everything' }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete everything?' });
  await confirm.getByRole('button', { name: 'Cancel' }).click(); // nothing happens without the second click
  await expect(wishlist).toContainText('1');
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await confirm.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByRole('heading', { level: 1, name: "Style isn't found. It's created." })).toBeVisible(); // a fresh start
  await page.goto('/your-data');
  await expect(wishlist).toContainText('0');
});

test('the landing links to Your data in the masthead and footer', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Your data' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Footer' }).getByRole('link', { name: 'Your data' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your data' })).toBeVisible();
});
