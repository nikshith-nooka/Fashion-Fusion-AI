import { describe, expect, it } from 'vitest';
import { client, ORIGIN, setupApp } from './helpers.js';

const ctx = setupApp({ RESET_TOKEN_TTL_MIN: '0.02' }); // reset links expire after 1.2 s here
const tokenIn = (text: string) => /token=([\w-]+)/.exec(text)![1];

describe('signup and login', () => {
  it('signs up with an httpOnly SameSite session cookie, hashes with argon2id, and /me works', async () => {
    const c = client(ctx);
    const r = await c.post('/api/auth/signup', { email: 'Asha@Example.com', username: 'Asha', password: 'long enough 1' });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ ok: true, data: { user: { email: 'asha@example.com', username: 'Asha', emailVerified: false } } });
    expect(JSON.stringify(r.body)).not.toContain('passwordHash');
    const set = ([] as string[]).concat(r.headers['set-cookie'] as string[]).find(s => s.startsWith('ff_sid='))!;
    expect(set).toMatch(/HttpOnly/);
    expect(set).toMatch(/SameSite=Lax/);
    const u = await ctx.deps.mongo.users.findOne({ email: 'asha@example.com' });
    expect(u!.passwordHash).toMatch(/^\$argon2id\$/);
    expect((await c.get('/api/auth/me')).body.data.user.email).toBe('asha@example.com');
    expect(ctx.mail[0].subject).toMatch(/Confirm/); // verification email queued
  });

  it('rejects a duplicate email and weak input with the envelope', async () => {
    await client(ctx).signup('dup@example.com');
    const r = await client(ctx).post('/api/auth/signup', { email: 'dup@example.com', username: 'Dup', password: 'long enough 1' });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ ok: false, error: { code: 'email_taken' } });
    expect(r.body.requestId).toBeTruthy();
    const bad = await client(ctx).post('/api/auth/signup', { email: 'nope', username: 'x', password: 'short' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('validation_error');
    expect(bad.body.error.details.length).toBeGreaterThanOrEqual(3);
  });

  it('login rotates the session: the old token stops working', async () => {
    const a = client(ctx);
    const { email, password } = await a.signup();
    const before = a.jar.get('ff_sid')!;
    const login = await a.post('/api/auth/login', { email, password });
    expect(login.status).toBe(200);
    const after = a.jar.get('ff_sid')!;
    expect(after).not.toBe(before);
    const stale = client(ctx);
    stale.jar.set('ff_sid', before);
    expect((await stale.get('/api/auth/me')).status).toBe(401);
    expect((await a.get('/api/auth/me')).status).toBe(200);
  });

  it('wrong password and unknown email look the same, and are audited', async () => {
    const { email } = await client(ctx).signup();
    const a = await client(ctx).post('/api/auth/login', { email, password: 'wrong password' });
    const b = await client(ctx).post('/api/auth/login', { email: 'nobody@example.com', password: 'wrong password' });
    expect(a.status).toBe(401);
    expect(b.body.error).toEqual(a.body.error);
    expect(await ctx.deps.mongo.audit.countDocuments({ event: 'login.failed' })).toBe(2);
  });

  it('logout ends this session; logout-all ends every session', async () => {
    const one = client(ctx);
    const { email, password } = await one.signup();
    const two = client(ctx);
    await two.post('/api/auth/login', { email, password });
    const three = client(ctx);
    await three.post('/api/auth/login', { email, password });
    expect((await one.post('/api/auth/logout')).status).toBe(200);
    expect((await one.get('/api/auth/me')).status).toBe(401);
    expect((await two.get('/api/auth/me')).body.data.sessions).toBe(2);
    expect((await two.post('/api/auth/logout-all')).body.data.revoked).toBe(2);
    expect((await two.get('/api/auth/me')).status).toBe(401);
    expect((await three.get('/api/auth/me')).status).toBe(401);
  });

  it('rate limits login attempts per IP', async () => {
    const c = client(ctx, '10.0.0.9');
    const codes: number[] = [];
    for (let i = 0; i < 11; i++) codes.push((await c.post('/api/auth/login', { email: 'x@example.com', password: 'nope' })).status);
    expect(codes.slice(0, 10).every(s => s === 401)).toBe(true);
    expect(codes[10]).toBe(429);
    const other = client(ctx, '10.0.0.10'); // another IP is not affected
    expect((await other.post('/api/auth/login', { email: 'x@example.com', password: 'nope' })).status).toBe(401);
  });
});

