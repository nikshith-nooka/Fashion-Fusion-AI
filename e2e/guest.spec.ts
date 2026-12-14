import { test, expect } from './fixtures';

test('a guest explores Discover, opens a piece and wishlists it @mobile', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: "Style isn't found. It's created." })).toBeVisible();
  await page.getByRole('button', { name: 'Explore collections' }).click();

  await expect(page).toHaveURL(/\/discover/);
  await expect(page.getByRole('navigation', { name: 'Categories' })).toBeVisible();
  await page.getByRole('button', { name: /, open this look/ }).first().click();

  const piece = page.getByRole('link', { name: /, see the piece$/ }).first();
  const name = (await piece.textContent())!.replace(/, see the piece$/, '');
  await piece.click();

  // The product page leads with the product's own photo, not a look it appears in.
  await expect(page).toHaveURL(/\/shop\/\d+$/);
  const id = page.url().match(/\/shop\/(\d+)$/)![1];
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  const photo = page.getByRole('img', { name, exact: true }).first();
  await expect(photo).toBeVisible();
  await expect(photo).toHaveAttribute('src', new RegExp(`/catalog/${id}\\.jpg$`));
  await expect(page.getByRole('group', { name: 'Gallery' }).getByRole('button').first()).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: `Add ${name} to your wishlist` }).click();
  await expect(page.getByRole('button', { name: `Remove ${name} from your wishlist` })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Added to your wishlist')).toBeVisible();
});
