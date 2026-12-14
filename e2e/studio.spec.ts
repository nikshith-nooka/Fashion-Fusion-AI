import { test, expect } from './fixtures';

test('sign up, answer the setup questions, then open, change, compare and save looks in the Studio @mobile', async ({ page, newAccount }) => {
  const a = newAccount();
  await page.goto('/signup');
  await expect(page.getByText('Your account is kept on our server')).toBeVisible();
  await page.getByLabel('Display name').fill(a.name);
  await page.getByLabel('Email', { exact: true }).fill(a.email);
  await page.getByLabel('Password', { exact: true }).fill(a.password);
  await page.getByRole('button', { name: 'Create account' }).click();

  // Onboarding: one answer, the rest skipped with Continue.
  await expect(page.getByRole('heading', { level: 1, name: `Welcome, ${a.name}.` })).toBeVisible();
  await page.getByRole('button', { name: "Let's begin" }).click();
  await page.getByRole('radio', { name: 'Menswear', exact: true }).click();
  for (let step = 2; step <= 7; step++) {
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText(`${step} of 7`)).toBeVisible();
  }
  await page.getByRole('button', { name: 'See my profile' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your style profile is ready.' })).toBeVisible();
  await page.getByRole('button', { name: 'Go to my home' }).click();

  // Home shows looks built from the answers.
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^Good (morning|afternoon|evening), ${a.name}\\.$`) })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Curated for you' }).getByRole('article')).toHaveCount(2);

  // The Studio: a ranked list for a mood.
  await page.getByRole('button', { name: 'Studio', exact: true }).click();
  await page.getByLabel('Your mood or plans').fill('first day at a new job, sharp but relaxed');
  await page.getByRole('button', { name: 'Style me' }).click();
  const looks = page.getByRole('button', { name: /, open this look/ });
  await expect(looks.first()).toBeVisible();

  // Compare two looks side by side.
  const compare = page.getByRole('button', { name: /^Compare / });
  await compare.nth(0).click();
  await compare.nth(1).click();
  const tray = page.getByRole('region', { name: 'Looks to compare' });
  await expect(tray.getByText('2 looks picked')).toBeVisible();
  await tray.getByRole('button', { name: 'Compare', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Comparing 2 looks' });
  await expect(drawer.getByRole('table', { name: 'The looks side by side' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await tray.getByRole('button', { name: 'Clear' }).click();

  // Open a look, replace a piece with another that fits, and save the changed look.
  await looks.first().click();
  const firstPiece = page.getByRole('link', { name: /, see the piece$/ }).first();
  const before = await firstPiece.textContent();
  await page.getByRole('button', { name: /^Replace / }).first().click();
  await page.getByRole('button', { name: /Use this\.$/ }).first().click();
  await expect(firstPiece).not.toHaveText(before!);
  const pieceNow = (await firstPiece.textContent())!.replace(/, see the piece$/, '');
  await page.getByRole('button', { name: 'Save look' }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Saved looks keep the changed piece.
  await page.goto('/saved');
  await expect(page.getByRole('img', { name: pieceNow }).first()).toBeVisible();
});
