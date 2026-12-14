// V2.4 sync groundwork: schema 6 (the outbox), a queued change for every user change, and a drain through a mock server.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: k => void store.delete(k),
  clear: () => store.clear(), key: () => null, length: 0 } as Storage;

const dbs = await import('../services/dbService');
const { drain, setTransport, syncConfigured } = await import('../services/sync');
type Entry = import('../services/dbService').OutboxEntry;

beforeEach(async () => {
  await dbs.db.delete();
  await dbs.db.open();
  store.clear();
  setTransport(null);
});

const look = (n: number) => ({ name: `Look ${n}`, description: 'A look.', imagePrompt: '', imageUrl: '',
  items: [{ name: `Piece ${n}`, description: '', purchaseUrl: '', image: `/catalog/${n}.jpg` }] }) as never;
const queued = async (uid?: string) => (await dbs.listOutbox(uid)).map(e => `${e.kind}:${e.op}:${e.ref}`);

describe('schema version 6', () => {
  it('adds the outbox and keeps every version 5 row, queueing nothing from before', async () => {
    dbs.db.close();
    await Dexie.delete('fashion-fusion');
    const old = new Dexie('fashion-fusion');
    old.version(1).stores({ accounts: 'usernameKey, uid', profiles: 'uid, username', predictions: 'itemId, uid', corrections: '++id, uid, itemId' });
    old.version(2).stores({ accounts: 'usernameKey, uid, &email' });
    old.version(3).stores({ saved: '++id, uid, &[uid+key]', recent: '++id, uid, [uid+key]' });
    old.version(4).stores({ feedback: '++id, uid, [uid+key]' });
    old.version(5).stores({ wardrobe: 'id, uid', wishlist: '++id, uid, &[uid+itemId]' });
    await old.open();
    const profile = { uid: 'u1', username: 'Asha', styleDNA: null, bodyProfile: { bodyType: '' }, gender: 'Female',
      preferences: dbs.emptyPreferences('womenswear'), onboarding: { done: true } };
    await old.table('accounts').add({ usernameKey: 'asha', uid: 'u1', email: 'asha@example.com', salt: 's', hash: 'h' });
    await old.table('profiles').add(profile);
    await old.table('wardrobe').add({ id: 'w1', uid: 'u1', added: 1, name: 'Blue Shirt', category: 'Tops', color: 'Blue', photo: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }) });
    await old.table('wishlist').add({ uid: 'u1', itemId: 7, at: '2026-01-01T00:00:00.000Z' });
    await old.table('saved').add({ uid: 'u1', key: 'k', look: look(1), at: '2026-01-01T00:00:00.000Z' });
    await old.table('feedback').add({ uid: 'u1', key: 'k', kind: 'like', target: 'look', pieces: [], at: '2026-01-01T00:00:00.000Z' });
    old.close();

    await dbs.db.open();
    expect(dbs.db.verno).toBe(6);
    expect(await dbs.db.profiles.get('u1')).toEqual(profile);
    expect((await dbs.getUserProfile('u1'))!.wardrobe.map(w => w.name)).toEqual(['Blue Shirt']);
    expect(await dbs.listWishlist('u1')).toHaveLength(1);
    expect(await dbs.listSaved('u1')).toHaveLength(1);
    expect(await dbs.listFeedback('u1')).toHaveLength(1);
    expect(await dbs.db.outbox.count()).toBe(0);
  });
});

describe('every change is queued', () => {
  it('profile, saved, feedback, wishlist and wardrobe add, edit and delete', async () => {
    const p = await dbs.continueAsGuest();
    expect(await queued()).toEqual([]); // opening the guest profile is not a change you made
    await dbs.saveUserProfile({ ...p, bodyProfile: { bodyType: 'Pear' } });
    await dbs.saveLook(p.uid, look(1));
    await dbs.unsaveLook(p.uid, dbs.lookKey(look(1)));
    await dbs.setFeedback(p.uid, { kind: 'like', target: 'look', key: 'L1', pieces: [] });
    await dbs.addToWishlist(p.uid, 42);
    await dbs.removeFromWishlist(p.uid, 42);
    const w = await dbs.addWardrobeItem(p.uid, { name: 'Red Top', category: 'Tops', color: 'Red' }, new Blob(['x'], { type: 'image/jpeg' }));
    const w2 = await dbs.addWardrobeItem(p.uid, { name: 'Black Jeans', category: 'Bottoms', color: 'Black' });
    await dbs.updateWardrobeItem(w2.id, { color: 'Navy Blue' });
    await dbs.deleteWardrobeItems([w.id]);
    expect(await queued(p.uid)).toEqual(['profile:put:guest', 'saved:delete:/catalog/1.jpg', 'feedback:put:L1', 'wishlist:delete:42',
      'wardrobe:put:' + w2.id, 'wardrobe:delete:' + w.id]);
    const entries = await dbs.listOutbox(p.uid);
    expect(new Set(entries.map(e => e.key)).size).toBe(entries.length); // a unique idempotency key each
    expect(entries.every(e => typeof e.at === 'number' && e.attempts === 0)).toBe(true);
    const shirt = entries.find(e => e.ref === w2.id)!.data as Record<string, unknown>;
    expect(shirt).toMatchObject({ color: 'Navy Blue', hasPhoto: false });
    expect(JSON.stringify(entries)).not.toContain('Blob'); // photos are not copied into the queue
  });

  it('keeps changes in the order they were made, with rising timestamps', async () => {
    for (const id of [3, 1, 2]) await dbs.addToWishlist('u', id);
    const e = await dbs.listOutbox('u');
    expect(e.map(x => x.ref)).toEqual(['3', '1', '2']);
    expect(e[0].at < e[1].at && e[1].at < e[2].at).toBe(true);
  });

  it('keeps one pending change per thing: the latest', async () => {
    await dbs.setFeedback('u', { kind: 'like', target: 'look', key: 'L1', pieces: [] });
    await dbs.addToWishlist('u', 1);
    await dbs.setFeedback('u', { kind: 'dislike', target: 'look', key: 'L1', pieces: [] });
    await dbs.setFeedback('u', { kind: 'hide', target: 'look', key: 'L1', pieces: [] });
    expect(await queued('u')).toEqual(['wishlist:put:1', 'feedback:put:L1', 'feedback:put:hide:L1']);
    expect((await dbs.listOutbox('u'))[1].data).toMatchObject({ kind: 'dislike' });
    await dbs.clearFeedback('u');
    expect(await queued('u')).toEqual(['wishlist:put:1', 'feedback:clear:*']);
  });

  it('a no-op (saving a look twice, removing what is not there) queues nothing new', async () => {
    await dbs.saveLook('u', look(1));
    await dbs.saveLook('u', look(1));
    await dbs.removeFromWishlist('u', 9);
    await dbs.unsaveLook('u', 'nothing');
    expect(await queued('u')).toEqual(['saved:put:/catalog/1.jpg']);
  });

  it('deleting an account drops its pending changes, not anyone else\'s', async () => {
    await dbs.addToWishlist('a', 1);
    await dbs.addToWishlist('b', 2);
    await dbs.deleteAccount('a');
    expect(await queued()).toEqual(['wishlist:put:2']);
  });
});

