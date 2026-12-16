// Builds the app on a fresh database with fakes for email and Gemini, and a cookie-keeping client for app.inject().
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { afterEach, beforeEach } from 'vitest';
import { buildApp, type App, type Deps } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { connectMongo, migrate, type Mongo } from '../src/db.js';
import { createStore } from '../src/store.js';
import { diskStorage } from '../src/photos.js';
import type { Mail } from '../src/mail.js';
import type { CloudAI } from '../src/ai.js';

export const ORIGIN = 'http://localhost:5193';

/** A valid profile, for tests that only need one. */
export const prefs = { category: 'womenswear', ageRange: '', region: '', styles: [], colours: ['Navy Blue'], sizes: { top: 'M', bottom: '', shoe: '' },
  height: '', fit: '', budget: '', brands: [], occasions: [], climate: [] };
export const profile = { username: 'Asha', styleDNA: null, bodyProfile: { bodyType: '' }, gender: 'Female', preferences: prefs, onboarding: { done: true } };

export interface Ctx { app: App; deps: Deps; mail: Mail[]; ai: { reply: (prompt: string, signal: AbortSignal) => Promise<string>; configured: boolean }; uploadDir: string }

/** Call at the top of a test file; `ctx` is fresh for every test. */
export function setupApp(env: Record<string, string> = {}) {
  const ctx = {} as Ctx;
  let mongo: Mongo;
  let redis: Redis;
  beforeEach(async () => {
    const config = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', APP_ORIGIN: ORIGIN, SMTP_HOST: 'smtp.test', ...env,
      MONGO_URL: process.env.TEST_MONGO_URL!.replace(/\/?(\?|$)/, `/ff_test_${randomUUID().slice(0, 8)}$1`) });
    mongo = await connectMongo(config.MONGO_URL);
    await migrate(mongo.db);
    redis = new Redis(process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/15');
    await redis.flushdb();
    ctx.mail = [];
    ctx.uploadDir = await mkdtemp(join(tmpdir(), 'ff-uploads-'));
    ctx.ai = { configured: true, reply: async () => { throw new Error('no reply set'); } };
    const ai: CloudAI = { model: 'test-model', get configured() { return ctx.ai.configured; }, generate: (_s, prompt, _schema, signal) => ctx.ai.reply(prompt, signal) };
    ctx.deps = { config, mongo, redis, store: createStore(mongo), storage: diskStorage(ctx.uploadDir), ai,
      mail: { async send(m) { ctx.mail.push(m); }, async close() {} } };
    ctx.app = await buildApp(ctx.deps);
  });
  afterEach(async () => {
    await ctx.app.close();
    await mongo.db.dropDatabase();
    await mongo.client.close();
    redis.disconnect();
    await rm(ctx.uploadDir, { recursive: true, force: true });
  });
  return ctx;
}

type Res = { status: number; body: any; headers: Record<string, unknown>; raw: Buffer };

/** A browser: keeps cookies, sends the CSRF token and the app's Origin. */
export function client(ctx: Ctx, ip = '127.0.0.1') {
  const jar = new Map<string, string>();
  const take = (setCookie: unknown) => {
    for (const c of ([] as string[]).concat((setCookie as string[] | string | undefined) ?? [])) {
      const [pair, ...attrs] = c.split(';');
      const [k, v] = pair.split('=');
      if (attrs.some(a => /expires=thu, 01 jan 1970/i.test(a)) || v === '') jar.delete(k.trim()); else jar.set(k.trim(), v);
    }
  };
  const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const self = {
    jar,
    async req(method: string, url: string, body?: unknown, opts: { headers?: Record<string, string>; payload?: Buffer | string } = {}): Promise<Res> {
      if (method !== 'GET' && !jar.has('ff_csrf')) await self.req('GET', '/api/auth/csrf');
      const r = await ctx.app.inject({ method: method as never, url, remoteAddress: ip,
        headers: { cookie: cookieHeader(), origin: ORIGIN, ...(jar.has('ff_csrf') ? { 'x-csrf-token': jar.get('ff_csrf')! } : {}), ...opts.headers },
        ...(opts.payload !== undefined ? { payload: opts.payload } : body !== undefined ? { payload: body as object } : {}) });
      take(r.headers['set-cookie']);
      let parsed: unknown = null;
      try { parsed = r.json(); } catch { /* binary */ }
      return { status: r.statusCode, body: parsed, headers: r.headers, raw: r.rawPayload };
    },
    get: (url: string) => self.req('GET', url),
    post: (url: string, body?: unknown) => self.req('POST', url, body ?? {}),
    put: (url: string, body?: unknown) => self.req('PUT', url, body ?? {}),
    del: (url: string, body?: unknown) => self.req('DELETE', url, body),
    async signup(email = `u${randomUUID().slice(0, 6)}@example.com`, password = 'correct horse 1') {
      const r = await self.post('/api/auth/signup', { email, username: 'Tester', password });
      if (r.status !== 201) throw new Error(`signup failed: ${JSON.stringify(r.body)}`);
      return { ...r.body.data.user as { id: string; email: string }, password };
    },
  };
  return self;
}

/** A multipart body with one file field. */
export function multipart(field: string, filename: string, type: string, data: Buffer) {
  const boundary = `----ff${randomUUID()}`;
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`),
    data, Buffer.from(`\r\n--${boundary}--\r\n`)]);
  return { payload, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}
