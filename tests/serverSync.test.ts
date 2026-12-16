// V2.5 client side of sync: the API transport, pulls from other devices, and the first sign-in that moves a guest or device
// account's data to a server account once. The server is a small fake behind fetch that answers like server/src/sync.ts.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: k => void store.delete(k),
  clear: () => store.clear(), key: () => null, length: 0 } as Storage;
Object.assign(globalThis, { location: { origin: 'http://localhost' }, addEventListener: () => {}, removeEventListener: () => {} });

const dbs = await import('../services/dbService');
const { apiTransport, pull, openServerAccount, stopSync } = await import('../services/serverSync');
const { drain } = await import('../services/sync');

interface Doc { kind: string; ref: string; data?: Record<string, unknown>; at: number; seq: number; deleted: boolean; photo?: string }

/** A fake API: push (idempotent, last write wins), pull by cursor, wardrobe photos. */
function fakeServer() {
  const docs = new Map<string, Doc>();
  const keys = new Set<string>();
  const photos = new Map<string, Blob>();
  const calls: string[] = [];
  const failPhotos = { left: 0 }; // how many photo uploads fail first
  let seq = 0;
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(status < 400 ? { ok: true, data } : { ok: false, error: data }), { status, headers: { 'content-type': 'application/json' } });
  globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost');
    const method = init.method ?? 'GET';
    calls.push(`${method} ${url.pathname}`);
    if (url.pathname === '/api/auth/csrf') return json({ csrfToken: 'tok' });
    if (method !== 'GET' && (init.headers as Record<string, string>)['x-csrf-token'] !== 'tok') return json({ code: 'csrf', message: 'csrf' }, 403);
    if (url.pathname === '/api/sync/push') {
      const { changes } = JSON.parse(String(init.body));
      return json({ results: changes.map((c: Doc & { key: string; op: string; force: boolean }) => {
        const id = `${c.kind}:${c.ref}`;
        if (keys.has(c.key)) return { key: c.key, status: 'duplicate', ...(c.kind === 'wardrobe' ? { hasPhoto: !!docs.get(id)?.photo } : {}) };
        const theirs = docs.get(id);
        if (theirs && theirs.at > c.at && !c.force) return { key: c.key, status: 'conflict', at: theirs.at };
        keys.add(c.key);
        docs.set(id, { kind: c.kind, ref: c.ref, data: c.data, at: c.at, seq: ++seq, deleted: c.op === 'delete', photo: theirs?.photo });
        return { key: c.key, status: 'ok', ...(c.kind === 'wardrobe' ? { hasPhoto: !!theirs?.photo } : {}) };
      }) });
    }
    if (url.pathname === '/api/sync/pull') {
      const since = Number(url.searchParams.get('since'));
      const changes = [...docs.values()].filter(d => d.seq > since).sort((a, b) => a.seq - b.seq).map(d => ({ kind: d.kind, ref: d.ref, at: d.at, seq: d.seq,
        op: d.kind === 'feedback' && d.ref === '*' ? 'clear' : d.deleted ? 'delete' : 'put',
        ...(d.deleted ? {} : { data: d.kind === 'wardrobe' ? { ...d.data, hasPhoto: !!d.photo, photoUrl: d.photo ? `/api/wardrobe/${d.ref}/photo?v=${d.photo}` : null } : d.data }) }));
      return json({ changes, cursor: changes.at(-1)?.seq ?? since, hasMore: false });
    }
    const photo = /^\/api\/wardrobe\/([^/]+)\/photo$/.exec(url.pathname);
    if (photo && method === 'PUT') {
      if (failPhotos.left-- > 0) return json({ code: 'internal', message: 'no' }, 500);
      const file = (init.body as FormData).get('photo') as Blob;
      const v = `v${++seq}`;
      photos.set(photo[1], file);
      docs.get(`wardrobe:${photo[1]}`)!.photo = v;
      return json({ photoUrl: `/api/wardrobe/${photo[1]}/photo?v=${v}` });
    }
    if (photo) return new Response(photos.get(photo[1]) ?? null, { status: photos.has(photo[1]) ? 200 : 404 });
    return json({ code: 'not_found', message: 'no' }, 404);
  }) as typeof fetch;
  /** Another device writes directly on the server; no data means a delete. */
  const remoteWrite = (kind: string, ref: string, data: Record<string, unknown> | undefined, at: number, photoBlob?: Blob) => {
    const v = photoBlob ? `v${++seq}` : undefined;
    if (photoBlob) photos.set(ref, photoBlob);
    docs.set(`${kind}:${ref}`, { kind, ref, data, at, seq: ++seq, deleted: !data, photo: v });
  };
  return { docs, calls, failPhotos, remoteWrite };
}

const look = (n: number) => ({ name: `Look ${n}`, description: 'A look.', imagePrompt: '', imageUrl: '',
  items: [{ name: `Piece ${n}`, description: '', purchaseUrl: '', image: `/catalog/${n}.jpg` }] }) as never;