/** A server that keeps the newest copy of each thing and answers like the V2.5 API will. */
function mockServer({ failFirst = 0, serverAt = {} as Record<string, number> } = {}) {
  const seen: string[] = [];
  const keys = new Set<string>();
  let failures = failFirst;
  return {
    seen,
    transport: {
      async send(c: Entry, { force }: { force: boolean }) {
        if (failures-- > 0) throw new Error('offline');
        seen.push(`${c.kind}:${c.ref}${force ? ':force' : ''}`);
        if (keys.has(c.key)) return { ok: true as const }; // a resend is recognised by its idempotency key
        const theirs = serverAt[`${c.kind}:${c.ref}`];
        if (theirs !== undefined && !force) return { conflict: { at: theirs } };
        keys.add(c.key);
        return { ok: true as const };
      },
    },
  };
}
const noSleep = { sleep: async () => {} };

describe('drain', () => {
  it('without a server nothing is sent and everything stays on this device', async () => {
    await dbs.addToWishlist('u', 1);
    expect(syncConfigured()).toBe(false);
    expect(await drain()).toEqual({ sent: 0, superseded: [], pending: 1 });
    expect(await dbs.db.outbox.count()).toBe(1);
  });

  it('sends oldest first and empties the queue', async () => {
    for (const id of [3, 1, 2]) await dbs.addToWishlist('u', id);
    const s = mockServer();
    expect(await drain({ transport: s.transport, ...noSleep })).toEqual({ sent: 3, superseded: [], pending: 0 });
    expect(s.seen).toEqual(['wishlist:3', 'wishlist:1', 'wishlist:2']);
  });

  it('retries with doubling waits, then succeeds', async () => {
    await dbs.addToWishlist('u', 1);
    const waits: number[] = [];
    const s = mockServer({ failFirst: 2 });
    const r = await drain({ transport: s.transport, baseDelay: 100, sleep: async ms => { waits.push(ms); } });
    expect(waits).toEqual([100, 200]);
    expect(r).toEqual({ sent: 1, superseded: [], pending: 0 });
  });

  it('gives up after its retries, keeps the change and everything behind it, and counts the attempts', async () => {
    await dbs.addToWishlist('u', 1);
    await dbs.addToWishlist('u', 2);
    const s = mockServer({ failFirst: 99 });
    expect(await drain({ transport: s.transport, retries: 2, ...noSleep })).toEqual({ sent: 0, superseded: [], pending: 2 });
    const [first, second] = await dbs.listOutbox('u');
    expect(first.attempts).toBe(3);
    expect(second.attempts).toBe(0); // never overtook the stuck change
    setTransport(mockServer().transport);
    expect(syncConfigured()).toBe(true);
    expect((await drain(noSleep)).sent).toBe(2); // the next drain picks up where it stopped
  });

  it('conflicts: last write wins by timestamp', async () => {
    await dbs.addToWishlist('u', 1); // older than the server's copy below
    await dbs.addToWishlist('u', 2); // newer than the server's copy below
    const [a, b] = await dbs.listOutbox('u');
    const s = mockServer({ serverAt: { 'wishlist:1': a.at + 10_000, 'wishlist:2': b.at - 10_000 } });
    const r = await drain({ transport: s.transport, ...noSleep });
    expect(r.sent).toBe(1);
    expect(r.superseded.map(e => e.ref)).toEqual(['1']); // the server's newer copy stays; ours is dropped
    expect(s.seen).toEqual(['wishlist:1', 'wishlist:2', 'wishlist:2:force']); // ours is newer, so it overwrites
    expect(r.pending).toBe(0);
  });

  it('a resend after a lost reply is harmless: same idempotency key', async () => {
    await dbs.addToWishlist('u', 1);
    const s = mockServer();
    const [c] = await dbs.listOutbox('u');
    await s.transport.send(c, { force: false }); // reached the server, but the reply was lost and the change stayed queued
    expect(await drain({ transport: s.transport, ...noSleep })).toEqual({ sent: 1, superseded: [], pending: 0 });
  });
});
