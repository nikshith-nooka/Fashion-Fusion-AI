import { test, expect, apiAs, logInToHome } from './fixtures';

test('a change made offline waits on the device and syncs when the connection is back', async ({ page, context, account, baseURL, ip }) => {
  await logInToHome(page, account);
  // The service worker has the app shell, so screens open with no connection.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.goto('/profile');
  const card = page.getByRole('region', { name: 'Account and sync' });
  await expect(card.getByText('Nothing', { exact: true })).toBeVisible(); // skipping setup has synced

  await context.setOffline(true);
  await page.goto('/shop/9175'); // served by the service worker
  await page.getByRole('button', { name: 'Add Locomotive Men Banks Blue Jeans to your wishlist' }).click();
  await expect(page.getByText('Added to your wishlist')).toBeVisible();

  await page.goto('/profile');
  await expect(card.getByText('1 change', { exact: true })).toBeVisible();
  await expect(card.getByRole('status')).toHaveText('Offline: changes wait on this device until you reconnect.');

  await context.setOffline(false);
  await expect(card.getByText('Nothing', { exact: true })).toBeVisible();
  await expect(card.getByRole('status')).toHaveText(/^Last synced/);

  // The server has the change.
  const { api } = await apiAs(baseURL!, ip, account);
  const wishlist = (await (await api.get('/api/wishlist')).json()).data as { ref: string }[];
  expect(wishlist.map(i => i.ref)).toContain('9175');
  await api.dispose();
});
