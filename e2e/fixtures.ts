// Shared helpers for the journeys. The app is guest-only: each test's browser context starts with an empty guest space.
import { test, expect, type Page } from '@playwright/test';

export { test, expect };

export const PHOTO = 'public/catalog/9158.jpg'; // black jeans from the catalogue, used as a wardrobe photo

/** Opens setup, skips it, and ends on Home. */
export async function skipToHome(page: Page): Promise<void> {
  await page.goto('/onboarding');
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)/ })).toBeVisible();
}