const noSleep = { sleep: async () => {} };
const user = { id: '8a2f6c1e-0000-4000-8000-000000000001', email: 'asha@example.com', username: 'Asha', emailVerified: false };

beforeEach(async () => {
  stopSync();
  await dbs.db.delete();
  await dbs.db.open();
  store.clear();
});

describe('API transport', () => {
  it('pushes with the idempotency key; a conflict carries the server time; force overwrites', async () => {
    const s = fakeServer();
    await dbs.addToWishlist(user.id, 1);
    const [c] = await dbs.listOutbox(user.id);
    expect(await apiTransport.send(c, { force: false })).toEqual({ ok: true });
    expect(s.docs.get('wishlist:1')!.at).toBe(c.at);
    expect(await apiTransport.send(c, { force: false })).toEqual({ ok: true }); // a resend is a duplicate, still fine
    s.remoteWrite('wishlist', '2', { itemId: 2 }, Date.now() + 60_000);
    await dbs.addToWishlist(user.id, 2);
    const older = (await dbs.listOutbox(user.id)).find(e => e.ref === '2')!;
    expect(await apiTransport.send(older, { force: false })).toEqual({ conflict: { at: s.docs.get('wishlist:2')!.at } });
    expect(await apiTransport.send(older, { force: true })).toEqual({ ok: true });
  });

  it('drains only the signed-in account, and uploads a wardrobe photo the server lacks', async () => {
    const s = fakeServer();
    const w = await dbs.addWardrobeItem(user.id, { name: 'Red Top', category: 'Tops', color: 'Red' }, new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' }));
    await dbs.addToWishlist('someone-else', 5);
    const r = await drain({ transport: apiTransport, uid: user.id, ...noSleep });
    expect(r).toEqual({ sent: 1, superseded: [], pending: 0 });
    expect(s.calls).toContain(`PUT /api/wardrobe/${w.id}/photo`);
    expect((await dbs.db.wardrobe.get(w.id))!.photoV).toBe(s.docs.get(`wardrobe:${w.id}`)!.photo);
    expect(await dbs.db.outbox.count()).toBe(1); // the other account's change was not sent
  });

  it('a photo upload that fails is tried again, and the photo stays on this device', async () => {
    const s = fakeServer();
    s.failPhotos.left = 1;
    const w = await dbs.addWardrobeItem(user.id, { name: 'Red Top', category: 'Tops', color: 'Red' }, new Blob(['jpeg'], { type: 'image/jpeg' }));
    expect((await drain({ transport: apiTransport, uid: user.id, ...noSleep })).pending).toBe(0);
    expect(s.docs.get(`wardrobe:${w.id}`)!.photo).toBeTruthy();
    await pull(user.id);
    expect((await dbs.db.wardrobe.get(w.id))!.photo).toBeTruthy();
  });

  it('an edit from another device before our photo is uploaded does not remove the photo', async () => {
    const s = fakeServer();
    const w = await dbs.addWardrobeItem(user.id, { name: 'Red Top', category: 'Tops', color: 'Red' }, new Blob(['jpeg'], { type: 'image/jpeg' }));
    s.remoteWrite('wardrobe', w.id, { id: w.id, name: 'Scarlet Top', category: 'Tops', color: 'Red', added: 1 }, Date.now() + 60_000);
    await pull(user.id);
    const row = (await dbs.db.wardrobe.get(w.id))!;
    expect(row.name).toBe('Scarlet Top');
    expect(row.photo).toBeTruthy();
  });
});

describe('pull', () => {
  it('applies other devices\' changes without queueing them, fetches photos, and remembers the cursor', async () => {
    const s = fakeServer();
    await dbs.startServerSession(user);
    const t = Date.now();
    s.remoteWrite('profile', user.id, { ...(await dbs.getUserProfile(user.id))!, wardrobe: undefined, bodyProfile: { bodyType: 'Pear' } }, t);
    s.remoteWrite('saved', 'k1', { key: 'k1', look: look(1), at: new Date(t).toISOString() }, t);
    s.remoteWrite('wishlist', '7', { itemId: 7, at: new Date(t).toISOString() }, t);
    s.remoteWrite('feedback', 'L1', { key: 'L1', kind: 'like', target: 'look', pieces: [] }, t);
    s.remoteWrite('wardrobe', 'w9', { id: 'w9', name: 'Navy Coat', category: 'Outerwear', color: 'Navy Blue', added: 5, hasPhoto: true }, t, new Blob(['jpeg'], { type: 'image/jpeg' }));
    expect(await pull(user.id)).toBe(5);
    expect((await dbs.getUserProfile(user.id))!.bodyProfile.bodyType).toBe('Pear');
    expect((await dbs.listSaved(user.id)).map(x => x.key)).toEqual(['k1']);
    expect((await dbs.listWishlist(user.id)).map(x => x.itemId)).toEqual([7]);
    expect((await dbs.listFeedback(user.id)).map(x => x.kind)).toEqual(['like']);
    const coat = await dbs.db.wardrobe.get('w9');
    expect(coat).toMatchObject({ uid: user.id, name: 'Navy Coat', photoV: expect.any(String) });
    expect(await coat!.photo!.text()).toBe('jpeg');
    expect(await dbs.db.outbox.count()).toBe(0);
    expect(store.get(`fashion-fusion.cursor:${user.id}`)).toBeTruthy();

    s.remoteWrite('wishlist', '7', undefined, t + 1); // removed on another device
    s.remoteWrite('feedback', '*', undefined, t + 2); // likes cleared on another device
    const photoCalls = s.calls.filter(c => c.startsWith('GET /api/wardrobe')).length;
    expect(await pull(user.id)).toBe(2);
    expect(await dbs.listWishlist(user.id)).toEqual([]);
    expect(await dbs.listFeedback(user.id)).toEqual([]);
    expect(s.calls.filter(c => c.startsWith('GET /api/wardrobe')).length).toBe(photoCalls); // the photo is not fetched again
  });

  it('a newer change of ours still waiting to be sent wins over the pulled one', async () => {
    const s = fakeServer();
    s.remoteWrite('wishlist', '3', undefined, 1); // an old removal from another device
    await dbs.addToWishlist(user.id, 3); // ours, newer, not sent yet
    await pull(user.id);
    expect((await dbs.listWishlist(user.id)).map(x => x.itemId)).toEqual([3]);
  });
});

describe('first sign-in to a server account', () => {
  it('moves guest data once, without duplicates, and uploads it', async () => {
    const s = fakeServer();
    const g = await dbs.continueAsGuest();
    await dbs.saveUserProfile({ ...g, onboarding: { done: true }, bodyProfile: { bodyType: 'Apple' } });
    await dbs.saveLook(g.uid, look(1));
    await dbs.saveLook(g.uid, look(2));
    await dbs.addToWishlist(g.uid, 11);
    await dbs.setFeedback(g.uid, { kind: 'like', target: 'look', key: 'L1', pieces: [] });
    await dbs.db.wardrobe.add({ id: '1', uid: g.uid, added: 1, name: 'Old Shirt', category: 'Tops', color: 'White' }); // a pre-UUID id
    await dbs.savePrediction({ itemId: '1', uid: g.uid, features: [1], predicted: { name: 'Shirt', category: 'Tops', color: 'White', type: 'Shirt' } });
    // The server account already has look 1 and wishlist 11 from another device: they must not be doubled.
    s.remoteWrite('saved', dbs.lookKey(look(1)), { key: dbs.lookKey(look(1)), look: look(1), at: new Date().toISOString() }, 1);
    s.remoteWrite('wishlist', '11', { itemId: 11, at: new Date().toISOString() }, 1);

    await openServerAccount(user, g.uid);
    stopSync();
    expect(dbs.accountKind(user.id)).toBe('server');
    expect(await dbs.db.profiles.get('guest')).toBeUndefined();
    const p = (await dbs.getUserProfile(user.id))!;
    expect(p).toMatchObject({ username: 'Asha', email: 'asha@example.com', bodyProfile: { bodyType: 'Apple' }, onboarding: { done: true } });
    expect((await dbs.listSaved(user.id)).length).toBe(2);
    expect((await dbs.listWishlist(user.id)).length).toBe(1);
    const [shirt] = await dbs.listWardrobe(user.id);
    expect(shirt.id).toMatch(/^[0-9a-f-]{36}$/);
    expect((await dbs.db.predictions.get(shirt.id))!.uid).toBe(user.id);
    // Queued once each: profile, the look the server lacked, the like, the shirt. Not the ones already there.
    expect((await dbs.listOutbox(user.id)).map(e => `${e.kind}:${e.ref}`).sort()).toEqual(
      ['feedback:L1', `profile:${user.id}`, `saved:${dbs.lookKey(look(2))}`, `wardrobe:${shirt.id}`].sort());
    expect(await dbs.listOutbox('guest')).toEqual([]);
    expect((await drain({ transport: apiTransport, uid: user.id, ...noSleep })).pending).toBe(0);
    expect([...s.docs.keys()].filter(k => k.startsWith('saved:'))).toHaveLength(2);
  });

  it('a profile already on the server wins; the device account and its password are removed', async () => {
    const s = fakeServer();
    const local = await dbs.createUser('Ravi', 'secret1', 'ravi@example.com');
    await dbs.saveUserProfile({ ...local, bodyProfile: { bodyType: 'Pear' } });
    s.remoteWrite('profile', user.id, { uid: user.id, username: 'Asha', email: user.email, styleDNA: null, bodyProfile: { bodyType: 'Rectangle' }, gender: '',
      preferences: dbs.emptyPreferences(), onboarding: { done: true } }, 1);
    await openServerAccount(user, local.uid);
    stopSync();
    expect((await dbs.getUserProfile(user.id))!.bodyProfile.bodyType).toBe('Rectangle');
    expect(await dbs.db.accounts.count()).toBe(0);
    await expect(dbs.loginUser('ravi@example.com', 'secret1')).rejects.toThrow();
    expect(await dbs.listOutbox(user.id)).toEqual([]);
  });
});
