import sharp from 'sharp';
import { readdir } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { client, multipart, prefs, profile, setupApp } from './helpers.js';

const ctx = setupApp({ MAX_UPLOAD_MB: '1' });

const piece = (id: string) => ({ id, name: 'Blue Shirt', category: 'Tops', color: 'Blue', added: 1, hasPhoto: false });

async function photoWithExif(format: 'jpeg' | 'png' = 'jpeg') {
  const img = sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#3355aa' } })
    .withMetadata({ exif: { IFD0: { Copyright: 'SECRET-OWNER', ImageDescription: 'GPS 51.5N' } } });
  return format === 'jpeg' ? img.jpeg().toBuffer() : img.png().toBuffer();
}

describe('authorization', () => {
  it('every data route needs a session', async () => {
    for (const url of ['/api/profile', '/api/preferences', '/api/saved-looks', '/api/feedback', '/api/wishlist', '/api/wardrobe', '/api/sync/pull']) {
      const r = await client(ctx).get(url);
      expect(r.status, url).toBe(401);
      expect(r.body.error.code).toBe('unauthenticated');
    }
  });

  it('nobody can read or change another account\'s data, even knowing the ids', async () => {
    const asha = client(ctx);
    await asha.signup();
    await asha.put('/api/wardrobe/w1', { data: piece('w1') });
    await asha.req('PUT', '/api/wardrobe/w1/photo', undefined, multipart('photo', 'a.jpg', 'image/jpeg', await photoWithExif()));
    await asha.put('/api/wishlist/7', { data: { itemId: 7, at: new Date().toISOString() } });

    const ben = client(ctx);
    await ben.signup();
    expect((await ben.get('/api/wardrobe')).body.data).toEqual([]);
    expect((await ben.get('/api/wishlist')).body.data).toEqual([]);
    expect((await ben.get('/api/wardrobe/w1/photo')).status).toBe(404);
    expect((await ben.get('/api/sync/pull?since=0')).body.data.changes).toEqual([]);
    await ben.del('/api/wardrobe/w1'); // only touches ben's own (non-existent) piece
    expect((await asha.get('/api/wardrobe')).body.data).toHaveLength(1);
    expect((await asha.get('/api/wardrobe/w1/photo')).status).toBe(200);
  });
});

describe('profile, preferences and lists', () => {
  it('profile and preferences round-trip; validation errors name the field', async () => {
    const c = client(ctx);
    const u = await c.signup();
    expect((await c.get('/api/profile')).body.data).toBeNull();
    expect((await c.put('/api/profile', { profile })).status).toBe(200);
    const got = (await c.get('/api/profile')).body.data;
    expect(got).toMatchObject({ username: 'Asha', uid: u.id, preferences: { sizes: { top: 'M' } } });
    expect((await c.put('/api/preferences', { preferences: { ...prefs, fit: 'Slim' } })).body.data.fit).toBe('Slim');
    const bad = await c.put('/api/preferences', { preferences: { ...prefs, fit: 'Baggy' } });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details[0].path).toContain('fit');
  });

  it('lists are paginated newest first with a cursor', async () => {
    const c = client(ctx);
    await c.signup();
    for (let i = 1; i <= 5; i++) await c.put(`/api/wishlist/${i}`, { data: { itemId: i, at: new Date().toISOString() } });
    const p1 = await c.get('/api/wishlist?limit=2');
    expect(p1.body.data.map((x: { itemId: number }) => x.itemId)).toEqual([5, 4]);
    const p2 = await c.get(`/api/wishlist?limit=2&cursor=${p1.body.meta.nextCursor}`);
    expect(p2.body.data.map((x: { itemId: number }) => x.itemId)).toEqual([3, 2]);
    const p3 = await c.get(`/api/wishlist?limit=2&cursor=${p2.body.meta.nextCursor}`);
    expect(p3.body.data.map((x: { itemId: number }) => x.itemId)).toEqual([1]);
    expect(p3.body.meta.nextCursor).toBeNull();
    expect((await c.get('/api/wishlist?limit=500')).status).toBe(400);
  });

  it('feedback can be cleared', async () => {
    const c = client(ctx);
    await c.signup();
    await c.put('/api/feedback/L1', { data: { key: 'L1', kind: 'like', target: 'look', pieces: [] } });
    await c.del('/api/feedback');
    expect((await c.get('/api/feedback')).body.data).toEqual([]);
  });
});

