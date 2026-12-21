// The guest's profile, wardrobe pieces and photos, wishlist, saved and recent looks, feedback and wardrobe corrections, stored in
// this browser (IndexedDB via Dexie). There are no accounts: one guest space per browser, and nothing leaves it.
import Dexie, { type Table, type Transaction } from 'dexie';
import type { FashionCategory, OutfitWithImage, Preferences, UserProfile, WardrobeItemData } from '../types';
import type { FeedbackEvent, FeedbackKind } from './feedback';
import { hexOf } from './colour';

/** What the wardrobe model said when an item was added; kept so a later correction can be used for retraining. */
export interface Prediction {
  itemId: string;
  uid: string;
  features: number[];
  predicted: { name: string; category: WardrobeItemData['category']; color: string; type: string };
}

export interface Correction extends Prediction {
  id?: number;
  corrected: { name: string; category: WardrobeItemData['category']; color: string; type?: string };
  at: string;
}

/** A look kept for later (saved) or one you opened (recent). `key` names the pieces, so the same look is stored once. */
export interface StoredLook {
  id?: number;
  uid: string;
  key: string;
  look: OutfitWithImage;
  at: string; // ISO time saved or last opened
}
export const RECENT_LIMIT = 12;

/** A wardrobe piece as stored: the fields you see, plus the owner (always the guest), the photo as a Blob and when it was added. */
export interface StoredWardrobeItem extends Omit<WardrobeItemData, 'imageUrl'> {
  uid: string;
  added: number;     // ms since 1970; the wardrobe is listed in this order
  photo?: Blob;      // missing for a piece added without a photo
  legacyImage?: string; // an old photo that wasn't a base64 data URL, kept exactly as it was
}

/** A catalogue piece you want to remember. */
export interface WishlistEntry { id?: number; uid: string; itemId: number; at: string }

class FusionDB extends Dexie {
  profiles!: Table<UserProfile, string>;
  predictions!: Table<Prediction, string>;
  corrections!: Table<Correction, number>;
  saved!: Table<StoredLook, number>;
  recent!: Table<StoredLook, number>;
  feedback!: Table<FeedbackEvent, number>;
  wardrobe!: Table<StoredWardrobeItem, string>;
  wishlist!: Table<WishlistEntry, number>;
  constructor() {
    super('fashion-fusion');
    this.version(1).stores({
      accounts: 'usernameKey, uid',
      profiles: 'uid, username',
      predictions: 'itemId, uid',
      corrections: '++id, uid, itemId',
    });
    // V2.0: sign-in email on accounts; onboarding answers on profiles. Existing data is kept as it is.
    this.version(2).stores({ accounts: 'usernameKey, uid, &email' }).upgrade(tx =>
      tx.table('profiles').toCollection().modify((p: UserProfile) => { Object.assign(p, normaliseProfile(p)); }),
    );
    // V2.1: saved looks and recently opened looks, per account. Two new tables; nothing existing changes.
    this.version(3).stores({ saved: '++id, uid, &[uid+key]', recent: '++id, uid, [uid+key]' });
    // V2.2: likes, dislikes and "not interested", per account. One new table; nothing existing changes.
    this.version(4).stores({ feedback: '++id, uid, [uid+key]' });
    // V2.3: wardrobe pieces move out of the profile into their own table, photos as Blobs instead of data URLs; a wishlist.
    // Item ids stay the same, so predictions and corrections (keyed by item id) stay linked.
    this.version(5).stores({ wardrobe: 'id, uid', wishlist: '++id, uid, &[uid+itemId]' }).upgrade(async tx => {
      const moved: StoredWardrobeItem[] = [];
      await tx.table('profiles').toCollection().modify((p: UserProfile & { wardrobe?: WardrobeItemData[] }) => {
        (p.wardrobe ?? []).forEach((w, i) => moved.push(storedFrom(w, p.uid, Number.isFinite(+w.id) && +w.id > 0 ? +w.id : i)));
        delete p.wardrobe;
      });
      await tx.table('wardrobe').bulkPut(moved);
    });
    // V2.4: an outbox of changes for a future sync server. One new table; nothing existing changes, and nothing from before is queued.
    this.version(6).stores({ outbox: '++seq, &key, uid, [uid+kind+ref]' });
    // V3.0: guest only. Every local account's data moves into the one guest space, then the accounts (names, emails, password
    // hashes) and the sync outbox are deleted. Runs once, in one transaction, before the app reads anything.
    this.version(7).stores({ accounts: null, outbox: null }).upgrade(mergeIntoGuest);
  }
}

