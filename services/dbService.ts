// Accounts, profiles, wardrobe pieces and photos, wishlist, saved and recent looks, feedback and wardrobe corrections, stored on this
// device (IndexedDB via Dexie).
// Nothing leaves the browser. Same functions the app used before, with local storage underneath.
import Dexie, { type Table } from 'dexie';
import type { FashionCategory, OutfitWithImage, Preferences, UserProfile, WardrobeItemData } from '../types';
import type { FeedbackEvent, FeedbackKind } from './feedback';
import { hexOf } from './colour';

interface Account {
  usernameKey: string; // lower-cased display name, unique on this device
  uid: string;
  email?: string;      // lower-cased sign-in email, unique (accounts made before V2.0 have none)
  salt: string;        // base64
  hash: string;        // base64 PBKDF2-SHA256
}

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

/** A wardrobe piece as stored: the fields you see, plus the account, the photo as a Blob and when it was added. */
export interface StoredWardrobeItem extends Omit<WardrobeItemData, 'imageUrl'> {
  uid: string;
  added: number;     // ms since 1970; the wardrobe is listed in this order
  photo?: Blob;      // missing for a piece added without a photo
  legacyImage?: string; // an old photo that wasn't a base64 data URL, kept exactly as it was
  photoV?: string;      // which server copy of the photo this is (server accounts), so a pull fetches it only when it changed
}

/** A catalogue piece you want to remember. */
export interface WishlistEntry { id?: number; uid: string; itemId: number; at: string }

/**
 * One change you made, waiting for a sync server (V2.5). `key` is an idempotency key the server can use to ignore a resend;
 * `at` (ms) is when you made the change, for last-write-wins. Only the newest pending change per thing is kept.
 */
export interface OutboxEntry {
  seq?: number;  // order of changes on this device
  key: string;
  uid: string;
  kind: 'profile' | 'saved' | 'feedback' | 'wishlist' | 'wardrobe';
  ref: string;   // which thing changed: the profile uid, a look key, a catalogue id, a wardrobe item id
  op: 'put' | 'delete' | 'clear';
  data?: unknown; // the new value for 'put' (wardrobe photos stay in the wardrobe table)
  at: number;
  attempts: number;
}

