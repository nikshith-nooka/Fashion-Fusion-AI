import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';

// localStorage stand-in for Node
const store = new Map<string, string>();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: k => void store.delete(k),
  clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; } } as Storage;

const dbs = await import('../services/dbService');

beforeEach(async () => {
  await dbs.db.delete();
  await dbs.db.open();
  store.clear();
});

describe('the guest space', () => {
  it('is made once and reused', async () => {
    const a = await dbs.openGuest();
    const b = await dbs.openGuest();
    expect(a.uid).toBe('guest');
    expect(b.uid).toBe('guest');
    expect(await dbs.db.profiles.count()).toBe(1);
  });
  it('removes the sign-in and sync keys earlier versions left in localStorage', async () => {
    store.set('fashion-fusion.session', 'u1');
    store.set('fashion-fusion.server:u1', 'asha@example.com');
    store.set('fashion-fusion.cursor:u1', '7');
    store.set('theme', 'dark');
    await dbs.openGuest();
    expect([...store.keys()]).toEqual(['theme']);
  });
  it("moves old accounts' FusionBot chats into the guest's, keeping every message", async () => {
    store.set('ff-chat:guest', JSON.stringify([{ role: 'user', content: 'g1' }]));
    store.set('ff-chat:u1', JSON.stringify([{ role: 'user', content: 'a1' }, { role: 'model', content: 'a2' }]));
    store.set('ff-chat:u2', JSON.stringify([{ role: 'user', content: 'b1' }]));
    await dbs.openGuest();
    expect((dbs.guestChat() as { content: string }[]).map(m => m.content)).toEqual(['g1', 'a1', 'a2', 'b1']);
    expect([...store.keys()]).toEqual(['ff-chat:guest']);
  });
});

describe('profiles and corrections', () => {
  it('saves a profile', async () => {
    const p = await dbs.openGuest();
    await dbs.saveUserProfile({ ...p, gender: 'Female' });
    expect((await dbs.getUserProfile(p.uid))?.gender).toBe('Female');
  });
  it('records a correction only when something changed', async () => {
    const predicted = { name: 'Blue Shirt', category: 'Tops' as const, color: 'Blue', type: 'Shirt' };
    await dbs.savePrediction({ itemId: 'i1', uid: 'u', features: [0.1, 0.2], predicted });
    expect(await dbs.recordCorrection('i1', { name: 'Blue Shirt', category: 'Tops', color: 'Blue' })).toBe(false);
    expect(await dbs.recordCorrection('i1', { name: 'Navy Blue Jacket', category: 'Outerwear', color: 'Navy Blue' })).toBe(true);
    expect(await dbs.recordCorrection('i1', { name: 'Navy Blue Blazer', category: 'Outerwear', color: 'Navy Blue' })).toBe(true);
    expect(await dbs.getCorrections('someone-else')).toEqual([]); // another account on this browser sees none of them
    const fixes = await dbs.getCorrections('u');
    expect(fixes).toHaveLength(1); // the latest fix replaces the earlier one
    expect(fixes[0].corrected.name).toBe('Navy Blue Blazer');
    expect(fixes[0].features).toEqual([0.1, 0.2]);
  });
});

// --- V2.1: saved looks, recently viewed, export, delete ---
const look = (n: number, own = false) => ({
  name: `Look ${n}`, description: 'A test look.', imagePrompt: 'Moodboard', imageUrl: 'data:image/jpeg;base64,AAAA',
  items: [{ name: `Piece ${n}`, description: 'A piece.', purchaseUrl: 'https://www.myntra.com/x', image: own ? 'data:image/jpeg;base64,ME' : `/catalog/${n}.jpg` },
    { name: 'Shoes', description: 'Shoes.', purchaseUrl: 'https://www.myntra.com/y', image: '/catalog/shoes.jpg' }],
});

