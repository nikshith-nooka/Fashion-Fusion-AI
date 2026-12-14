import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';

// localStorage stand-in for Node
const store = new Map<string, string>();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: k => void store.delete(k),
  clear: () => store.clear(), key: () => null, length: 0 } as Storage;

const dbs = await import('../services/dbService');

beforeEach(async () => {
  await dbs.db.delete();
  await dbs.db.open();
  store.clear();
});

describe('local accounts', () => {
  it('signs up, logs out and logs back in', async () => {
    const p = await dbs.createUser('Asha', 'secret1');
    expect(p.username).toBe('Asha');
    expect((await dbs.getCurrentUser())?.uid).toBe(p.uid);
    await dbs.logout();
    expect(await dbs.getCurrentUser()).toBeNull();
    expect((await dbs.loginUser('asha', 'secret1')).uid).toBe(p.uid); // usernames are case-insensitive
  });
  it('rejects a wrong password, a taken name and a short password', async () => {
    await dbs.createUser('Asha', 'secret1');
    await expect(dbs.loginUser('Asha', 'nope123')).rejects.toMatchObject({ code: 'invalid-credential' });
    await expect(dbs.createUser('asha', 'secret2')).rejects.toMatchObject({ code: 'username-taken' });
    await expect(dbs.createUser('Ravi', '123')).rejects.toMatchObject({ code: 'weak-password' });
  });
  it('never stores the password itself', async () => {
    await dbs.createUser('Asha', 'secret1');
    const [acc] = await dbs.db.accounts.toArray();
    expect(JSON.stringify(acc)).not.toContain('secret1');
  });
  it('guest profile is reused', async () => {
    const a = await dbs.continueAsGuest();
    const b = await dbs.continueAsGuest();
    expect(a.uid).toBe(b.uid);
  });
  it('notifies auth listeners', async () => {
    const seen: (string | null)[] = [];
    const off = dbs.onAuthChange(p => seen.push(p?.username ?? null));
    await dbs.createUser('Asha', 'secret1');
    await dbs.logout();
    off();
    expect(seen).toEqual(['Asha', null]);
  });
});

