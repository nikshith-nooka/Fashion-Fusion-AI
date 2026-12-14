// Shared fixtures for the journeys: a fresh client address per test, accounts seeded and deleted through the API,
// logging in through the UI, and reading emails from Mailpit.
import { randomInt, randomUUID } from 'node:crypto';
import { test as base, expect, request as newRequest, type APIRequestContext, type Page } from '@playwright/test';

export { expect };

export const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025';
export const PHOTO = 'public/catalog/9158.jpg'; // black jeans from the catalogue, used as a wardrobe photo

export interface Account { name: string; email: string; password: string }

/** A signed-in API client for one account (cookie session plus CSRF token), as the app itself uses it. */
export async function apiAs(baseURL: string, ip: string, account?: Account): Promise<{ api: APIRequestContext; csrf: string }> {
  const api = await newRequest.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL, 'x-forwarded-for': ip } });
  const csrf = (await (await api.get('/api/auth/csrf')).json()).data.csrfToken as string;
  if (account) {
    const r = await api.post('/api/auth/login', { data: { email: account.email, password: account.password }, headers: { 'x-csrf-token': csrf } });
    if (!r.ok()) { await api.dispose(); throw new Error(`login ${r.status()}`); }
  }
  return { api, csrf };
}

export const test = base.extend<{ ip: string; newAccount: () => Account; account: Account }>({
  // The API counts rate limits per client IP (5 sign-ups an hour). The e2e API trusts X-Forwarded-For, so every test
  // gets its own address and the limits apply to each test as they would to one person.
  ip: async ({}, use) => use(`10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`),
  extraHTTPHeaders: async ({ ip }, use) => use({ 'x-forwarded-for': ip }),

  /** Details for a new account. Every account a test makes is deleted through the API afterwards, if it still exists. */
  newAccount: async ({ baseURL, ip }, use) => {
    const made: Account[] = [];
    await use(() => {
      const id = randomUUID().slice(0, 8);
      const a = { name: `E2E ${id}`, email: `e2e-${id}@example.com`, password: `pw-${randomUUID()}` };
      made.push(a);
      return a;
    });
    for (const a of made) {
      const { api, csrf } = await apiAs(baseURL!, ip, a).catch(() => ({ api: null, csrf: '' }));
      if (!api) continue; // already deleted, or never created
      await api.delete('/api/account', { data: { password: a.password }, headers: { 'x-csrf-token': csrf } });
      await api.dispose();
    }
  },

  /** A server account made through the API, before the test opens the app. */
  account: async ({ baseURL, ip, newAccount }, use) => {
    const a = newAccount();
    const { api, csrf } = await apiAs(baseURL!, ip);
    const r = await api.post('/api/auth/signup', { data: { email: a.email, username: a.name, password: a.password }, headers: { 'x-csrf-token': csrf } });
    expect(r.status(), await r.text()).toBe(201);
    await api.dispose();
    await use(a);
  },
});

/** Logs in on the login screen, which also sets the account up on this device. */
export async function logIn(page: Page, a: Account): Promise<void> {
  await page.goto('/login');
  await expect(page.getByText('Your account is kept on our server')).toBeVisible();
  await page.getByLabel('Email or name').fill(a.email);
  await page.getByLabel('Password', { exact: true }).fill(a.password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

/** Logs in and skips the setup questions, ending on Home. */
export async function logInToHome(page: Page, a: Account): Promise<void> {
  await logIn(page, a);
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)/ })).toBeVisible();
}

/** The newest email to an address with a subject, from Mailpit's API, once it has arrived. */
export async function emailTo(request: APIRequestContext, to: string, subject: string): Promise<string> {
  let text = '';
  await expect.poll(async () => {
    const list = await (await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}" subject:"${subject}"`)}`)).json();
    if (!list.messages?.length) return false;
    text = (await (await request.get(`${MAILPIT}/api/v1/message/${list.messages[0].ID}`)).json()).Text;
    return true;
  }, { timeout: 20_000, message: `an email to ${to}` }).toBe(true);
  return text;
}
