// V2.3 storage: the schema 5 upgrade (wardrobe out of the profile, photos as Blobs), wardrobe add, edit and delete, wishlist.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: k => void store.delete(k),
  clear: () => store.clear(), key: () => null, length: 0 } as Storage;

const dbs = await import('../services/dbService');
const { rankOutfits, piecesFromItems } = await import('../services/outfits');

// A real JPEG-sized payload: 3 KB of varied bytes, as base64.
const bytes = Uint8Array.from({ length: 3000 }, (_, i) => (i * 37 + (i >> 3)) & 255);
const photo = `data:image/jpeg;base64,${btoa(String.fromCharCode(...bytes))}`;

beforeEach(async () => {
  await dbs.db.delete();
  await dbs.db.open();
  store.clear();
});

async function version4(profiles: object[], predictions: object[] = [], corrections: object[] = []) {
  dbs.db.close();
  await Dexie.delete('fashion-fusion');
  const old = new Dexie('fashion-fusion');
  old.version(1).stores({ accounts: 'usernameKey, uid', profiles: 'uid, username', predictions: 'itemId, uid', corrections: '++id, uid, itemId' });
  old.version(2).stores({ accounts: 'usernameKey, uid, &email' });
  old.version(3).stores({ saved: '++id, uid, &[uid+key]', recent: '++id, uid, [uid+key]' });
  old.version(4).stores({ feedback: '++id, uid, [uid+key]' });
  await old.open();
  await old.table('profiles').bulkAdd(profiles);
  await old.table('predictions').bulkAdd(predictions);
  await old.table('corrections').bulkAdd(corrections);
  old.close();
  await dbs.db.open();
}

const profile = (uid: string, wardrobe: object[]) => ({ uid, username: uid, styleDNA: null, bodyProfile: { bodyType: '' }, gender: 'Female',
  wardrobe, preferences: dbs.emptyPreferences('womenswear'), onboarding: { done: true } });

describe('schema version 5', () => {
  it('moves every wardrobe item out of its profile, photos to Blobs byte for byte, and keeps predictions and corrections linked', async () => {
    const asha = [
      { id: '1733000000001', name: 'Navy Blue Shirt', category: 'Tops', color: 'Navy Blue', imageUrl: photo },
      { id: '1733000000002', name: 'Black Jeans', category: 'Bottoms', color: 'Black', imageUrl: photo.replace('jpeg', 'png') },
      { id: '1733000000003', name: 'Odd Item', category: 'Unknown', color: 'Grey', imageUrl: 'data:x' }, // not a base64 data URL: kept as it was
    ];
    const ravi = [{ id: '1733000000009', name: 'White Casual Shoes', category: 'Footwear', color: 'White', imageUrl: photo }];
    const predicted = { name: 'Blue Shirt', category: 'Tops', color: 'Blue', type: 'Shirt' };
    await version4([profile('asha', asha), profile('ravi', ravi), profile('sam', [])],
      [{ itemId: '1733000000001', uid: 'asha', features: [0.5, 0.25], predicted }],
      [{ itemId: '1733000000001', uid: 'asha', features: [0.5, 0.25], predicted, corrected: { name: 'Navy Blue Shirt', category: 'Tops', color: 'Navy Blue' }, at: '2026-12-01T00:00:00.000Z' }]);

    expect(dbs.db.verno).toBe(6);
    expect(await dbs.db.wardrobe.count()).toBe(4);
    for (const uid of ['asha', 'ravi', 'sam']) expect((await dbs.db.profiles.get(uid)) as object).not.toHaveProperty('wardrobe');

    const rows = await dbs.db.wardrobe.where('uid').equals('asha').toArray();
    const shirt = rows.find(r => r.id === '1733000000001')!;
    expect(shirt.photo).toBeInstanceOf(Blob);
    expect(shirt.photo!.type).toBe('image/jpeg');
    expect(new Uint8Array(await shirt.photo!.arrayBuffer())).toEqual(bytes);
    expect(shirt).not.toHaveProperty('imageUrl');
    expect(rows.find(r => r.id === '1733000000003')!.legacyImage).toBe('data:x');

    // Read back: same items, same order, same fields, the same photo strings as before the upgrade.
    expect((await dbs.getUserProfile('asha'))!.wardrobe).toEqual(asha);
    expect((await dbs.getUserProfile('ravi'))!.wardrobe).toEqual(ravi);
    expect((await dbs.getUserProfile('sam'))!.wardrobe).toEqual([]);

    // Predictions and corrections are keyed by item id, which didn't change.
    expect((await dbs.db.predictions.get('1733000000001'))?.predicted).toEqual(predicted);
    expect(await dbs.recordCorrection('1733000000001', { name: 'Navy Blue Blazer', category: 'Outerwear', color: 'Navy Blue', type: 'Blazer' })).toBe(true);
    expect((await dbs.getCorrections('asha')).map(c => [c.itemId, c.corrected.name])).toEqual([['1733000000001', 'Navy Blue Blazer']]);
  });

  it('a saved look with your own photo still opens after the upgrade', async () => {
    const shirt = { id: '1', name: 'White Shirt', category: 'Tops', color: 'White', imageUrl: photo };
    await version4([profile('asha', [shirt])]);
    const p = await dbs.getUserProfile('asha');
    const items = [{ name: 'White Shirt', description: '', purchaseUrl: '', image: photo }];
    expect(piecesFromItems(items, p!.wardrobe)?.[0]).toMatchObject({ owned: true, type: 'Shirt' });
  });
});

