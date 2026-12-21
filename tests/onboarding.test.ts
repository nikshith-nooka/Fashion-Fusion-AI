import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';

// localStorage stand-in for Node
const store = new Map<string, string>();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: k => void store.delete(k),
  clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; } } as Storage;

// A database as V1.0 left it: schema version 1, a profile without email, preferences or onboarding.
const old = new Dexie('fashion-fusion');
old.version(1).stores({ accounts: 'usernameKey, uid', profiles: 'uid, username', predictions: 'itemId, uid', corrections: '++id, uid, itemId' });
const shirt = { id: 'w1', name: 'Blue Shirt', category: 'Tops', color: 'Blue', imageUrl: 'data:image/jpeg;base64,AAAA' };
await old.table('profiles').put({ uid: 'u1', username: 'Meera', styleDNA: null, bodyProfile: { bodyType: 'Pear' }, gender: 'Female', wardrobe: [shirt] });
await old.table('profiles').put({ uid: 'u2', username: 'Sam', styleDNA: null, bodyProfile: { bodyType: '' }, gender: '', wardrobe: [] });
await old.table('accounts').put({ usernameKey: 'meera', uid: 'u1', salt: 'AAAA', hash: 'AAAA' });
old.close();

const dbs = await import('../services/dbService');

describe('schema upgrade from V1.0 to the guest space', () => {
  it('keeps the old profiles\' data, fills the new fields and drops the account', async () => {
    const p = await dbs.db.profiles.get('guest');
    expect(dbs.db.verno).toBe(7); // straight from version 1 to the current schema
    expect(await dbs.db.profiles.count()).toBe(1); // Meera's and Sam's profiles became the guest's
    expect(p?.username).toBe('Meera');
    expect((await dbs.getUserProfile('guest'))?.wardrobe).toEqual([shirt]); // since version 5 the wardrobe has its own table
    expect(p?.bodyProfile.bodyType).toBe('Pear');
    expect(p?.gender).toBe('Female'); // the engine still reads this
    expect(p?.preferences.category).toBe('womenswear'); // derived from the old gender
    expect(p?.preferences.styles).toEqual([]);
    expect(p?.onboarding).toEqual({ done: false }); // existing users are offered onboarding
    expect(dbs.db.tables.map(t => t.name)).not.toContain('accounts');
  });
});

describe('onboarding answers', () => {
  it('saves answers and keeps them when the app opens again', async () => {
    const p = await dbs.openGuest();
    const preferences = { ...p.preferences, category: 'menswear' as const, styles: ['classic'], colours: ['Navy Blue'],
      sizes: { top: 'M', bottom: '32', shoe: 'UK 9' }, occasions: ['work'], climate: ['hot'] };
    await dbs.saveUserProfile({ ...p, preferences, gender: dbs.genderFor('menswear'), onboarding: { done: true } });
    const back = await dbs.openGuest();
    expect(back.preferences).toEqual(preferences);
    expect(back.gender).toBe('Male');
    expect(back.onboarding.done).toBe(true);
  });
  it('skipping marks onboarding done and leaves answers empty', async () => {
    const p = await dbs.openGuest();
    const empty = { ...p, preferences: dbs.emptyPreferences() };
    await dbs.saveUserProfile({ ...empty, onboarding: { done: true, skipped: true } });
    const back = await dbs.getUserProfile(p.uid);
    expect(back?.onboarding).toEqual({ done: true, skipped: true });
    expect(back?.preferences).toEqual(dbs.emptyPreferences());
  });
  it('maps the fashion category to the engine gender and back', () => {
    expect(dbs.genderFor('menswear')).toBe('Male');
    expect(dbs.genderFor('womenswear')).toBe('Female');
    expect(dbs.genderFor('both')).toBe('');
    expect(dbs.categoryFor('Other')).toBe('');
  });
});