describe('profiles and corrections', () => {
  it('saves and lists profiles', async () => {
    const p = await dbs.createUser('Asha', 'secret1');
    await dbs.saveUserProfile({ ...p, gender: 'Female' });
    expect((await dbs.getUserProfile(p.uid))?.gender).toBe('Female');
    await dbs.createUser('Ravi', 'secret2');
    expect((await dbs.getAllUsers()).map(u => u.username).sort()).toEqual(['Asha', 'Ravi']);
  });
  it('records a correction only when something changed', async () => {
    const predicted = { name: 'Blue Shirt', category: 'Tops' as const, color: 'Blue', type: 'Shirt' };
    await dbs.savePrediction({ itemId: 'i1', uid: 'u', features: [0.1, 0.2], predicted });
    expect(await dbs.recordCorrection('i1', { name: 'Blue Shirt', category: 'Tops', color: 'Blue' })).toBe(false);
    expect(await dbs.recordCorrection('i1', { name: 'Navy Blue Jacket', category: 'Outerwear', color: 'Navy Blue' })).toBe(true);
    expect(await dbs.recordCorrection('i1', { name: 'Navy Blue Blazer', category: 'Outerwear', color: 'Navy Blue' })).toBe(true);
    const fixes = await dbs.getCorrections();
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
  it('upgrading from version 2 keeps every account and profile, and adds empty saved and recent tables', async () => {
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
    expect(dbs.db.verno).toBe(5); // straight to the current schema
    const p = await dbs.getUserProfile('u1');
    expect(p?.preferences.colours).toEqual(['Red']);
    expect(p?.bodyProfile.bodyType).toBe('Pear');
    expect(p?.wardrobe).toHaveLength(1);
    expect(p?.onboarding.done).toBe(true);
    expect(await dbs.db.accounts.where('email').equals('asha@example.com').count()).toBe(1);
    expect(await dbs.db.predictions.count()).toBe(1);
    expect(await dbs.listSaved('u1')).toEqual([]);
    await dbs.saveLook('u1', look(1));
    expect(await dbs.listSaved('u1')).toHaveLength(1);
  });
});

describe('schema version 4', () => {
  it('upgrading from version 3 keeps accounts, profiles, saved and recent looks, and adds an empty feedback table', async () => {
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
    expect(dbs.db.verno).toBe(5);
    expect((await dbs.getUserProfile('u1'))?.onboarding.done).toBe(true);
    expect((await dbs.listSaved('u1')).map(s => s.look.name)).toEqual(['Look 1']);
    expect((await dbs.listRecent('u1')).map(s => s.look.name)).toEqual(['Look 2']);
    expect(await dbs.listFeedback('u1')).toEqual([]);
    await dbs.setFeedback('u1', { kind: 'like', target: 'look', key: 'k', pieces: [] });
    expect(await dbs.listFeedback('u1')).toHaveLength(1);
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

  it('export holds the profile, answers, wardrobe details, saved and recent looks, and no password or photos', async () => {
    const p = await dbs.createUser('Asha', 'secret1', 'asha@example.com');
    await dbs.saveUserProfile({ ...p, preferences: { ...p.preferences, colours: ['Red'], brands: ['Nike'] } });
    await dbs.addWardrobeItem(p.uid, { id: 'w1', name: 'Red Top', category: 'Tops', color: 'Red' }, dbs.dataUrlToBlob('data:image/jpeg;base64,UEhPVE8=')!);
    await fill(p.uid);
    const out = await dbs.exportUserData(p.uid);
    expect(out.account).toEqual({ username: 'Asha', email: 'asha@example.com', guest: false });
    expect(out.profile.preferences.colours).toEqual(['Red']);
    expect(out.profile.preferences.brands).toEqual(['Nike']);
    expect(out.wardrobe).toEqual([{ id: 'w1', name: 'Red Top', category: 'Tops', color: 'Red' }]);
    expect(out.savedLooks.map(l => l.name)).toEqual(['Look 1']);
    expect(out.recentlyViewed.map(l => l.name)).toEqual(['Look 2']);
    expect(out.savedLooks[0].items[1].image).toBe('/catalog/shoes.jpg');
    expect(out.feedback).toEqual([expect.objectContaining({ kind: 'like', target: 'look', style: 'glam', pieces: [{ colour: 'Red', type: 'Top' }] })]);
    const text = JSON.stringify(out);
    expect(text).not.toMatch(/data:|secret1|"hash"|"salt"/);
  });

  it('deleting an account removes its account, profile, looks, predictions and corrections, and nobody else\'s', async () => {
    const asha = await dbs.createUser('Asha', 'secret1', 'asha@example.com');
    await fill(asha.uid);
    const ravi = await dbs.createUser('Ravi', 'secret2', 'ravi@example.com'); // Ravi is now signed in
    await fill(ravi.uid);
    await dbs.continueAsGuest();
    await fill('guest');
    await dbs.loginUser('asha@example.com', 'secret1');

    await dbs.deleteAccount(asha.uid);
    expect(await dbs.getCurrentUser()).toBeNull(); // signed out
    await expect(dbs.loginUser('asha@example.com', 'secret1')).rejects.toMatchObject({ code: 'invalid-credential' });
    for (const t of [dbs.db.profiles, dbs.db.saved, dbs.db.recent, dbs.db.predictions, dbs.db.corrections, dbs.db.feedback]) {
      const rows = (await t.toArray()) as { uid: string }[];
      expect(rows.some(r => r.uid === asha.uid)).toBe(false);
      expect(rows.filter(r => r.uid === ravi.uid).length).toBeGreaterThan(0);
      expect(rows.filter(r => r.uid === 'guest').length).toBeGreaterThan(0);
    }
    expect(await dbs.db.accounts.count()).toBe(1);

    await dbs.deleteAccount('guest'); // "clear guest data"
    expect(await dbs.db.profiles.get('guest')).toBeUndefined();
    expect(await dbs.listSaved('guest')).toEqual([]);
    expect((await dbs.loginUser('ravi@example.com', 'secret2')).uid).toBe(ravi.uid);
  });
});
