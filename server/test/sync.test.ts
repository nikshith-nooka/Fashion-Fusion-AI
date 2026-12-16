import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { client, multipart, profile, setupApp } from './helpers.js';

const ctx = setupApp();
const key = () => randomUUID();
const wish = (id: number, at: number, extra = {}) => ({ key: key(), kind: 'wishlist', ref: String(id), op: 'put', data: { itemId: id, at: new Date(at).toISOString() }, at, ...extra });

describe('push', () => {
  it('applies a batch in order and answers per change', async () => {
    const c = client(ctx);
    await c.signup();
    const r = await c.post('/api/sync/push', { changes: [wish(1, 1000), wish(2, 2000), { key: key(), kind: 'wishlist', ref: '1', op: 'delete', at: 3000 }] });
    expect(r.status).toBe(200);
    expect(r.body.data.results.map((x: { status: string }) => x.status)).toEqual(['ok', 'ok', 'ok']);
    expect((await c.get('/api/wishlist')).body.data.map((x: { itemId: number }) => x.itemId)).toEqual([2]);
  });

  it('is idempotent: a resend with the same key changes nothing', async () => {
    const c = client(ctx);
    await c.signup();
    const ch = wish(1, 1000);
    await c.post('/api/sync/push', { changes: [ch] });
    await c.post('/api/sync/push', { changes: [{ key: key(), kind: 'wishlist', ref: '1', op: 'delete', at: 2000 }] });
    const again = await c.post('/api/sync/push', { changes: [ch] });
    expect(again.body.data.results[0].status).toBe('duplicate');
    expect((await c.get('/api/wishlist')).body.data).toEqual([]); // the old put was not re-applied over the delete
    expect(await ctx.deps.mongo.syncKeys.countDocuments({ key: ch.key })).toBe(1);
  });

  it('last write wins: an older change gets a conflict with the server time; force overwrites', async () => {
    const c = client(ctx);
    await c.signup();
    await c.post('/api/sync/push', { changes: [wish(1, 5000)] });
    const old = wish(1, 4000);
    const r = await c.post('/api/sync/push', { changes: [old] });
    expect(r.body.data.results[0]).toEqual({ key: old.key, status: 'conflict', at: 5000 });
    const newer = await c.post('/api/sync/push', { changes: [wish(1, 6000)] });
    expect(newer.body.data.results[0].status).toBe('ok');
    const forced = await c.post('/api/sync/push', { changes: [{ ...old, force: true }] }); // same key as the conflict: not swallowed
    expect(forced.body.data.results[0].status).toBe('ok');
    expect((await c.get('/api/wishlist')).body.data[0].at).toBe(4000);
  });

  it('a feedback clear wins over older likes, not newer ones', async () => {
    const c = client(ctx);
    await c.signup();
    const like = (k: string, at: number) => ({ key: key(), kind: 'feedback', ref: k, op: 'put', data: { key: k, kind: 'like', target: 'look', pieces: [] }, at });
    await c.post('/api/sync/push', { changes: [like('old', 1000), like('new', 3000)] });
    await c.post('/api/sync/push', { changes: [{ key: key(), kind: 'feedback', ref: '*', op: 'clear', at: 2000 }] });
    expect((await c.get('/api/feedback')).body.data.map((f: { key: string }) => f.key)).toEqual(['new']);
    const late = await c.post('/api/sync/push', { changes: [like('older', 1500)] }); // made before the clear, arrived after
    expect(late.body.data.results[0]).toMatchObject({ status: 'conflict', at: 2000 });
  });

  it('rejects invalid changes one by one and a profile for someone else', async () => {
    const c = client(ctx);
    const u = await c.signup();
    const r = await c.post('/api/sync/push', { changes: [
      { key: key(), kind: 'wishlist', ref: '1', op: 'put', data: { itemId: 'seven' }, at: 1 },
      { key: key(), kind: 'profile', ref: 'someone-else', op: 'put', data: profile, at: 1 },
      { key: key(), kind: 'profile', ref: u.id, op: 'put', data: { ...profile, uid: 'spoofed' }, at: 1 },
    ] });
    expect(r.body.data.results.map((x: { status: string }) => x.status)).toEqual(['invalid', 'invalid', 'ok']);
    expect((await c.get('/api/profile')).body.data.uid).toBe(u.id);
    expect((await c.post('/api/sync/push', { changes: [] })).status).toBe(400);
  });

  it('says whether the server has a photo for a wardrobe piece', async () => {
    const c = client(ctx);
    await c.signup();
    const r = await c.post('/api/sync/push', { changes: [{ key: key(), kind: 'wardrobe', ref: 'w1', op: 'put', at: 1,
      data: { id: 'w1', name: 'Red Top', category: 'Tops', color: 'Red', added: 1, hasPhoto: true } }] });
    expect(r.body.data.results[0]).toMatchObject({ status: 'ok', hasPhoto: false });
  });

  it('a resend still says the photo is missing, and a photo uploaded later reaches devices that already pulled the piece', async () => {
    const c = client(ctx);
    await c.signup();
    const change = { key: key(), kind: 'wardrobe', ref: 'w1', op: 'put', at: 1, data: { id: 'w1', name: 'Red Top', category: 'Tops', color: 'Red', added: 1, hasPhoto: true } };
    await c.post('/api/sync/push', { changes: [change] }); // then the photo upload fails and the app sends the change again
    expect((await c.post('/api/sync/push', { changes: [change] })).body.data.results[0]).toEqual({ key: change.key, status: 'duplicate', hasPhoto: false });
    const { cursor } = (await c.get('/api/sync/pull?since=0')).body.data; // another device catches up before the photo arrives
    const jpeg = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#f00' } }).jpeg().toBuffer();
    expect((await c.req('PUT', '/api/wardrobe/w1/photo', undefined, multipart('photo', 'p.jpg', 'image/jpeg', jpeg))).status).toBe(200);
    expect((await c.get(`/api/sync/pull?since=${cursor}`)).body.data.changes).toMatchObject([{ ref: 'w1', data: { hasPhoto: true } }]);
    expect((await c.post('/api/sync/push', { changes: [change] })).body.data.results[0]).toMatchObject({ status: 'duplicate', hasPhoto: true });
  });
});