describe('wardrobe photo upload', () => {
  it('re-encodes to JPEG, strips EXIF, stores under a random name and serves it only to the owner', async () => {
    const c = client(ctx);
    const u = await c.signup();
    await c.put('/api/wardrobe/w1', { data: piece('w1') });
    const input = await photoWithExif('png');
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const r = await c.req('PUT', '/api/wardrobe/w1/photo', undefined, multipart('photo', '../../etc/passwd.png', 'image/png', input));
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ hasPhoto: true, photoUrl: expect.stringMatching(/^\/api\/wardrobe\/w1\/photo\?v=/) });
    const files = await readdir(`${ctx.uploadDir}/${u.id}`);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^[0-9a-f-]{36}\.jpg$/);
    const served = await c.get('/api/wardrobe/w1/photo');
    expect(served.headers['content-type']).toBe('image/jpeg');
    const meta = await sharp(served.raw).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.exif).toBeUndefined();
    expect(meta.width).toBe(1024); // shrunk
    expect(served.raw.includes(Buffer.from('SECRET-OWNER'))).toBe(false);

    await c.req('PUT', '/api/wardrobe/w1/photo', undefined, multipart('photo', 'b.jpg', 'image/jpeg', await photoWithExif()));
    expect(await readdir(`${ctx.uploadDir}/${u.id}`)).toHaveLength(1); // the replaced photo is deleted
    await c.del('/api/wardrobe/w1');
    expect(await readdir(`${ctx.uploadDir}/${u.id}`)).toHaveLength(0);
  });

  it('rejects files that are not images, whatever they claim to be', async () => {
    const c = client(ctx);
    await c.signup();
    await c.put('/api/wardrobe/w1', { data: piece('w1') });
    const html = Buffer.from('<html><script>alert(1)</script></html>');
    const r = await c.req('PUT', '/api/wardrobe/w1/photo', undefined, multipart('photo', 'x.jpg', 'image/jpeg', html));
    expect(r.status).toBe(415);
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).gif().toBuffer();
    expect((await c.req('PUT', '/api/wardrobe/w1/photo', undefined, multipart('photo', 'x.gif', 'image/gif', gif))).status).toBe(415);
    const cut = (await photoWithExif()).subarray(0, 2000); // a real header, then the file stops
    expect((await c.req('PUT', '/api/wardrobe/w1/photo', undefined, multipart('photo', 'cut.jpg', 'image/jpeg', cut))).status).toBe(415);
  });

  it('rejects files over the size cap', async () => {
    const c = client(ctx);
    await c.signup();
    await c.put('/api/wardrobe/w1', { data: piece('w1') });
    const big = await sharp({ create: { width: 3000, height: 3000, channels: 3, background: '#123456' } }).png({ compressionLevel: 0 }).toBuffer();
    expect(big.length).toBeGreaterThan(1024 * 1024);
    const r = await c.req('PUT', '/api/wardrobe/w1/photo', undefined, multipart('photo', 'big.png', 'image/png', big));
    expect(r.status).toBe(413);
    expect(r.body.error.code).toBe('too_large');
  });
});

describe('account deletion', () => {
  it('needs the password, then removes every document, photo, session and token', async () => {
    const c = client(ctx);
    const u = await c.signup();
    const other = client(ctx);
    await other.post('/api/auth/login', { email: u.email, password: u.password });
    await c.put('/api/profile', { profile });
    await c.put('/api/saved-looks/k1', { data: { key: 'k1', at: new Date().toISOString(), look: { name: 'L', description: '', items: [] } } });
    await c.put('/api/feedback/L1', { data: { key: 'L1', kind: 'like', target: 'look', pieces: [] } });
    await c.put('/api/wishlist/3', { data: { itemId: 3, at: new Date().toISOString() } });
    await c.put('/api/wardrobe/w1', { data: piece('w1') });
    await c.req('PUT', '/api/wardrobe/w1/photo', undefined, multipart('photo', 'a.jpg', 'image/jpeg', await photoWithExif()));
    await c.post('/api/sync/push', { changes: [{ key: 'k-123456789', kind: 'wishlist', ref: '4', op: 'put', data: { itemId: 4, at: new Date().toISOString() }, at: Date.now() }] });
    await c.post('/api/auth/password/forgot', { email: u.email });
    await ctx.deps.mongo.history.insertOne({ uid: u.id, kind: 'chat', model: 'm', ok: true, pieces: [], at: new Date() });
    const keeper = client(ctx);
    const kept = await keeper.signup();
    await keeper.put('/api/wishlist/9', { data: { itemId: 9, at: new Date().toISOString() } });

    expect((await c.del('/api/account', { password: 'wrong one' })).status).toBe(403);
    expect((await c.del('/api/account', { password: u.password })).status).toBe(200);
    for (let i = 0; i < 8; i++) expect((await keeper.del('/api/account', { password: 'a guess' })).status).toBe(403);
    expect((await keeper.del('/api/account', { password: 'a guess' })).status).toBe(429); // 10 tries per 15 minutes

    const m = ctx.deps.mongo;
    expect(await m.users.countDocuments({ _id: u.id })).toBe(0);
    for (const kind of ['profile', 'saved', 'feedback', 'wishlist', 'wardrobe'] as const) expect(await m.items(kind).countDocuments({ uid: u.id }), kind).toBe(0);
    expect(await m.syncKeys.countDocuments({ uid: u.id })).toBe(0);
    expect(await m.history.countDocuments({ uid: u.id })).toBe(0);
    expect(await m.audit.countDocuments({ uid: u.id })).toBe(0);
    expect(await m.audit.countDocuments({ event: 'account.deleted', uid: { $exists: false } })).toBe(1);
    expect(await readdir(`${ctx.uploadDir}/${u.id}`)).toHaveLength(0);
    const redisKeys = (await ctx.deps.redis.keys('*')).filter(k => !k.startsWith('rl:'));
    const left = await Promise.all(redisKeys.map(async k => [k, (await ctx.deps.redis.type(k)) === 'string' ? await ctx.deps.redis.get(k) : (await ctx.deps.redis.smembers(k)).join(',')]));
    expect(left.filter(([k, v]) => k!.includes(u.id) || v!.includes(u.id))).toEqual([]);
    expect((await other.get('/api/auth/me')).status).toBe(401);
    expect((await keeper.get('/api/wishlist')).body.data).toHaveLength(1); // nobody else's data is touched
    expect(kept.id).not.toBe(u.id);
  });
});