describe('schema version 3', () => {
  it('upgrading from version 2 keeps the profile and its data, and adds empty saved and recent tables', async () => {
    const { default: Dexie } = await import('dexie');
    dbs.db.close();
    await Dexie.delete('fashion-fusion');
    const old = new Dexie('fashion-fusion');
    old.version(1).stores({ accounts: 'usernameKey, uid', profiles: 'uid, username', predictions: 'itemId, uid', corrections: '++id, uid, itemId' });
    old.version(2).stores({ accounts: 'usernameKey, uid, &email' });
    await old.open();
    const prefs = { ...dbs.emptyPreferences('womenswear'), colours: ['Red'] };
    await old.table('accounts').add({ usernameKey: 'asha', uid: 'u1', email: 'asha@example.com', salt: 's', hash: 'h' });
    await old.table('profiles').add({ uid: 'u1', username: 'Asha', email: 'asha@example.com', styleDNA: null, bodyProfile: { bodyType: 'Pear' },
      gender: 'Female', wardrobe: [{ id: 'w1', name: 'Red Top', category: 'Tops', color: 'Red', imageUrl: 'data:x' }], preferences: prefs, onboarding: { done: true } });
    await old.table('predictions').add({ itemId: 'w1', uid: 'u1', features: [1], predicted: { name: 'Top', category: 'Tops', color: 'Red', type: 'Top' } });
    old.close();

    await dbs.db.open();
    expect(dbs.db.verno).toBe(7); // straight to the current schema
    const p = await dbs.getUserProfile('guest'); // the account's data is now the guest's (schema 7)
    expect(p?.preferences.colours).toEqual(['Red']);
    expect(p?.bodyProfile.bodyType).toBe('Pear');
    expect(p?.wardrobe).toHaveLength(1);
    expect(p?.onboarding.done).toBe(true);
    expect(dbs.db.tables.map(t => t.name)).not.toContain('accounts');
    expect(await dbs.db.predictions.count()).toBe(1);
    expect(await dbs.listSaved('guest')).toEqual([]);
    await dbs.saveLook('guest', look(1));
    expect(await dbs.listSaved('guest')).toHaveLength(1);
  });
});

describe('schema version 4', () => {
  it('upgrading from version 3 keeps the profile, saved and recent looks, and adds an empty feedback table', async () => {
    const { default: Dexie } = await import('dexie');
    dbs.db.close();
    await Dexie.delete('fashion-fusion');
    const old = new Dexie('fashion-fusion');
    old.version(1).stores({ accounts: 'usernameKey, uid', profiles: 'uid, username', predictions: 'itemId, uid', corrections: '++id, uid, itemId' });
    old.version(2).stores({ accounts: 'usernameKey, uid, &email' });
    old.version(3).stores({ saved: '++id, uid, &[uid+key]', recent: '++id, uid, [uid+key]' });
    await old.open();
    await old.table('accounts').add({ usernameKey: 'asha', uid: 'u1', email: 'asha@example.com', salt: 's', hash: 'h' });
    await old.table('profiles').add({ uid: 'u1', username: 'Asha', email: 'asha@example.com', styleDNA: null, bodyProfile: { bodyType: '' },
      gender: 'Female', wardrobe: [], preferences: dbs.emptyPreferences('womenswear'), onboarding: { done: true } });
    await old.table('saved').add({ uid: 'u1', key: dbs.lookKey(look(1)), look: look(1), at: '2026-12-01T10:00:00.000Z' });
    await old.table('recent').add({ uid: 'u1', key: dbs.lookKey(look(2)), look: look(2), at: '2026-12-02T10:00:00.000Z' });
    old.close();

    await dbs.db.open();
    expect(dbs.db.verno).toBe(7);
    expect((await dbs.getUserProfile('guest'))?.onboarding.done).toBe(true);
    expect((await dbs.listSaved('guest')).map(s => s.look.name)).toEqual(['Look 1']);
    expect((await dbs.listRecent('guest')).map(s => s.look.name)).toEqual(['Look 2']);
    expect(await dbs.listFeedback('guest')).toEqual([]);
    await dbs.setFeedback('guest', { kind: 'like', target: 'look', key: 'k', pieces: [] });
    expect(await dbs.listFeedback('guest')).toHaveLength(1);
  });
});