// --- profile shape ---
export const genderFor = (c: FashionCategory): UserProfile['gender'] => (c === 'menswear' ? 'Male' : c === 'womenswear' ? 'Female' : '');
export const categoryFor = (g: UserProfile['gender']): FashionCategory => (g === 'Male' ? 'menswear' : g === 'Female' ? 'womenswear' : '');

export function emptyPreferences(category: FashionCategory = ''): Preferences {
  return { category, ageRange: '', region: '', styles: [], colours: [], sizes: { top: '', bottom: '', shoe: '' }, height: '', fit: '',
    budget: '', brands: [], occasions: [], climate: [] };
}

/** Fills in fields added after a profile was saved. A profile from before V2.0 keeps its gender, which sets its category. */
export function normaliseProfile(p: UserProfile): UserProfile {
  const base = emptyPreferences(categoryFor(p.gender));
  const prefs = { ...base, ...(p.preferences ?? {}), sizes: { ...base.sizes, ...(p.preferences?.sizes ?? {}) } };
  return { ...p, bodyProfile: p.bodyProfile ?? { bodyType: '' }, wardrobe: p.wardrobe ?? [], preferences: prefs,
    onboarding: p.onboarding ?? { done: false } };
}

// --- wardrobe photos: Blob in storage, data URL on screen ---
/** data:image/jpeg;base64,... -> Blob, byte for byte. Anything else returns null (and is kept as it was). */
export function dataUrlToBlob(url: string): Blob | null {
  const m = /^data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(url);
  if (!m) return null;
  try {
    return new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] });
  } catch {
    return null; // not valid base64: kept as the original text instead
  }
}