describe('CSRF and CORS', () => {
  it('refuses an unsafe request without the token or from another origin', async () => {
    const noToken = await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'a@b.co', password: 'x' } });
    expect(noToken.statusCode).toBe(403);
    expect(noToken.json().error.code).toBe('csrf');
    const odd = await ctx.app.inject({ method: 'POST', url: '/api/auth/login', headers: { cookie: 'ff_csrf=%C3%A9', 'x-csrf-token': 'a' }, payload: { email: 'a@b.co', password: 'x' } });
    expect(odd.statusCode).toBe(403); // same length as text, not as bytes
    const c = client(ctx);
    const evil = await c.req('POST', '/api/auth/login', { email: 'a@b.co', password: 'x' }, { headers: { origin: 'https://evil.example' } });
    expect(evil.status).toBe(403);
    const pre = await ctx.app.inject({ method: 'OPTIONS', url: '/api/auth/login', headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' } });
    expect(pre.headers['access-control-allow-origin']).toBe(ORIGIN); // only ever the app's origin, never the caller's
  });

  it('sends security headers and a request id', async () => {
    const r = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-security-policy']).toContain("default-src 'none'");
    expect(r.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('password reset', () => {
  it('emails a single-use token, stored hashed; reset revokes every session', async () => {
    const owner = client(ctx);
    const { email } = await owner.signup();
    ctx.mail.length = 0;
    const anon = client(ctx);
    const r = await anon.post('/api/auth/password/forgot', { email });
    expect(r.status).toBe(202);
    expect(r.body.data.emailConfigured).toBe(true);
    const token = tokenIn(ctx.mail[0].text);
    const keys = await ctx.deps.redis.keys('tok:reset:*');
    expect(keys).toHaveLength(1);
    expect(keys[0]).not.toContain(token); // only the hash is stored
    expect((await anon.post('/api/auth/password/reset', { token, password: 'a brand new one' })).status).toBe(200);
    expect((await owner.get('/api/auth/me')).status).toBe(401); // old sessions revoked
    const again = await anon.post('/api/auth/password/reset', { token, password: 'another new one' });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('invalid_token');
    expect((await anon.post('/api/auth/login', { email, password: 'a brand new one' })).status).toBe(200);
    expect(await ctx.deps.mongo.audit.countDocuments({ event: 'password.reset' })).toBe(1);
  });

  it('answers the same for an unknown email and sends nothing', async () => {
    const r = await client(ctx).post('/api/auth/password/forgot', { email: 'ghost@example.com' });
    expect(r.status).toBe(202);
    expect(ctx.mail).toHaveLength(0);
  });

  it('a used link cancels the other links sent for the same account', async () => {
    ctx.deps.config.RESET_TOKEN_TTL_MIN = 60;
    const { email } = await client(ctx).signup();
    ctx.mail.length = 0;
    const anon = client(ctx);
    await anon.post('/api/auth/password/forgot', { email });
    await anon.post('/api/auth/password/forgot', { email });
    const [first, second] = ctx.mail.map(m => tokenIn(m.text));
    expect((await anon.post('/api/auth/password/reset', { token: second, password: 'a brand new one' })).status).toBe(200);
    expect((await anon.post('/api/auth/password/reset', { token: first, password: 'another new one' })).status).toBe(400);
  });

  it('a reset token expires', async () => {
    const { email } = await client(ctx).signup();
    await client(ctx).post('/api/auth/password/forgot', { email });
    const token = tokenIn(ctx.mail.at(-1)!.text);
    await new Promise(r => setTimeout(r, 1500));
    expect((await client(ctx).post('/api/auth/password/reset', { token, password: 'a brand new one' })).status).toBe(400);
  });

  it('verification tokens work once', async () => {
    const c = client(ctx);
    await c.signup();
    const token = tokenIn(ctx.mail[0].text);
    expect((await c.post('/api/auth/email/verify', { token })).status).toBe(200);
    expect((await c.get('/api/auth/me')).body.data.user.emailVerified).toBe(true);
    expect((await c.post('/api/auth/email/verify', { token })).status).toBe(400);
  });
});

describe('without SMTP', () => {
  const noMail = setupApp({ SMTP_HOST: '' });
  it('says email is not configured instead of pretending', async () => {
    const r = await client(noMail).post('/api/auth/password/forgot', { email: 'a@example.com' });
    expect(r.body.data.emailConfigured).toBe(false);
    expect(noMail.mail).toHaveLength(0);
  });
});