describe('pull', () => {
  it('returns changes after a cursor, oldest first, including deletes, paged', async () => {
    const a = client(ctx);
    const u = await a.signup();
    await a.post('/api/sync/push', { changes: [wish(1, 1), wish(2, 2), wish(3, 3), { key: key(), kind: 'wishlist', ref: '2', op: 'delete', at: 4 },
      { key: key(), kind: 'profile', ref: u.id, op: 'put', data: profile, at: 5 }] });
    const b = client(ctx); // a second device
    await b.post('/api/auth/login', { email: u.email, password: u.password });
    const p1 = await b.get('/api/sync/pull?since=0&limit=2');
    expect(p1.body.data.changes.map((c: { ref: string; op: string }) => `${c.op}:${c.ref}`)).toEqual(['put:1', 'put:3']);
    expect(p1.body.data.hasMore).toBe(true);
    const p2 = await b.get(`/api/sync/pull?since=${p1.body.data.cursor}`);
    expect(p2.body.data.changes.map((c: { kind: string; op: string; ref: string }) => `${c.kind}:${c.op}:${c.ref}`)).toEqual(['wishlist:delete:2', `profile:put:${u.id}`]);
    expect(p2.body.data.hasMore).toBe(false);
    const p3 = await b.get(`/api/sync/pull?since=${p2.body.data.cursor}`);
    expect(p3.body.data).toMatchObject({ changes: [], cursor: p2.body.data.cursor, hasMore: false });
    await a.post('/api/sync/push', { changes: [wish(9, 9)] });
    expect((await b.get(`/api/sync/pull?since=${p2.body.data.cursor}`)).body.data.changes.map((c: { ref: string }) => c.ref)).toEqual(['9']);
  });

  it('REST writes show up in pulls too, and feedback clears come through as clear', async () => {
    const c = client(ctx);
    await c.signup();
    await c.put('/api/feedback/L1', { data: { key: 'L1', kind: 'like', target: 'look', pieces: [] } });
    await c.del('/api/feedback');
    const ch = (await c.get('/api/sync/pull?since=0')).body.data.changes;
    expect(ch.map((x: { op: string; ref: string }) => `${x.op}:${x.ref}`)).toEqual(['clear:*']);
  });
});