export async function blobToDataUrl(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${b.type};base64,${btoa(bin)}`;
}

/** The marker in a no-photo swatch, so a saved look can find the piece again after its colour or type is edited. */
export const SWATCH_MARK = 'ff-wardrobe-item:';
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** A drawn tile for a piece without a photo: its colour, with the type written on it. */
export function swatchImage(item: Pick<WardrobeItemData, 'id' | 'color' | 'name'> & { type?: string }, hex: string): string {
  const light = parseInt(hex.slice(1, 3), 16) * 0.299 + parseInt(hex.slice(3, 5), 16) * 0.587 + parseInt(hex.slice(5, 7), 16) * 0.114 > 150;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 320"><!--${SWATCH_MARK}${esc(item.id)}-->`
    + `<rect width="240" height="320" fill="${hex}"/><text x="120" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" `
    + `font-weight="600" fill="${light ? '#1d1d1f' : '#ffffff'}">${esc(item.type ?? item.name)}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
export const isSwatch = (url: string) => url.startsWith('data:image/svg+xml') && decodeURIComponent(url).includes(SWATCH_MARK);

function storedFrom(w: WardrobeItemData, uid: string, added: number): StoredWardrobeItem {
  const { imageUrl, ...fields } = w;
  const photo = imageUrl ? dataUrlToBlob(imageUrl) : null;
  return { ...fields, uid, added, ...(photo ? { photo } : imageUrl && !isSwatch(imageUrl) ? { legacyImage: imageUrl } : {}) };
}

async function toItem({ uid: _u, added: _a, photo, legacyImage, ...fields }: StoredWardrobeItem): Promise<WardrobeItemData> {
  const imageUrl = photo ? await blobToDataUrl(photo) : legacyImage ?? swatchImage(fields, hexOf(fields.color));
  return { ...fields, imageUrl };
}

/** Every piece in the wardrobe, oldest first. */
export async function listWardrobe(uid: string): Promise<WardrobeItemData[]> {
  const rows = (await db.wardrobe.where('uid').equals(uid).toArray()).sort((a, b) => a.added - b.added);
  return Promise.all(rows.map(toItem));
}

let lastAdded = 0;
/** Adds a piece, with or without a photo. Returns it as the app shows it. */
export async function addWardrobeItem(uid: string, fields: Omit<WardrobeItemData, 'id' | 'imageUrl'> & { id?: string }, photo?: Blob): Promise<WardrobeItemData> {
  lastAdded = Math.max(Date.now(), lastAdded + 1); // two pieces added in the same millisecond keep their order
  const row: StoredWardrobeItem = { ...fields, id: fields.id ?? crypto.randomUUID(), uid, added: lastAdded, ...(photo ? { photo } : {}) };
  await db.wardrobe.add(row);
  return toItem(row);
}

/** Changes a piece's details. The photo never changes. */
export async function updateWardrobeItem(id: string, patch: Partial<Omit<WardrobeItemData, 'id' | 'imageUrl'>>): Promise<WardrobeItemData | null> {
  const next = await db.transaction('rw', db.wardrobe, async () => {
    const row = await db.wardrobe.get(id);
    if (!row) return null;
    const next = { ...row, ...patch };
    for (const k of Object.keys(patch) as (keyof typeof patch)[]) if (patch[k] === undefined) delete next[k];
    await db.wardrobe.put(next);
    return next;
  });
  return next && toItem(next);
}

/** Deletes pieces. Their predictions and corrections stay: a fixed label is still good training data. */
export async function deleteWardrobeItems(ids: string[]): Promise<void> {
  await db.wardrobe.bulkDelete(ids);
}

const withWardrobe = async (p: UserProfile): Promise<UserProfile> => ({ ...normaliseProfile(p), wardrobe: await listWardrobe(p.uid) });

export const db = new FusionDB();

export const GUEST_UID = 'guest';
// Keys earlier versions kept in localStorage for sign-in and server sync; removed when the guest space opens.
const OLD_KEYS = /^fashion-fusion\.(session|server:|cursor:|lastSync:)/;

function newProfile(uid: string, username: string): UserProfile {
  return { uid, username, styleDNA: null, bodyProfile: { bodyType: '' }, gender: '', wardrobe: [], preferences: emptyPreferences(),
    onboarding: { done: false } };
}

const CHAT_KEY = 'ff-chat:'; // FusionBot's history, per space (features/FusionBot.tsx)
const storageKeys = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!);
const readChat = (k: string): unknown[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
/** FusionBot's saved chat for the guest (an array of messages), as stored. */
export const guestChat = () => readChat(CHAT_KEY + GUEST_UID);

/** Chat histories of old accounts join the guest's (theirs after it), then their keys go. */
function mergeChats(): void {
  const others = storageKeys().filter(k => k.startsWith(CHAT_KEY) && k !== CHAT_KEY + GUEST_UID);
  if (!others.length) return;
  try { localStorage.setItem(CHAT_KEY + GUEST_UID, JSON.stringify([guestChat(), ...others.map(readChat)].flat())); }
  catch (e) { console.error(e); return; } // storage full: keep them where they are rather than lose them
  for (const k of others) localStorage.removeItem(k);
}

/** The one guest space of this browser, made the first time. */
export async function openGuest(): Promise<UserProfile> {
  mergeChats();
  for (const k of storageKeys()) if (OLD_KEYS.test(k)) localStorage.removeItem(k);
  const stored = await db.profiles.get(GUEST_UID);
  if (stored) return withWardrobe(stored);
  const profile = newProfile(GUEST_UID, 'Guest');
  await db.profiles.put(stripWardrobe(profile));
  return profile;
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const p = await db.profiles.get(uid);
  return p ? withWardrobe(p) : null;
}

/** The profile without its wardrobe, which has its own table. */
const stripWardrobe = ({ wardrobe: _w, ...rest }: UserProfile) => rest as UserProfile;

/** Saves the profile's answers and settings. Wardrobe pieces are saved on their own (addWardrobeItem and friends). */
export async function saveUserProfile(profile: UserProfile): Promise<void> {
  await db.profiles.put(stripWardrobe(profile));
}

/** Shrinks a wardrobe photo to a JPEG Blob, longest side 512 px. */
export async function uploadWardrobeImage(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error("couldn't encode the photo"))), 'image/jpeg', 0.85));
}

export async function savePrediction(p: Prediction): Promise<void> {
  await db.predictions.put(p);
}

/** Records a user's fix to an item the wardrobe model labelled. Returns true when something changed. */
export async function recordCorrection(itemId: string, corrected: Correction['corrected']): Promise<boolean> {
  const p = await db.predictions.get(itemId);
  if (!p) return false;
  const same = p.predicted.name === corrected.name && p.predicted.category === corrected.category && p.predicted.color === corrected.color
    && (corrected.type === undefined || corrected.type === p.predicted.type);
  await db.corrections.where('itemId').equals(itemId).delete();
  if (!same) await db.corrections.add({ ...p, corrected, at: new Date().toISOString() });
  return !same;
}

/** The wardrobe corrections stored for one space (the guest). */
export async function getCorrections(uid: string): Promise<Correction[]> {
  return db.corrections.where('uid').equals(uid).toArray();
}

// --- saved and recent looks ---
/** The same pieces make the same look, whatever its name or description. */
export const lookKey = (look: Pick<OutfitWithImage, 'items'>) => look.items.map(i => i.image ?? i.name).join('|');

const newestFirst = (a: StoredLook, b: StoredLook) => b.at.localeCompare(a.at) || b.id! - a.id!;

export async function saveLook(uid: string, look: OutfitWithImage): Promise<void> {
  const key = lookKey(look);
  await db.transaction('rw', db.saved, async () => {
    if (await db.saved.where({ uid, key }).first()) return;
    await db.saved.add({ uid, key, look, at: new Date().toISOString() });
  });
}

export async function unsaveLook(uid: string, key: string): Promise<void> {
  await db.saved.where({ uid, key }).delete();
}

/** Newest first. */
export async function listSaved(uid: string): Promise<StoredLook[]> {
  return (await db.saved.where('uid').equals(uid).toArray()).sort(newestFirst);
}

/** Puts a look at the top of "recently viewed"; keeps the newest RECENT_LIMIT. */
export async function addRecent(uid: string, look: OutfitWithImage): Promise<void> {
  const key = lookKey(look);
  await db.transaction('rw', db.recent, async () => {
    await db.recent.where({ uid, key }).delete();
    await db.recent.add({ uid, key, look, at: new Date().toISOString() });
    const old = (await db.recent.where('uid').equals(uid).toArray()).sort(newestFirst).slice(RECENT_LIMIT);
    await db.recent.bulkDelete(old.map(r => r.id!));
  });
}

export async function listRecent(uid: string): Promise<StoredLook[]> {
  return (await db.recent.where('uid').equals(uid).toArray()).sort(newestFirst);
}

export async function clearRecent(uid: string): Promise<void> {
  await db.recent.where('uid').equals(uid).delete();
}

// --- feedback: like, dislike, not interested ---
/**
 * Records how you feel about a look or a piece. Like and dislike replace each other (the latest counts);
 * `kind: null` takes a like or dislike back. "Not interested" (hide) is kept until you reset feedback.
 */
export async function setFeedback(uid: string, e: Omit<FeedbackEvent, 'uid' | 'at' | 'id' | 'kind'> & { kind: FeedbackKind | null }): Promise<void> {
  await db.transaction('rw', db.feedback, async () => {
    if (e.kind !== 'hide') await db.feedback.where({ uid, key: e.key }).filter(x => x.kind !== 'hide').delete();
    if (e.kind) await db.feedback.add({ ...e, kind: e.kind, uid, at: new Date().toISOString() });
  });
}

export async function listFeedback(uid: string): Promise<FeedbackEvent[]> {
  return db.feedback.where('uid').equals(uid).toArray();
}

/** Forgets every like, dislike and hidden look or piece. */
export async function clearFeedback(uid: string): Promise<void> {
  await db.feedback.where('uid').equals(uid).delete();
}

// --- wishlist: catalogue pieces you want to remember ---
export async function addToWishlist(uid: string, itemId: number): Promise<void> {
  await db.transaction('rw', db.wishlist, async () => {
    if (await db.wishlist.where({ uid, itemId }).first()) return;
    await db.wishlist.add({ uid, itemId, at: new Date().toISOString() });
  });
}

export async function removeFromWishlist(uid: string, itemId: number): Promise<void> {
  await db.wishlist.where({ uid, itemId }).delete();
}

/** Newest first. */
export async function listWishlist(uid: string): Promise<WishlistEntry[]> {
  return (await db.wishlist.where('uid').equals(uid).toArray()).sort((a, b) => b.at.localeCompare(a.at) || b.id! - a.id!);
}

// --- your data ---
/** A look without its moodboard picture or your own photos (both are large data URLs), for the export file. */
const lean = (s: StoredLook) => ({ name: s.look.name, description: s.look.description, at: s.at,
  items: s.look.items.map(({ image, ...i }) => ({ ...i, ...(image && !image.startsWith('data:') ? { image } : {}) })) });

/** Everything this browser keeps, as plain JSON, FusionBot's chat included. No photos (wardrobe photos and moodboards are large). */
export async function exportUserData(uid = GUEST_UID) {
  const [profile, saved, recent, feedback, wishlist, corrections] = await Promise.all([getUserProfile(uid), listSaved(uid), listRecent(uid),
    listFeedback(uid), listWishlist(uid), getCorrections(uid)]);
  if (!profile) throw new Error('Nothing is stored in this browser yet.');
  const { wardrobe, uid: _uid, ...rest } = profile;
  return {
    exportedAt: new Date().toISOString(),
    app: 'Fashion Fusion',
    profile: rest,
    wardrobe: wardrobe.map(({ imageUrl: _photo, ...item }) => item),
    wishlist: wishlist.map(({ itemId, at }) => ({ catalogueId: itemId, at })),
    savedLooks: saved.map(lean),
    recentlyViewed: recent.map(lean),
    feedback: feedback.map(({ kind, target, at, pieces, style }) => ({ kind, target, at, style,
      pieces: pieces.map(({ image, ...p }) => ({ ...p, ...(image.startsWith('data:') ? {} : { image }) })) })),
    photoCorrections: corrections.map(({ itemId, predicted, corrected, at }) => ({ itemId, predicted, corrected, at })),
    chat: guestChat(),
  };
}

/** Deletes everything Fashion Fusion keeps in this browser: every table, and its keys in localStorage (the theme too). */
export async function deleteEverything(): Promise<void> {
  await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear(); });
  for (const k of storageKeys()) if (k.startsWith('fashion-fusion') || k.startsWith(CHAT_KEY) || k === 'theme') localStorage.removeItem(k);
}

/**
 * Schema 7: moves every local account's data into the guest space. Nothing is dropped: wardrobe pieces, predictions, corrections,
 * recently viewed and feedback keep every row (wardrobe ids are unique across the table, so two accounts never clash). A saved
 * look or wishlist piece already in the guest space is the same look or piece (same key), so it is kept once. The profile that
 * finished setup is kept, and gaps in it are filled from the others. The accounts table itself is deleted by this version.
 */
export async function mergeIntoGuest(tx: Transaction): Promise<void> {
  const profiles = tx.table<UserProfile, string>('profiles');
  const all = await profiles.toArray();
  const ordered = [...all.filter(p => p.uid === GUEST_UID), ...all.filter(p => p.uid !== GUEST_UID)];
  if (ordered.length) {
    const base = ordered.find(p => p.onboarding?.done) ?? ordered[0];
    const merged = ordered.reduce(fillGaps, base);
    await profiles.clear();
    await profiles.put({ ...merged, uid: GUEST_UID });
  }
  for (const name of ['wardrobe', 'predictions', 'corrections', 'recent', 'feedback']) {
    await tx.table(name).where('uid').notEqual(GUEST_UID).modify({ uid: GUEST_UID });
  }
  for (const [name, key] of [['saved', 'key'], ['wishlist', 'itemId']] as const) {
    const t = tx.table(name);
    const have = new Set((await t.where('uid').equals(GUEST_UID).toArray()).map(r => r[key]));
    for (const r of await t.where('uid').notEqual(GUEST_UID).sortBy('id')) {
      if (have.has(r[key])) await t.delete(r.id);
      else { have.add(r[key]); await t.update(r.id, { uid: GUEST_UID }); }
    }
  }
  await tx.table('wardrobe').toCollection().modify((w: Record<string, unknown>) => { delete w.photoV; }); // the old server's photo version
}

const empty = (v: unknown) => v === '' || v == null || (Array.isArray(v) && !v.length);
/** `a` with every empty answer taken from `b`. */
function fillGaps(a: UserProfile, b: UserProfile): UserProfile {
  if (a === b) return a;
  const pa = (a.preferences ?? {}) as unknown as Record<string, unknown>;
  const pb = (b.preferences ?? {}) as unknown as Record<string, unknown>;
  const preferences = { ...pa };
  for (const k of Object.keys(pb)) if (k !== 'sizes' && empty(pa[k])) preferences[k] = pb[k];
  const sa = (pa.sizes ?? {}) as Record<string, string>;
  const sb = (pb.sizes ?? {}) as Record<string, string>;
  preferences.sizes = { ...sb, ...Object.fromEntries(Object.entries(sa).filter(([, v]) => v)) };
  return { ...a, styleDNA: a.styleDNA ?? b.styleDNA, gender: a.gender || b.gender,
    bodyProfile: a.bodyProfile?.bodyType ? a.bodyProfile : b.bodyProfile ?? a.bodyProfile, preferences: preferences as unknown as Preferences };
}
