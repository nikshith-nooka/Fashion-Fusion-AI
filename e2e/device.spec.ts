import { test, expect, skipToHome } from './fixtures';

test('FusionBot answers a suggested prompt with looks, on this device', async ({ page }) => {
  await skipToHome(page);
  await page.getByRole('button', { name: 'Stylist chat' }).click();
  await expect(page.getByText(/answering on this device/i)).toBeVisible();

  await page.getByRole('list', { name: 'Try asking' }).getByRole('button', { name: 'What should I wear today?' }).click();
  const log = page.getByRole('log', { name: 'Conversation' });
  await expect(log.getByText('What should I wear today?')).toBeVisible();
  const looks = log.getByRole('list', { name: 'Looks' });
  await expect(looks).toBeVisible();
  await expect(looks.getByRole('listitem').first()).toBeVisible();
});