describe('wardrobe pieces', () => {
  it('adds with a photo or without one, edits, and deletes several at once', async () => {
    const a = await dbs.addWardrobeItem('u1', { name: 'Blue Jeans', category: 'Bottoms', color: 'Blue', type: 'Jeans' }, dbs.dataUrlToBlob(photo)!);
    const b = await dbs.addWardrobeItem('u1', { name: 'Black Formal Shoes', category: 'Footwear', color: 'Black', type: 'Formal Shoes', size: 'UK 9',
      brand: 'Clarks', seasons: ['Fall', 'Winter'], notes: 'Resoled in 2025', favourite: true });
    await dbs.addWardrobeItem('u2', { name: 'Red Top', category: 'Tops', color: 'Red' });
    expect(a.imageUrl).toBe(photo);
    expect(b.imageUrl).toMatch(/^data:image\/svg\+xml,/); // drawn swatch
    expect(dbs.isSwatch(b.imageUrl)).toBe(true);
    expect(b).toMatchObject({ size: 'UK 9', brand: 'Clarks', seasons: ['Fall', 'Winter'], notes: 'Resoled in 2025', favourite: true });

    let mine = await dbs.listWardrobe('u1');
    expect(mine.map(i => i.name)).toEqual(['Blue Jeans', 'Black Formal Shoes']);

    const edited = await dbs.updateWardrobeItem(b.id, { available: false, size: undefined, color: 'Brown', name: 'Brown Formal Shoes' });
    expect(edited).toMatchObject({ available: false, color: 'Brown', name: 'Brown Formal Shoes' });
    expect(edited).not.toHaveProperty('size');
    expect(edited!.imageUrl).not.toBe(b.imageUrl); // the swatch follows the colour…
    const look = [{ name: 'x', description: '', purchaseUrl: '', image: b.imageUrl }];
    expect(piecesFromItems(look, [edited!])?.[0].colour).toBe('Brown'); // …and a look saved with the old swatch still finds it

    await dbs.deleteWardrobeItems([a.id, b.id]);
    mine = await dbs.listWardrobe('u1');
    expect(mine).toEqual([]);
    expect(await dbs.listWardrobe('u2')).toHaveLength(1);
  });

  it('a piece marked unavailable is never used in a look', async () => {
    const w = [
      { id: '1', name: 'White T-Shirt', category: 'Tops' as const, color: 'White', imageUrl: 'data:1' },
      { id: '2', name: 'Black T-Shirt', category: 'Tops' as const, color: 'Black', imageUrl: 'data:2', available: false },
      { id: '3', name: 'Blue Jeans', category: 'Bottoms' as const, color: 'Blue', imageUrl: 'data:3' },
      { id: '4', name: 'White Casual Shoes', category: 'Footwear' as const, color: 'White', imageUrl: 'data:4' },
      { id: '5', name: 'Grey Casual Shoes', category: 'Footwear' as const, color: 'Grey', imageUrl: 'data:5', available: false },
    ];
    for (const wardrobeOnly of [true, false]) {
      const looks = await rankOutfits({ occasion: 'Casual Hangout', gender: 'Male', useWardrobe: true, wardrobeOnly, wardrobe: w }, { n: 24 });
      expect(looks.length).toBeGreaterThan(0);
      for (const l of looks) expect(l.pieces.map(p => p.image)).not.toContain('data:2'), expect(l.pieces.map(p => p.image)).not.toContain('data:5');
    }
    const only = await rankOutfits({ occasion: 'Casual Hangout', gender: 'Male', useWardrobe: true, wardrobeOnly: true, wardrobe: w }, { n: 24 });
    expect(only.map(l => l.pieces.map(p => p.image).sort().join())).toEqual(['data:1,data:3,data:4']); // the one look left, with no shop piece
  });

  it('wardrobe pieces and the wishlist go with the account when it is deleted', async () => {
    const p = await dbs.createUser('Asha', 'secret1', 'asha@example.com');
    await dbs.addWardrobeItem(p.uid, { name: 'Red Top', category: 'Tops', color: 'Red' });
    await dbs.addToWishlist(p.uid, 42);
    await dbs.addToWishlist('other', 42);
    const out = await dbs.exportUserData(p.uid);
    expect(out.wardrobe).toEqual([expect.objectContaining({ name: 'Red Top' })]);
    expect(out.wishlist).toEqual([expect.objectContaining({ catalogueId: 42 })]);
    expect(JSON.stringify(out)).not.toMatch(/data:/);
    await dbs.deleteAccount(p.uid);
    expect(await dbs.db.wardrobe.count()).toBe(0);
    expect(await dbs.listWishlist('other')).toHaveLength(1);
  });
});

describe('wishlist', () => {
  it('adds once, lists newest first, removes, per account', async () => {
    await dbs.addToWishlist('u1', 10);
    await dbs.addToWishlist('u1', 20);
    await dbs.addToWishlist('u1', 10);
    await dbs.addToWishlist('u2', 30);
    expect((await dbs.listWishlist('u1')).map(e => e.itemId)).toEqual([20, 10]);
    await dbs.removeFromWishlist('u1', 20);
    expect((await dbs.listWishlist('u1')).map(e => e.itemId)).toEqual([10]);
    expect((await dbs.listWishlist('u2')).map(e => e.itemId)).toEqual([30]);
  });
});