class FusionDB extends Dexie {
  accounts!: Table<Account, string>;
  profiles!: Table<UserProfile, string>;
  predictions!: Table<Prediction, string>;
  corrections!: Table<Correction, number>;
  saved!: Table<StoredLook, number>;
  recent!: Table<StoredLook, number>;
  feedback!: Table<FeedbackEvent, number>;
  wardrobe!: Table<StoredWardrobeItem, string>;
  wishlist!: Table<WishlistEntry, number>;
  outbox!: Table<OutboxEntry, number>;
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

async function toItem({ uid: _u, added: _a, photo, legacyImage, photoV: _v, ...fields }: StoredWardrobeItem): Promise<WardrobeItemData> {
  const imageUrl = photo ? await blobToDataUrl(photo) : legacyImage ?? swatchImage(fields, hexOf(fields.color));
  return { ...fields, imageUrl };
}

/** Every piece in one account's wardrobe, oldest first. */
export async function listWardrobe(uid: string): Promise<WardrobeItemData[]> {
  const rows = (await db.wardrobe.where('uid').equals(uid).toArray()).sort((a, b) => a.added - b.added);
  return Promise.all(rows.map(toItem));
}

let lastAdded = 0;
/** Adds a piece, with or without a photo. Returns it as the app shows it. */
export async function addWardrobeItem(uid: string, fields: Omit<WardrobeItemData, 'id' | 'imageUrl'> & { id?: string }, photo?: Blob): Promise<WardrobeItemData> {
  lastAdded = Math.max(Date.now(), lastAdded + 1); // two pieces added in the same millisecond keep their order
  const row: StoredWardrobeItem = { ...fields, id: fields.id ?? crypto.randomUUID(), uid, added: lastAdded, ...(photo ? { photo } : {}) };
  await db.transaction('rw', db.wardrobe, db.outbox, async () => {
    await db.wardrobe.add(row);
    await track(uid, 'wardrobe', row.id, 'put', wardrobeData(row));
  });
  return toItem(row);
}

/** Changes a piece's details. The photo never changes. */
export async function updateWardrobeItem(id: string, patch: Partial<Omit<WardrobeItemData, 'id' | 'imageUrl'>>): Promise<WardrobeItemData | null> {
  const next = await db.transaction('rw', db.wardrobe, db.outbox, async () => {
    const row = await db.wardrobe.get(id);
    if (!row) return null;
    const next = { ...row, ...patch };
    for (const k of Object.keys(patch) as (keyof typeof patch)[]) if (patch[k] === undefined) delete next[k];
    await db.wardrobe.put(next);
    await track(row.uid, 'wardrobe', id, 'put', wardrobeData(next));
    return next;
  });
  return next && toItem(next);
}

/** Deletes pieces. Their predictions and corrections stay: a fixed label is still good training data. */
export async function deleteWardrobeItems(ids: string[]): Promise<void> {
  await db.transaction('rw', db.wardrobe, db.outbox, async () => {
    for (const row of await db.wardrobe.bulkGet(ids)) if (row) await track(row.uid, 'wardrobe', row.id, 'delete');
    await db.wardrobe.bulkDelete(ids);
  });
}

const withWardrobe = async (p: UserProfile): Promise<UserProfile> => ({ ...normaliseProfile(p), wardrobe: await listWardrobe(p.uid) });

export const db = new FusionDB();

let lastAt = 0;
/** Queues a change for sync, replacing an older pending change to the same thing. Call it inside the write's transaction. */
async function track(uid: string, kind: OutboxEntry['kind'], ref: string | number, op: OutboxEntry['op'], data?: unknown): Promise<void> {
  lastAt = Math.max(Date.now(), lastAt + 1); // two changes in the same millisecond keep their order for last-write-wins
  await db.outbox.where({ uid, kind, ref: String(ref) }).delete();
  await db.outbox.add({ key: crypto.randomUUID(), uid, kind, ref: String(ref), op, ...(data === undefined ? {} : { data }), at: lastAt, attempts: 0 });
}
/** A wardrobe piece as queued: its fields, without the photo Blob. */
const wardrobeData = ({ photo, photoV: _v, ...fields }: StoredWardrobeItem) => ({ ...fields, hasPhoto: !!(photo || fields.legacyImage) });

/** Changes not yet synced, oldest first. */
export const listOutbox = (uid?: string) => (uid ? db.outbox.where('uid').equals(uid).sortBy('seq') : db.outbox.orderBy('seq').toArray());
const SESSION_KEY = 'fashion-fusion.session';
const GUEST_UID = 'guest';

export class AuthError extends Error {
  constructor(public code: 'invalid-credential' | 'username-taken' | 'weak-password' | 'invalid-username' | 'invalid-email' | 'email-taken',
              message: string) {
    super(message);
  }
}

// --- auth state: subscribers are told when someone signs in or out ---
type Listener = (profile: UserProfile | null) => void;
const listeners = new Set<Listener>();
export function onAuthChange(cb: Listener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function emit(profile: UserProfile | null) {
  listeners.forEach(l => l(profile));
}

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function hashPassword(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150_000 }, key, 256);
  return b64(bits);
}