describe('feedback', () => {
  const ev = (kind: 'like' | 'dislike' | 'hide' | null, key = 'k1') => ({ kind, target: 'look' as const, key, pieces: [{ image: '/catalog/1.jpg', colour: 'Red', type: 'Top' }] });
  it('like and dislike replace each other, can be taken back, and stay per account', async () => {
    await dbs.setFeedback('u1', ev('like'));
    await dbs.setFeedback('u1', ev('dislike'));
    await dbs.setFeedback('u2', ev('like'));
    expect((await dbs.listFeedback('u1')).map(e => e.kind)).toEqual(['dislike']);
    await dbs.setFeedback('u1', ev(null));
    expect(await dbs.listFeedback('u1')).toEqual([]);
    expect(await dbs.listFeedback('u2')).toHaveLength(1);
  });
  it('not interested stays when a like is given or taken back, until feedback is cleared', async () => {
    await dbs.setFeedback('u1', ev('hide'));
    await dbs.setFeedback('u1', ev('like'));
    await dbs.setFeedback('u1', ev(null));
    expect((await dbs.listFeedback('u1')).map(e => e.kind)).toEqual(['hide']);
    await dbs.clearFeedback('u1');
    expect(await dbs.listFeedback('u1')).toEqual([]);
  });
});

describe('saved looks', () => {
  it('saves once, lists newest first, removes', async () => {
    await dbs.saveLook('u1', look(1));
    await dbs.saveLook('u1', look(2));
    await dbs.saveLook('u1', { ...look(1), name: 'Renamed' }); // same pieces: still one saved look
    await dbs.saveLook('u2', look(1));
    const mine = await dbs.listSaved('u1');
    expect(mine.map(s => s.look.name)).toEqual(['Look 2', 'Look 1']);
    expect(mine[0].look.imageUrl).toMatch(/^data:/); // opens again with its moodboard
    await dbs.unsaveLook('u1', dbs.lookKey(look(1)));
    expect((await dbs.listSaved('u1')).map(s => s.look.name)).toEqual(['Look 2']);
    expect(await dbs.listSaved('u2')).toHaveLength(1); // other people's saved looks are untouched
  });
});

describe('recently viewed', () => {
  it('keeps the newest 12, newest first, and moves a re-opened look to the top', async () => {
    for (let n = 1; n <= 15; n++) await dbs.addRecent('u1', look(n));
    let recent = await dbs.listRecent('u1');
    expect(recent).toHaveLength(dbs.RECENT_LIMIT);
    expect(recent.map(r => r.look.name).slice(0, 3)).toEqual(['Look 15', 'Look 14', 'Look 13']);
    expect(recent.at(-1)!.look.name).toBe('Look 4');
    await dbs.addRecent('u1', look(10));
    recent = await dbs.listRecent('u1');
    expect(recent).toHaveLength(12);
    expect(recent[0].look.name).toBe('Look 10');
    expect(recent.filter(r => r.look.name === 'Look 10')).toHaveLength(1);
    await dbs.addRecent('u2', look(1));
    await dbs.clearRecent('u1');
    expect(await dbs.listRecent('u1')).toEqual([]);
    expect(await dbs.listRecent('u2')).toHaveLength(1);
  });
});

