// Accounts, profiles, wardrobe photos and wardrobe corrections, stored on this device (IndexedDB via Dexie).
// Nothing leaves the browser. Same functions the app used before, with local storage underneath.
import Dexie, { type Table } from 'dexie';
import type { UserProfile, WardrobeItemData } from '../types';

interface Account {
  usernameKey: string; // lower-cased username, unique
  uid: string;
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

class FusionDB extends Dexie {
  accounts!: Table<Account, string>;
  profiles!: Table<UserProfile, string>;
  predictions!: Table<Prediction, string>;
  corrections!: Table<Correction, number>;
  constructor() {
    super('fashion-fusion');
    this.version(1).stores({
      accounts: 'usernameKey, uid',
      profiles: 'uid, username',
      predictions: 'itemId, uid',
      corrections: '++id, uid, itemId',
    });
  }
}

export const db = new FusionDB();
const SESSION_KEY = 'fashion-fusion.session';
const GUEST_UID = 'guest';

export class AuthError extends Error {
  constructor(public code: 'invalid-credential' | 'username-taken' | 'weak-password' | 'invalid-username', message: string) {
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

function newProfile(uid: string, username: string): UserProfile {
  return { uid, username, styleDNA: null, bodyProfile: { bodyType: '' }, gender: '', wardrobe: [] };
}

function startSession(profile: UserProfile) {
  localStorage.setItem(SESSION_KEY, profile.uid);
  emit(profile);
  return profile;
}

/** Creates a local account (username + password, hashed with PBKDF2) and an empty profile. */
export async function createUser(username: string, password: string): Promise<UserProfile> {
  const name = username.trim();
  if (!/^[\w.\- ]{2,30}$/.test(name)) throw new AuthError('invalid-username', 'Usernames are 2-30 letters, numbers, spaces, dots or dashes.');
  if (password.length < 6) throw new AuthError('weak-password', 'Password should be at least 6 characters.');
  const usernameKey = name.toLowerCase();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const account: Account = { usernameKey, uid: crypto.randomUUID(), salt: b64(salt), hash: await hashPassword(password, salt) };
  const profile = newProfile(account.uid, name);
  await db.transaction('rw', db.accounts, db.profiles, async () => {
    if (await db.accounts.get(usernameKey)) throw new AuthError('username-taken', 'A user with that username already exists. Please try logging in.');
    await db.accounts.add(account);
    await db.profiles.put(profile);
  });
  return startSession(profile);
}

/** Checks the password and opens the profile. */
export async function loginUser(username: string, password: string): Promise<UserProfile> {
  const account = await db.accounts.get(username.trim().toLowerCase());
  const bad = new AuthError('invalid-credential', 'Invalid username or password. Please try again.');
  if (!account) throw bad;
  if ((await hashPassword(password, unb64(account.salt))) !== account.hash) throw bad;
  const profile = (await db.profiles.get(account.uid)) ?? newProfile(account.uid, username.trim());
  return startSession(profile);
}

/** A profile without a password, for trying the app. */
export async function continueAsGuest(): Promise<UserProfile> {
  let profile = await db.profiles.get(GUEST_UID);
  if (!profile) {
    profile = newProfile(GUEST_UID, 'Guest');
    await db.profiles.put(profile);
  }
  return startSession(profile);
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  const uid = localStorage.getItem(SESSION_KEY);
  return uid ? ((await db.profiles.get(uid)) ?? null) : null;
}

export async function logout(): Promise<void> {
  localStorage.removeItem(SESSION_KEY);
  emit(null);
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  return (await db.profiles.get(uid)) ?? null;
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  await db.profiles.put(profile);
}

/** Every profile on this device, for the admin page. */
export async function getAllUsers(): Promise<UserProfile[]> {
  return db.profiles.toArray();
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
