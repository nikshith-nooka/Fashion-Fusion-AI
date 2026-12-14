import { describe, expect, it } from 'vitest';
import { setupApp } from './helpers.js';
import { MIGRATIONS, migrate } from '../src/db.js';

const ctx = setupApp();

describe('health', () => {
  it('reports MongoDB and Redis up', async () => {
    const r = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ ok: true, data: { status: 'ok', mongo: 'up', redis: 'up', email: true, cloudAi: true } });
  });

  it('503 and says which is down', async () => {
    ctx.deps.redis.disconnect();
    const r = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(r.statusCode).toBe(503);
    expect(r.json().data).toMatchObject({ status: 'degraded', mongo: 'up', redis: 'down' });
  });
});

describe('migrations and docs', () => {
  it('ran once each, recorded, and created the unique indexes', async () => {
    const db = ctx.deps.mongo.db;
    expect((await db.collection('migrations').find().toArray()).map(m => m._id)).toEqual(MIGRATIONS.map(m => m.id));
    expect(await migrate(db)).toEqual([]); // nothing runs twice
    const users = await db.collection('users').indexes();
    expect(users.find(i => i.key.email)?.unique).toBe(true);
    const wardrobe = await db.collection('wardrobe_items').indexes();
    expect(wardrobe.find(i => i.key.uid && i.key.ref)?.unique).toBe(true);
    await expect(db.collection('users').insertOne({ email: 'NOT-LOWER@X.CO', username: 'x', passwordHash: 'plain', emailVerified: false, seq: 0 } as never)).rejects.toThrow(/validation/i);
  });

  it('serves an OpenAPI document generated from the schemas', async () => {
    const r = await ctx.app.inject({ method: 'GET', url: '/api/docs' });
    const doc = r.json();
    expect(doc.openapi).toMatch(/^3\./);
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(['/api/auth/signup', '/api/sync/push', '/api/sync/pull', '/api/wardrobe/{ref}/photo', '/api/ai/chat', '/api/account']));
    expect(doc.paths['/api/auth/signup'].post.requestBody.content['application/json'].schema.properties.email).toBeTruthy();
  });

  it('unknown routes get the envelope', async () => {
    const r = await ctx.app.inject({ method: 'GET', url: '/api/nope' });
    expect(r.statusCode).toBe(404);
    expect(r.json()).toMatchObject({ ok: false, error: { code: 'not_found' } });
  });
});