describe('your data', () => {
  async function fill(uid: string) {
    await dbs.saveLook(uid, look(1, true));
    await dbs.addRecent(uid, look(2));
    await dbs.savePrediction({ itemId: `${uid}-w`, uid, features: [0.1], predicted: { name: 'Top', category: 'Tops', color: 'Red', type: 'Top' } });
    await dbs.recordCorrection(`${uid}-w`, { name: 'Shirt', category: 'Tops', color: 'Blue' });
    await dbs.setFeedback(uid, { kind: 'like', target: 'look', key: 'k1', pieces: [{ image: 'data:image/jpeg;base64,ME', colour: 'Red', type: 'Top' }], style: 'glam' });
  }

  it('export holds the profile, answers, wardrobe details, saved and recent looks, corrections and chat, and no photos', async () => {
    const p = await dbs.openGuest();
    await dbs.saveUserProfile({ ...p, preferences: { ...p.preferences, colours: ['Red'], brands: ['Nike'] } });
    await dbs.addWardrobeItem(p.uid, { id: 'w1', name: 'Red Top', category: 'Tops', color: 'Red' }, dbs.dataUrlToBlob('data:image/jpeg;base64,UEhPVE8=')!);
    await fill(p.uid);
    store.set('ff-chat:guest', JSON.stringify([{ role: 'user', content: 'what goes with red?' }]));
    const out = await dbs.exportUserData();
    expect(out).not.toHaveProperty('account');
    expect(out.profile.preferences.colours).toEqual(['Red']);
    expect(out.profile.preferences.brands).toEqual(['Nike']);
    expect(out.wardrobe).toEqual([{ id: 'w1', name: 'Red Top', category: 'Tops', color: 'Red' }]);
    expect(out.savedLooks.map(l => l.name)).toEqual(['Look 1']);
    expect(out.recentlyViewed.map(l => l.name)).toEqual(['Look 2']);
    expect(out.savedLooks[0].items[1].image).toBe('/catalog/shoes.jpg');
    expect(out.feedback).toEqual([expect.objectContaining({ kind: 'like', target: 'look', style: 'glam', pieces: [{ colour: 'Red', type: 'Top' }] })]);
    expect(out.photoCorrections).toEqual([expect.objectContaining({ itemId: 'guest-w', corrected: expect.objectContaining({ name: 'Shirt' }) })]);
    expect(out.chat).toEqual([{ role: 'user', content: 'what goes with red?' }]);
    expect(JSON.stringify(out)).not.toMatch(/data:|"hash"|"salt"/);
  });

  it('delete everything empties every table and the app\'s keys in localStorage', async () => {
    await dbs.openGuest();
    await fill('guest');
    await dbs.addToWishlist('guest', 42);
    await dbs.addWardrobeItem('guest', { name: 'Red Top', category: 'Tops', color: 'Red' });
    store.set('ff-chat:guest', '[]');
    store.set('theme', 'dark');
    store.set('someone-else', 'kept');
    await dbs.deleteEverything();
    for (const t of dbs.db.tables) expect(await t.count(), t.name).toBe(0);
    expect([...store.keys()]).toEqual(['someone-else']);
    expect((await dbs.openGuest()).onboarding.done).toBe(false); // a fresh guest space
  });
});

