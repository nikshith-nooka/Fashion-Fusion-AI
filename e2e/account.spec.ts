import { randomUUID } from 'node:crypto';
import { test, expect, emailTo, logIn, logInToHome } from './fixtures';

test('forgot password: the emailed link sets a new password and signs out the old session', async ({ page, browser, account, request, ip }) => {
  await logInToHome(page, account); // the old session

  const other = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': ip } });
  const reset = await other.newPage();
  await reset.goto('/login');
  await reset.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(reset.getByRole('heading', { level: 1, name: 'Reset your password' })).toBeVisible();
  await reset.getByLabel('Email', { exact: true }).fill(account.email);
  await reset.getByRole('button', { name: 'Send reset link' }).click();
  await expect(reset.getByRole('main').getByRole('status')).toContainText(`If there is an account for ${account.email}, a reset link is on its way.`);

  const mail = await emailTo(request, account.email, 'Reset your Fashion Fusion password');
  const link = mail.match(/http\S+\/reset-password\?token=\S+/)![0];
  await reset.goto(link);
  await expect(reset.getByRole('heading', { level: 1, name: 'Choose a new password' })).toBeVisible();
  const newPassword = `pw-${randomUUID()}`;
  await reset.getByLabel('New password').fill(newPassword);
  await reset.getByRole('button', { name: 'Save new password' }).click();
  await expect(reset.getByRole('main').getByRole('status')).toContainText('Your password is changed and every device was signed out.');
  account.password = newPassword; // for clean-up
  await other.close();

  // The old session is refused at its next sync, and the app signs out.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: "Style isn't found. It's created." })).toBeVisible();

  await logIn(page, account);
  await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)/ })).toBeVisible();
});

test('a deleted account can no longer log in', async ({ page, account }) => {
  await logInToHome(page, account);
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete your account?' });
  await confirm.getByLabel('Your password').fill(account.password);
  await confirm.getByRole('button', { name: 'Delete account' }).click();
  await expect(page.getByRole('heading', { level: 1, name: "Style isn't found. It's created." })).toBeVisible();

  await logIn(page, account);
  await expect(page.getByText("That email and password don't match an account.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
