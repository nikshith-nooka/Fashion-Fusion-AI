// Accounts, profiles, wardrobe photos, saved and recent looks, feedback and wardrobe corrections, stored on this device (IndexedDB via Dexie).
// Nothing leaves the browser. Same functions the app used before, with local storage underneath.
import Dexie, { type Table } from 'dexie';
import type { FashionCategory, OutfitWithImage, Preferences, UserProfile, WardrobeItemData } from '../types';
import type { FeedbackEvent, FeedbackKind } from './feedback';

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
  corrected: { name: string; category: WardrobeItemData['category']; color: string };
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

class FusionDB extends Dexie {
  accounts!: Table<Account, string>;
  profiles!: Table<UserProfile, string>;
  predictions!: Table<Prediction, string>;
  corrections!: Table<Correction, number>;
  saved!: Table<StoredLook, number>;
  recent!: Table<StoredLook, number>;
  feedback!: Table<FeedbackEvent, number>;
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

export const db = new FusionDB();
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
    await db.profiles.put(profile);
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
  const profile = stored ? normaliseProfile(stored) : newProfile(account.uid, identifier.trim(), account.email);
  return startSession(profile);
}

/** A profile without a password, for trying the app. */
export async function continueAsGuest(): Promise<UserProfile> {
  let profile = await db.profiles.get(GUEST_UID).then(p => p && normaliseProfile(p));
  if (!profile) {
    profile = newProfile(GUEST_UID, 'Guest');
    await db.profiles.put(profile);
  }
  return startSession(profile);
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  const uid = localStorage.getItem(SESSION_KEY);
  const p = uid ? await db.profiles.get(uid) : undefined;
  return p ? normaliseProfile(p) : null;
}

export async function logout(): Promise<void> {
  localStorage.removeItem(SESSION_KEY);
  emit(null);
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const p = await db.profiles.get(uid);
  return p ? normaliseProfile(p) : null;
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  await db.profiles.put(profile);
}

/** Every profile on this device, for the admin page. */
export async function getAllUsers(): Promise<UserProfile[]> {
  return (await db.profiles.toArray()).map(normaliseProfile);
}

/** Stores a wardrobe photo as a JPEG data URL (longest side 512 px) inside the profile. */
export async function uploadWardrobeImage(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

export async function savePrediction(p: Prediction): Promise<void> {
  await db.predictions.put(p);
}

/** Records a user's fix to an item the wardrobe model labelled. Returns true when something changed. */
export async function recordCorrection(itemId: string, corrected: Correction['corrected']): Promise<boolean> {
  const p = await db.predictions.get(itemId);
  if (!p) return false;
  const same = p.predicted.name === corrected.name && p.predicted.category === corrected.category && p.predicted.color === corrected.color;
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
  await db.transaction('rw', db.saved, async () => {
    if (!await db.saved.where({ uid, key }).first()) await db.saved.add({ uid, key, look, at: new Date().toISOString() });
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

/** Forgets every like, dislike and hidden look or piece for this account. */
export async function clearFeedback(uid: string): Promise<void> {
  await db.feedback.where('uid').equals(uid).delete();
}

// --- your data ---
/** A look without its moodboard picture or your own photos (both are large data URLs), for the export file. */
const lean = (s: StoredLook) => ({ name: s.look.name, description: s.look.description, at: s.at,
  items: s.look.items.map(({ image, ...i }) => ({ ...i, ...(image && !image.startsWith('data:') ? { image } : {}) })) });

/** Everything this device keeps about one account, as plain JSON. No password data and no photos. */
export async function exportUserData(uid: string) {
  const [account, profile, saved, recent, feedback] = await Promise.all([db.accounts.where('uid').equals(uid).first(), getUserProfile(uid), listSaved(uid),
    listRecent(uid), listFeedback(uid)]);
  if (!profile) throw new Error('No profile for this account on this device.');
  const { wardrobe, ...rest } = profile;
  return {
    exportedAt: new Date().toISOString(),
    app: 'Fashion Fusion',
    account: { username: profile.username, email: account?.email ?? profile.email ?? null, guest: uid === GUEST_UID },
    profile: rest,
    wardrobe: wardrobe.map(({ imageUrl: _photo, ...item }) => item),
    savedLooks: saved.map(lean),
    recentlyViewed: recent.map(lean),
    feedback: feedback.map(({ kind, target, at, pieces, style }) => ({ kind, target, at, style,
      pieces: pieces.map(({ image, ...p }) => ({ ...p, ...(image.startsWith('data:') ? {} : { image }) })) })),
  };
}

/** Deletes an account (or the guest profile) and everything stored for it on this device, then signs out. */
export async function deleteAccount(uid: string): Promise<void> {
  await db.transaction('rw', [db.accounts, db.profiles, db.saved, db.recent, db.predictions, db.corrections, db.feedback], async () => {
    await db.accounts.where('uid').equals(uid).delete();
    await db.profiles.delete(uid);
    await db.saved.where('uid').equals(uid).delete();
    await db.recent.where('uid').equals(uid).delete();
    await db.predictions.where('uid').equals(uid).delete();
    await db.corrections.where('uid').equals(uid).delete();
    await db.feedback.where('uid').equals(uid).delete();
  });
  if (localStorage.getItem(SESSION_KEY) === uid) await logout();
}