// --- V3.0: guest only ---
describe('schema version 7: every local account moves into the guest space', () => {
  it('merges two accounts and the guest, keeps every item, and leaves no account or password hash', async () => {
    const { default: Dexie } = await import('dexie');
    dbs.db.close();
    await Dexie.delete('fashion-fusion');
    // The database as version 6 left it.
    const old = new Dexie('fashion-fusion');
    old.version(6).stores({ accounts: 'usernameKey, uid, &email', profiles: 'uid, username', predictions: 'itemId, uid', corrections: '++id, uid, itemId',
      saved: '++id, uid, &[uid+key]', recent: '++id, uid, [uid+key]', feedback: '++id, uid, [uid+key]', wardrobe: 'id, uid',
      wishlist: '++id, uid, &[uid+itemId]', outbox: '++seq, &key, uid, [uid+kind+ref]' });
    await old.open();
    const profile = (uid: string, username: string, extra = {}) => ({ uid, username, styleDNA: null, bodyProfile: { bodyType: '' }, gender: '',
      preferences: dbs.emptyPreferences(), onboarding: { done: false }, ...extra });
    await old.table('accounts').bulkAdd([
      { usernameKey: 'asha', uid: 'a', email: 'asha@example.com', salt: 'c2FsdA==', hash: 'aGFzaA==' },
      { usernameKey: 'ravi', uid: 'r', email: 'ravi@example.com', salt: 'c2FsdA==', hash: 'aGFzaA==' },
    ]);
    await old.table('profiles').bulkAdd([
      profile('guest', 'Guest'),
      profile('a', 'Asha', { email: 'asha@example.com', onboarding: { done: true }, preferences: { ...dbs.emptyPreferences('womenswear'), colours: ['Red'] } }),
      profile('r', 'Ravi', { styleDNA: { title: 'Classic' }, bodyProfile: { bodyType: 'Rectangle' }, preferences: { ...dbs.emptyPreferences(), brands: ['Nike'], sizes: { top: 'M', bottom: '', shoe: '' } } }),
    ]);
    const piece = (id: string, uid: string) => ({ id, uid, name: `Piece ${id}`, category: 'Tops', color: 'Red', added: 1, photoV: 'v1' });
    await old.table('wardrobe').bulkAdd([piece('g1', 'guest'), piece('a1', 'a'), piece('a2', 'a'), piece('r1', 'r')]);
    const pred = (itemId: string, uid: string) => ({ itemId, uid, features: [0.5], predicted: { name: 'Top', category: 'Tops', color: 'Red', type: 'Top' } });
    await old.table('predictions').bulkAdd([pred('a1', 'a'), pred('r1', 'r')]);
    await old.table('corrections').bulkAdd([{ ...pred('a1', 'a'), corrected: { name: 'Shirt', category: 'Tops', color: 'Blue' }, at: '2026-01-01' },
      { ...pred('r1', 'r'), corrected: { name: 'Kurta', category: 'Tops', color: 'Red' }, at: '2026-01-02' }]);
    const saved = (uid: string, n: number) => ({ uid, key: dbs.lookKey(look(n)), look: look(n), at: `2026-02-0${n}T00:00:00.000Z` });
    await old.table('saved').bulkAdd([saved('guest', 1), saved('a', 1), saved('a', 2), saved('r', 3)]); // look 1 is in both the guest's and Asha's
    await old.table('recent').bulkAdd([saved('a', 4), saved('r', 4)]);
    await old.table('feedback').bulkAdd([{ uid: 'a', key: 'k1', kind: 'like', target: 'look', pieces: [], at: '2026-03-01' },
      { uid: 'r', key: 'k1', kind: 'dislike', target: 'look', pieces: [], at: '2026-03-02' }]);
    await old.table('wishlist').bulkAdd([{ uid: 'a', itemId: 10, at: '2026-04-01' }, { uid: 'r', itemId: 10, at: '2026-04-02' }, { uid: 'r', itemId: 11, at: '2026-04-03' }]);
    await old.table('outbox').add({ key: 'x', uid: 'a', kind: 'wishlist', ref: '10', op: 'put', at: 1, attempts: 0 });
    old.close();

    await dbs.db.open();
    expect(dbs.db.verno).toBe(7);
    // No account records, password hashes or sync queue are left anywhere in IndexedDB.
    const names = dbs.db.tables.map(t => t.name);
    expect(names).not.toContain('accounts');
    expect(names).not.toContain('outbox');
    const raw = await new Promise<string[]>((resolve, reject) => {
      const req = indexedDB.open('fashion-fusion');
      req.onsuccess = () => { resolve([...req.result.objectStoreNames]); req.result.close(); };
      req.onerror = () => reject(req.error);
    });
    expect(raw).not.toContain('accounts');
    for (const t of dbs.db.tables) expect(JSON.stringify(await t.toArray()), t.name).not.toMatch(/"hash"|"salt"/);

    // Everything belongs to the guest now, and nothing was dropped.
    for (const t of dbs.db.tables) expect((await t.toArray() as { uid: string }[]).every(r => r.uid === 'guest'), t.name).toBe(true);
    expect((await dbs.listWardrobe('guest')).map(w => w.id).sort()).toEqual(['a1', 'a2', 'g1', 'r1']);
    expect(await dbs.db.wardrobe.filter(w => 'photoV' in w).count()).toBe(0);
    expect(await dbs.db.predictions.count()).toBe(2);
    expect((await dbs.getCorrections('guest')).map(c => c.corrected.name).sort()).toEqual(['Kurta', 'Shirt']);
    expect((await dbs.listSaved('guest')).map(s => s.look.name).sort()).toEqual(['Look 1', 'Look 2', 'Look 3']); // look 1 once: the same look
    expect(await dbs.listRecent('guest')).toHaveLength(2); // both accounts' history, even of the same look
    expect((await dbs.listFeedback('guest')).map(f => f.kind).sort()).toEqual(['dislike', 'like']);
    expect((await dbs.listWishlist('guest')).map(w => w.itemId).sort()).toEqual([10, 11]);

    // One profile: the one that finished setup, with gaps filled from the others.
    expect(await dbs.db.profiles.count()).toBe(1);
    const p = (await dbs.getUserProfile('guest'))!;
    expect(p.username).toBe('Asha');
    expect(p.onboarding.done).toBe(true);
    expect(p.preferences.category).toBe('womenswear');
    expect(p.preferences.colours).toEqual(['Red']);
    expect(p.preferences.brands).toEqual(['Nike']);
    expect(p.preferences.sizes.top).toBe('M');
    expect(p.styleDNA).toEqual({ title: 'Classic' });
    expect(p.bodyProfile.bodyType).toBe('Rectangle');
    expect((await dbs.openGuest()).uid).toBe('guest');
  });
});