function newProfile(uid: string, username: string, email?: string): UserProfile {
  return { uid, username, ...(email ? { email } : {}), styleDNA: null, bodyProfile: { bodyType: '' }, gender: '', wardrobe: [],
    preferences: emptyPreferences(), onboarding: { done: false } };
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function startSession(profile: UserProfile) {
  localStorage.setItem(SESSION_KEY, profile.uid);
  emit(profile);
  return profile;
}

/**
 * Creates a local account and an empty profile. The password is hashed with PBKDF2; the email is the sign-in name
 * (optional only for callers from before V2.0). Accounts live on this device until accounts move to a server.
 */
export async function createUser(username: string, password: string, email?: string): Promise<UserProfile> {
  const name = username.trim();
  const mail = email?.trim().toLowerCase();
  if (!/^[\w.\- ]{2,30}$/.test(name)) throw new AuthError('invalid-username', 'Use 2 to 30 letters, numbers, spaces, dots or dashes.');
  if (email !== undefined && !EMAIL_RE.test(mail!)) throw new AuthError('invalid-email', 'Enter an email like name@example.com.');
  if (password.length < 6) throw new AuthError('weak-password', 'Use at least 6 characters.');
  const usernameKey = name.toLowerCase();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const account: Account = { usernameKey, uid: crypto.randomUUID(), ...(mail ? { email: mail } : {}), salt: b64(salt),
    hash: await hashPassword(password, salt) };
  const profile = newProfile(account.uid, name, mail);
  await db.transaction('rw', db.accounts, db.profiles, async () => {
    if (mail && await db.accounts.where('email').equals(mail).first()) throw new AuthError('email-taken', 'An account with this email already exists on this device. Log in instead.');
    if (await db.accounts.get(usernameKey)) throw new AuthError('username-taken', 'Someone on this device already uses that name. Try another.');
    await db.accounts.add(account);
    await db.profiles.put(stripWardrobe(profile));
  });
  return startSession(profile);
}

/** Checks the password and opens the profile. Sign in with the email, or the name for accounts made before V2.0. */
export async function loginUser(identifier: string, password: string): Promise<UserProfile> {
  const key = identifier.trim().toLowerCase();
  const account = key.includes('@') ? await db.accounts.where('email').equals(key).first() : await db.accounts.get(key);
  const bad = new AuthError('invalid-credential', "That email and password don't match an account on this device.");
  if (!account) throw bad;
  if ((await hashPassword(password, unb64(account.salt))) !== account.hash) throw bad;
  const stored = await db.profiles.get(account.uid);
  const profile = stored ? await withWardrobe(stored) : newProfile(account.uid, identifier.trim(), account.email);
  return startSession(profile);
}

/** A profile without a password, for trying the app. */
export async function continueAsGuest(): Promise<UserProfile> {
  const stored = await db.profiles.get(GUEST_UID);
  let profile = stored && await withWardrobe(stored);
  if (!profile) {
    profile = newProfile(GUEST_UID, 'Guest');
    await db.profiles.put(stripWardrobe(profile));
  }
  return startSession(profile);
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  const uid = localStorage.getItem(SESSION_KEY);
  const p = uid ? await db.profiles.get(uid) : undefined;
  return p ? withWardrobe(p) : null;
}

export async function logout(): Promise<void> {
  localStorage.removeItem(SESSION_KEY);
  emit(null);
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const p = await db.profiles.get(uid);
  return p ? withWardrobe(p) : null;
}

/** The profile without its wardrobe, which has its own table. */
const stripWardrobe = ({ wardrobe: _w, ...rest }: UserProfile) => rest as UserProfile;

/** Saves the profile's answers and settings. Wardrobe pieces are saved on their own (addWardrobeItem and friends). */
export async function saveUserProfile(profile: UserProfile): Promise<void> {
  const row = stripWardrobe(profile);
  await db.transaction('rw', db.profiles, db.outbox, async () => {
    await db.profiles.put(row);
    await track(profile.uid, 'profile', profile.uid, 'put', row);
  });
}

/** Every profile on this device, with its wardrobe, for the admin page. */
export async function getAllUsers(): Promise<UserProfile[]> {
  return Promise.all((await db.profiles.toArray()).map(withWardrobe));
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

export async function getCorrections(): Promise<Correction[]> {
  return db.corrections.toArray();
}

// --- saved and recent looks ---
/** The same pieces make the same look, whatever its name or description. */
export const lookKey = (look: Pick<OutfitWithImage, 'items'>) => look.items.map(i => i.image ?? i.name).join('|');

const newestFirst = (a: StoredLook, b: StoredLook) => b.at.localeCompare(a.at) || b.id! - a.id!;

export async function saveLook(uid: string, look: OutfitWithImage): Promise<void> {
  const key = lookKey(look);
  await db.transaction('rw', db.saved, db.outbox, async () => {
    if (await db.saved.where({ uid, key }).first()) return;
    const row = { uid, key, look, at: new Date().toISOString() };
    await db.saved.add(row);
    await track(uid, 'saved', key, 'put', row);
  });
}

export async function unsaveLook(uid: string, key: string): Promise<void> {
  await db.transaction('rw', db.saved, db.outbox, async () => {
    if (await db.saved.where({ uid, key }).delete()) await track(uid, 'saved', key, 'delete');
  });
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
  await db.transaction('rw', db.feedback, db.outbox, async () => {
    if (e.kind !== 'hide') await db.feedback.where({ uid, key: e.key }).filter(x => x.kind !== 'hide').delete();
    if (e.kind) await db.feedback.add({ ...e, kind: e.kind, uid, at: new Date().toISOString() });
    // A hide sits beside a like or dislike, so it is its own thing to sync.
    await track(uid, 'feedback', e.kind === 'hide' ? `hide:${e.key}` : e.key, e.kind ? 'put' : 'delete', e.kind ? { ...e, kind: e.kind } : undefined);
  });
}

export async function listFeedback(uid: string): Promise<FeedbackEvent[]> {
  return db.feedback.where('uid').equals(uid).toArray();
}

/** Forgets every like, dislike and hidden look or piece for this account. */
export async function clearFeedback(uid: string): Promise<void> {
  await db.transaction('rw', db.feedback, db.outbox, async () => {
    await db.feedback.where('uid').equals(uid).delete();
    await db.outbox.where('uid').equals(uid).filter(x => x.kind === 'feedback').delete(); // the clear supersedes them
    await track(uid, 'feedback', '*', 'clear');
  });
}

// --- wishlist: catalogue pieces you want to remember ---
export async function addToWishlist(uid: string, itemId: number): Promise<void> {
  await db.transaction('rw', db.wishlist, db.outbox, async () => {
    if (await db.wishlist.where({ uid, itemId }).first()) return;
    const row = { uid, itemId, at: new Date().toISOString() };
    await db.wishlist.add(row);
    await track(uid, 'wishlist', itemId, 'put', row);
  });
}

export async function removeFromWishlist(uid: string, itemId: number): Promise<void> {
  await db.transaction('rw', db.wishlist, db.outbox, async () => {
    if (await db.wishlist.where({ uid, itemId }).delete()) await track(uid, 'wishlist', itemId, 'delete');
  });
}

/** Newest first. */
export async function listWishlist(uid: string): Promise<WishlistEntry[]> {
  return (await db.wishlist.where('uid').equals(uid).toArray()).sort((a, b) => b.at.localeCompare(a.at) || b.id! - a.id!);
}

// --- your data ---
/** A look without its moodboard picture or your own photos (both are large data URLs), for the export file. */
const lean = (s: StoredLook) => ({ name: s.look.name, description: s.look.description, at: s.at,
  items: s.look.items.map(({ image, ...i }) => ({ ...i, ...(image && !image.startsWith('data:') ? { image } : {}) })) });

/** Everything this device keeps about one account, as plain JSON. No password data and no photos. */
export async function exportUserData(uid: string) {
  const [account, profile, saved, recent, feedback, wishlist] = await Promise.all([db.accounts.where('uid').equals(uid).first(), getUserProfile(uid),
    listSaved(uid), listRecent(uid), listFeedback(uid), listWishlist(uid)]);
  if (!profile) throw new Error('No profile for this account on this device.');
  const { wardrobe, ...rest } = profile;
  return {
    exportedAt: new Date().toISOString(),
    app: 'Fashion Fusion',
    account: { username: profile.username, email: account?.email ?? profile.email ?? null, guest: uid === GUEST_UID },
    profile: rest,
    wardrobe: wardrobe.map(({ imageUrl: _photo, ...item }) => item),
    wishlist: wishlist.map(({ itemId, at }) => ({ catalogueId: itemId, at })),
    savedLooks: saved.map(lean),
    recentlyViewed: recent.map(lean),
    feedback: feedback.map(({ kind, target, at, pieces, style }) => ({ kind, target, at, style,
      pieces: pieces.map(({ image, ...p }) => ({ ...p, ...(image.startsWith('data:') ? {} : { image }) })) })),
  };
}

/** Deletes an account (or the guest profile) and everything stored for it on this device, then signs out. */
export async function deleteAccount(uid: string): Promise<void> {
  // Pending changes go too: there is nothing left on this device to sync. A server account is deleted on the server first (Profile).
  await db.transaction('rw', [db.accounts, db.profiles, db.saved, db.recent, db.predictions, db.corrections, db.feedback, db.wardrobe, db.wishlist, db.outbox], async () => {
    await db.accounts.where('uid').equals(uid).delete();
    await db.profiles.delete(uid);
    await db.saved.where('uid').equals(uid).delete();
    await db.recent.where('uid').equals(uid).delete();
    await db.predictions.where('uid').equals(uid).delete();
    await db.corrections.where('uid').equals(uid).delete();
    await db.feedback.where('uid').equals(uid).delete();
    await db.wardrobe.where('uid').equals(uid).delete();
    await db.wishlist.where('uid').equals(uid).delete();
    await db.outbox.where('uid').equals(uid).delete();
  });
  localStorage.removeItem(SERVER_KEY + uid);
  if (localStorage.getItem(SESSION_KEY) === uid) await logout();
}

// --- server accounts (V2.5) ---
// A server account has no password on this device: the server checks it and keeps a copy of everything. Its data is stored here
// under the server's account id, exactly like a device account's, so every screen and the offline mode work the same.
const SERVER_KEY = 'fashion-fusion.server:';
export type AccountKind = 'guest' | 'device' | 'server';
export const accountKind = (uid: string): AccountKind => (uid === GUEST_UID ? 'guest' : localStorage.getItem(SERVER_KEY + uid) ? 'server' : 'device');

/** Opens a server account on this device (after the server signed you in and its data was pulled). */
export async function startServerSession(user: { id: string; username: string; email: string }): Promise<UserProfile> {
  localStorage.setItem(SERVER_KEY + user.id, user.email);
  const stored = await db.profiles.get(user.id);
  let profile = stored && await withWardrobe(stored);
  if (!profile) {
    profile = newProfile(user.id, user.username, user.email);
    await db.profiles.put(stripWardrobe(profile)); // not queued: the server made this account, a first save from the app syncs it
  }
  return startSession(profile);
}

/** Tells the screens the current profile changed underneath them (a sync brought in changes from another device). */
export async function refreshCurrentUser(): Promise<void> {
  const p = await getCurrentUser();
  if (p) emit(p);
}

/** A change from the server, as the pull endpoint gives it. */
export interface RemoteChange { kind: OutboxEntry['kind']; ref: string; op: OutboxEntry['op']; data?: Record<string, unknown>; at: number }

/**
 * Applies one change pulled from the server, without queueing it again. A newer change of ours still waiting to be sent wins
 * (it will overwrite the server's copy). `photo` is the wardrobe photo, fetched beforehand (a fetch can't run inside the transaction).
 */
export async function applyRemote(uid: string, c: RemoteChange, photo?: { blob: Blob; v: string }): Promise<void> {
  await db.transaction('rw', [db.profiles, db.saved, db.feedback, db.wishlist, db.wardrobe, db.outbox], async () => {
    const pending = await db.outbox.where({ uid, kind: c.kind, ref: c.ref }).first();
    if (pending && pending.at >= c.at) return;
    const d = c.data ?? {};
    const iso = new Date(c.at).toISOString();
    switch (c.kind) {
      case 'profile':
        if (c.op === 'put') await db.profiles.put(stripWardrobe(normaliseProfile({ ...(d as unknown as UserProfile), uid })));
        break;
      case 'saved':
        await db.saved.where({ uid, key: c.ref }).delete();
        if (c.op === 'put') await db.saved.add({ uid, key: c.ref, look: d.look as OutfitWithImage, at: String(d.at ?? iso) });
        break;
      case 'feedback': {
        if (c.op === 'clear') { await db.feedback.where('uid').equals(uid).filter(f => f.at < iso).delete(); break; }
        const hide = c.ref.startsWith('hide:');
        const key = hide ? c.ref.slice(5) : c.ref;
        await db.feedback.where({ uid, key }).filter(f => (f.kind === 'hide') === hide).delete();
        if (c.op === 'put') await db.feedback.add({ ...(d as unknown as FeedbackEvent), uid, key, at: iso });
        break;
      }
      case 'wishlist':
        await db.wishlist.where({ uid, itemId: +c.ref }).delete();
        if (c.op === 'put') await db.wishlist.add({ uid, itemId: +c.ref, at: String(d.at ?? iso) });
        break;
      case 'wardrobe': {
        const mine = await db.wardrobe.get(c.ref);
        if (mine && mine.uid !== uid) return; // an id clash with another account on this device: never touch theirs
        if (c.op === 'delete') { await db.wardrobe.delete(c.ref); break; }
        const { hasPhoto, photoUrl: _u, ref: _r, at: _a, uid: _o, ...fields } = d as Record<string, unknown>;
        const row = { ...(fields as unknown as StoredWardrobeItem), id: c.ref, uid };
        if (photo) Object.assign(row, { photo: photo.blob, photoV: photo.v });
        else if (hasPhoto && mine?.photo) Object.assign(row, { photo: mine.photo, photoV: mine.photoV });
        await db.wardrobe.put(row);
        break;
      }
    }
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * First sign-in to a server account from a guest or device account: moves everything the old account keeps on this device to
 * the server account and queues all of it for upload, once. The same look, wishlist piece or like already on the server is kept
 * once (same key), so nothing is duplicated. A profile already on the server wins over this device's. The device account and its
 * password are removed: from now on you sign in with the server account.
 */
export async function adoptLocalData(fromUid: string, toUid: string, keepServerProfile: boolean, names: { username: string; email: string }): Promise<void> {
  const tables = [db.accounts, db.profiles, db.saved, db.recent, db.feedback, db.wishlist, db.wardrobe, db.predictions, db.corrections, db.outbox];
  await db.transaction('rw', tables, async () => {
    await db.outbox.where('uid').equals(fromUid).delete(); // superseded by the full upload below
    const old = await db.profiles.get(fromUid);
    await db.profiles.delete(fromUid);
    if (old && !keepServerProfile) {
      const merged = { ...old, uid: toUid, username: names.username, email: names.email }; // the server account's name and email
      await db.profiles.put(merged);
      await track(toUid, 'profile', toUid, 'put', stripWardrobe(merged));
    }
    for (const s of await db.saved.where('uid').equals(fromUid).toArray()) {
      await db.saved.delete(s.id!);
      if (await db.saved.where({ uid: toUid, key: s.key }).first()) continue;
      const { id: _id, ...row } = { ...s, uid: toUid };
      await db.saved.add(row);
      await track(toUid, 'saved', s.key, 'put', row);
    }
    await db.recent.where('uid').equals(fromUid).modify({ uid: toUid }); // recently viewed stays on the device
    for (const f of await db.feedback.where('uid').equals(fromUid).toArray()) {
      await db.feedback.delete(f.id!);
      const { id: _id, uid: _u, at: _a, ...e } = f;
      await db.feedback.add({ ...e, uid: toUid, at: f.at });
      await track(toUid, 'feedback', f.kind === 'hide' ? `hide:${f.key}` : f.key, 'put', e);
    }
    for (const w of await db.wishlist.where('uid').equals(fromUid).toArray()) {
      await db.wishlist.delete(w.id!);
      if (await db.wishlist.where({ uid: toUid, itemId: w.itemId }).first()) continue;
      const row = { uid: toUid, itemId: w.itemId, at: w.at };
      await db.wishlist.add(row);
      await track(toUid, 'wishlist', w.itemId, 'put', row);
    }
    for (const w of await db.wardrobe.where('uid').equals(fromUid).toArray()) {
      // Old pieces have small numeric ids ("1", "2") that would clash across devices on the server: they get a fresh id.
      const id = UUID_RE.test(w.id) ? w.id : crypto.randomUUID();
      await db.wardrobe.delete(w.id);
      const row = { ...w, id, uid: toUid };
      delete row.photoV;
      await db.wardrobe.put(row);
      if (id !== w.id) {
        await db.predictions.where('itemId').equals(w.id).modify({ itemId: id });
        await db.corrections.where('itemId').equals(w.id).modify({ itemId: id });
      }
      await track(toUid, 'wardrobe', id, 'put', wardrobeData(row));
    }
    await db.predictions.where('uid').equals(fromUid).modify({ uid: toUid });
    await db.corrections.where('uid').equals(fromUid).modify({ uid: toUid });
    await db.accounts.where('uid').equals(fromUid).delete();
  });
}
