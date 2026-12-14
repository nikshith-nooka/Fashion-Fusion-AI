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
