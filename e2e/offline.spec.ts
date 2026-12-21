import { test, expect, skipToHome } from './fixtures';

test('with no connection the app still opens, and a change made offline is kept in the browser', async ({ page, context }) => {
  await skipToHome(page);
  // The service worker has the app shell, so screens open with no connection.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });

  await context.setOffline(true);
  await page.goto('/shop/9175'); // served by the service worker
  await page.getByRole('button', { name: 'Add Locomotive Men Banks Blue Jeans to your wishlist' }).click();
  await expect(page.getByText('Added to your wishlist')).toBeVisible();
  await page.goto('/wishlist');
  await expect(page.getByText('Locomotive Men Banks Blue Jeans').first()).toBeVisible();

  await context.setOffline(false);
  await page.reload();
  await expect(page.getByText('Locomotive Men Banks Blue Jeans').first()).toBeVisible();
});
