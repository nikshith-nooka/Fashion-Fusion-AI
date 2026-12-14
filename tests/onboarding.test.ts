import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';

// localStorage stand-in for Node
const store = new Map<string, string>();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: k => void store.delete(k),
  clear: () => store.clear(), key: () => null, length: 0 } as Storage;

// A database as V1.0 left it: schema version 1, a profile without email, preferences or onboarding.
const old = new Dexie('fashion-fusion');
old.version(1).stores({ accounts: 'usernameKey, uid', profiles: 'uid, username', predictions: 'itemId, uid', corrections: '++id, uid, itemId' });
const shirt = { id: 'w1', name: 'Blue Shirt', category: 'Tops', color: 'Blue', imageUrl: 'data:image/jpeg;base64,AAAA' };
await old.table('profiles').put({ uid: 'u1', username: 'Meera', styleDNA: null, bodyProfile: { bodyType: 'Pear' }, gender: 'Female', wardrobe: [shirt] });
await old.table('profiles').put({ uid: 'u2', username: 'Sam', styleDNA: null, bodyProfile: { bodyType: '' }, gender: '', wardrobe: [] });
await old.table('accounts').put({ usernameKey: 'meera', uid: 'u1', salt: 'AAAA', hash: 'AAAA' });
old.close();

const dbs = await import('../services/dbService');

describe('schema upgrade to V2.0', () => {
  it('keeps every old profile and fills the new fields', async () => {
    const meera = await dbs.db.profiles.get('u1');
    expect(dbs.db.verno).toBe(6); // straight from version 1 to the current schema
    expect(meera?.username).toBe('Meera');
    expect((await dbs.getUserProfile('u1'))?.wardrobe).toEqual([shirt]); // since version 5 the wardrobe has its own table
    expect(meera?.bodyProfile.bodyType).toBe('Pear');
    expect(meera?.gender).toBe('Female'); // the engine still reads this
    expect(meera?.preferences.category).toBe('womenswear'); // derived from the old gender
    expect(meera?.preferences.styles).toEqual([]);
    expect(meera?.onboarding).toEqual({ done: false }); // existing users are offered onboarding
    expect((await dbs.db.profiles.get('u2'))?.preferences.category).toBe('');
    expect(await dbs.db.accounts.get('meera')).toMatchObject({ uid: 'u1' });
  });
});

describe('accounts with email', () => {
  it('signs up with an email and logs in with it', async () => {
    const p = await dbs.createUser('Asha', 'secret1', 'Asha@Example.com');
    expect(p.email).toBe('asha@example.com');
    expect(p.onboarding.done).toBe(false);
    await dbs.logout();
    expect((await dbs.loginUser(' ASHA@example.com ', 'secret1')).uid).toBe(p.uid);
    await expect(dbs.loginUser('asha@example.com', 'wrong12')).rejects.toMatchObject({ code: 'invalid-credential' });
  });
  it('rejects a bad or taken email', async () => {
    await expect(dbs.createUser('Ravi', 'secret1', 'ravi@')).rejects.toMatchObject({ code: 'invalid-email' });
    await expect(dbs.createUser('Asha Two', 'secret1', 'asha@example.com')).rejects.toMatchObject({ code: 'email-taken' });
  });
});

describe('onboarding answers', () => {
  it('saves answers and keeps them across logout and login', async () => {
    const p = await dbs.createUser('Kiran', 'secret1', 'kiran@example.com');
    const preferences = { ...p.preferences, category: 'menswear' as const, styles: ['classic'], colours: ['Navy Blue'],
      sizes: { top: 'M', bottom: '32', shoe: 'UK 9' }, occasions: ['work'], climate: ['hot'] };
    await dbs.saveUserProfile({ ...p, preferences, gender: dbs.genderFor('menswear'), onboarding: { done: true } });
    await dbs.logout();
    const back = await dbs.loginUser('kiran@example.com', 'secret1');
    expect(back.preferences).toEqual(preferences);
    expect(back.gender).toBe('Male');
    expect(back.onboarding.done).toBe(true);
  });
  it('skipping marks onboarding done and leaves answers empty', async () => {
    const p = await dbs.createUser('Lee', 'secret1', 'lee@example.com');
    await dbs.saveUserProfile({ ...p, onboarding: { done: true, skipped: true } });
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
