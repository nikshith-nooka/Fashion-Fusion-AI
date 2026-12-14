import { test, expect, logIn, logInToHome, PHOTO } from './fixtures';
import type { Page } from '@playwright/test';

/** Adds a piece from the fixture photo (read by the on-device model) and returns the name it was given. */
async function addFromPhoto(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Wardrobe', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add from a photo' }).click();
  await (await chooser).setFiles(PHOTO);
  const check = page.getByRole('dialog', { name: 'Check what we read' });
  await expect(check).toBeVisible({ timeout: 60_000 }); // the first photo loads the model
  await expect(check.getByLabel('Category')).toHaveValue('Bottoms');
  await check.getByRole('button', { name: 'Looks right' }).click();
  await expect(check).toBeHidden();
  const style = page.getByRole('link', { name: /^Style this piece/ });
  await expect(style).toHaveCount(1);
  return (await style.textContent())!.replace(/^Style this piece\s*:\s*/, '');
}

test('a piece added from a photo gets looks built around it', async ({ page, account }) => {
  await logInToHome(page, account);
  const name = await addFromPhoto(page);

  await page.getByRole('link', { name: new RegExp(`^Style this piece\\s*: ${name}$`) }).click();
  await expect(page).toHaveURL(/\/stylist\?piece=/);
  const looks = page.getByRole('button', { name: /, open this look/ });
  await expect(looks.first()).toBeVisible();
  // Every look is built around the piece.
  const n = await looks.count();
  expect(n).toBeGreaterThan(1);
  for (let i = 0; i < n; i++) await expect(looks.nth(i).getByRole('img', { name })).toBeVisible();
});

test('a second device signed in to the same account sees the saved look, wishlist and wardrobe piece', async ({ page, account, browser, ip }) => {
  await logInToHome(page, account);
  const curated = page.getByRole('region', { name: 'Curated for you' }).getByRole('article').first();
  const lookPiece = (await curated.getByRole('img').first().getAttribute('alt'))!;
  await curated.getByRole('button', { name: 'Save look' }).click();
  await expect(curated.getByRole('button', { name: 'Saved' })).toBeVisible();

  await page.goto('/shop/9175');
  await page.getByRole('button', { name: 'Add Locomotive Men Banks Blue Jeans to your wishlist' }).click();
  await expect(page.getByText('Added to your wishlist')).toBeVisible();

  const piece = await addFromPhoto(page);
  await expectSynced(page);

  // Another browser with its own storage, as a second device.
  const other = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': ip } });
  const second = await other.newPage();
  await logIn(second, account);
  await expect(second.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)/ })).toBeVisible(); // setup was skipped on the first device
  await second.goto('/saved');
  await expect(second.getByRole('button', { name: /^Remove .* from saved$/ })).toHaveCount(1);
  await expect(second.getByRole('img', { name: lookPiece, exact: true }).first()).toBeVisible();
  await second.goto('/wishlist');
  await expect(second.getByText('Locomotive Men Banks Blue Jeans').first()).toBeVisible();
  await second.goto('/wardrobe');
  await expect(second.getByRole('link', { name: new RegExp(`^Style this piece\\s*: ${piece}$`) })).toBeVisible();
  await expect(second.getByRole('img', { name: piece }).first()).toBeVisible();
  await other.close();
});

/** Profile > Account and sync says nothing is waiting. */
async function expectSynced(page: Page): Promise<void> {
  await page.goto('/profile');
  const card = page.getByRole('region', { name: 'Account and sync' });
  await card.getByRole('button', { name: 'Sync now' }).click();
  await expect(card.getByText('Nothing', { exact: true })).toBeVisible();
}
