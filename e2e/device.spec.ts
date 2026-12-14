import { test, expect, logInToHome } from './fixtures';

test.describe('with the API down', () => {
  test.use({ serviceWorkers: 'block' }); // so page routes see every request

  test('sign-up falls back to an account on this device only @mobile', async ({ page, context, newAccount }) => {
    await context.route('**/api/**', route => route.abort('connectionrefused'));
    const a = newAccount();
    await page.goto('/signup');
    await expect(page.getByText("This device only: the account server can't be reached")).toBeVisible();
    await expect(page.getByText('At least 6 characters.')).toBeVisible();
    await page.getByLabel('Display name').fill(a.name);
    await page.getByLabel('Email', { exact: true }).fill(a.email);
    await page.getByLabel('Password', { exact: true }).fill(a.password);
    await page.getByRole('button', { name: 'Create account' }).click();

    await page.getByRole('button', { name: 'Skip setup' }).click();
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^Good (morning|afternoon|evening), ${a.name}\\.$`) })).toBeVisible();
    await page.goto('/profile');
    const card = page.getByRole('region', { name: 'Account and sync' });
    await expect(card.getByText('This device only', { exact: true })).toBeVisible();
  });
});

test('FusionBot answers a suggested prompt with looks, on this device without a Gemini key', async ({ page, account }) => {
  await logInToHome(page, account);
  await page.getByRole('button', { name: 'Stylist chat' }).click();
  await expect(page.getByText(/answering on this device/i)).toBeVisible();

  await page.getByRole('list', { name: 'Try asking' }).getByRole('button', { name: 'What should I wear today?' }).click();
  const log = page.getByRole('log', { name: 'Conversation' });
  await expect(log.getByText('What should I wear today?')).toBeVisible();
  const looks = log.getByRole('list', { name: 'Looks' });
  await expect(looks).toBeVisible();
  await expect(looks.getByRole('listitem').first()).toBeVisible();
});
