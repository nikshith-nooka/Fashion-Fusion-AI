// Sync for server accounts: the outbox goes up through the API (the transport services/sync.ts was built for), changes from
// other devices come down from the pull endpoint, and wardrobe photos follow their pieces. Runs while a server account is
// signed in: on sign-in, when the connection comes back, a moment after each change, and every 30 seconds.
import { useSyncExternalStore } from 'react';
import { api, apiBlob, ApiError, server, type ServerUser } from './api';
import { drain, setTransport, type Transport } from './sync';
import { setCloudAccount } from './cloudAI';
import { adoptLocalData, applyRemote, db, logout, refreshCurrentUser, startServerSession, type RemoteChange } from './dbService';

type Result = { key: string; status: 'ok' | 'duplicate'; hasPhoto?: boolean } | { key: string; status: 'conflict'; at: number } | { key: string; status: 'invalid'; error: string };

async function uploadPhoto(id: string): Promise<void> {
  const row = await db.wardrobe.get(id);
  if (!row?.photo) return;
  const form = new FormData();
  form.append('photo', row.photo, 'photo.jpg');
  const item = await api<{ photoUrl: string | null }>('PUT', `/wardrobe/${encodeURIComponent(id)}/photo`, form, 30_000);
  const v = item.photoUrl && new URL(item.photoUrl, location.origin).searchParams.get('v');
  if (v) await db.wardrobe.update(id, { photoV: v }); // our own photo: the next pull doesn't download it again
}

/** One queued change to the push endpoint. Throws on network and server errors, so drain() retries it. */
export const apiTransport: Transport = {
  async send(change, { force }) {
    const { key, kind, ref, op, data, at } = change;
    const { results: [r] } = await api<{ results: Result[] }>('POST', '/sync/push', { changes: [{ key, kind, ref, op, data, at, force }] });
    if (r.status === 'conflict') return { conflict: { at: r.at } };
    if (r.status === 'invalid') { console.warn(`The server refused a ${kind} change (${r.error}); it stays on this device only.`); return { ok: true }; }
    if (kind === 'wardrobe' && op === 'put' && r.hasPhoto === false && (data as { hasPhoto?: boolean })?.hasPhoto) await uploadPhoto(ref);
    return { ok: true };
  },
};

const cursorKey = (uid: string) => `fashion-fusion.cursor:${uid}`;

/** Brings in every change made on other devices since the last pull. Returns how many were applied. */
export async function pull(uid: string): Promise<number> {
  let since = Number(localStorage.getItem(cursorKey(uid)) ?? 0);
  let applied = 0;
  for (;;) {
    const page = await api<{ changes: (RemoteChange & { seq: number })[]; cursor: number; hasMore: boolean }>('GET', `/sync/pull?since=${since}&limit=200`);
    for (const c of page.changes) {
      let photo: { blob: Blob; v: string } | undefined;
      const url = c.kind === 'wardrobe' && c.op === 'put' ? (c.data?.photoUrl as string | null) : null;
      if (url) {
        const v = new URL(url, location.origin).searchParams.get('v') ?? '';
        const mine = await db.wardrobe.get(c.ref);
        if (mine?.photoV !== v) photo = { blob: await apiBlob(url), v };
      }
      await applyRemote(uid, c, photo);
      applied++;
    }
    since = page.cursor;
    localStorage.setItem(cursorKey(uid), String(since));
    if (!page.hasMore) return applied;
  }
}

// --- status, for Profile ---
export interface SyncStatus { state: 'off' | 'idle' | 'syncing' | 'offline' | 'error'; lastSynced: number | null; message?: string }
let status: SyncStatus = { state: 'off', lastSynced: null };
const listeners = new Set<() => void>();
const set = (s: Partial<SyncStatus>) => { status = { ...status, ...s }; listeners.forEach(l => l()); };
export const useSyncStatus = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => status);

let current: string | null = null;
let running: Promise<void> | null = null;
let again = false;

/** Pushes, then pulls. Overlapping calls run once more after the current one, never in parallel. */
export async function syncNow(): Promise<void> {
  if (!current) return;
  if (running) { again = true; return running; }
  const uid = current;
  running = (async () => {
    do {
      again = false;
      if (!navigator.onLine) { set({ state: 'offline' }); return; }
      set({ state: 'syncing' });
      try {
        await drain({ uid, retries: 1, baseDelay: 2000 });
        const applied = await pull(uid);
        if (applied) await refreshCurrentUser();
        const now = Date.now();
        localStorage.setItem(`fashion-fusion.lastSync:${uid}`, String(now));
        set({ state: 'idle', lastSynced: now, message: undefined });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) { // signed out elsewhere (sign out of all devices, password reset)
          stopSync();
          await logout();
          return;
        }
        set({ state: navigator.onLine ? 'error' : 'offline', message: e instanceof Error ? e.message : String(e) });
      }
    } while (again && current === uid);
  })().finally(() => { running = null; });
  return running;
}

let stop: (() => void) | null = null;

export function startSync(uid: string): void {
  if (current === uid) return;
  stopSync();
  current = uid;
  setTransport(apiTransport);
  setCloudAccount(true);
  set({ state: 'idle', lastSynced: Number(localStorage.getItem(`fashion-fusion.lastSync:${uid}`)) || null });
  let soon: ReturnType<typeof setTimeout> | undefined;
  const later = () => { clearTimeout(soon); soon = setTimeout(syncNow, 1500); };
  const onQueued = function (this: unknown, _k: unknown, entry: { uid: string }) { if (entry.uid === uid) later(); };
  db.outbox.hook('creating', onQueued);
  const online = () => void syncNow();
  addEventListener('online', online);
  const every = setInterval(syncNow, 30_000);
  stop = () => { db.outbox.hook('creating').unsubscribe(onQueued); removeEventListener('online', online); clearInterval(every); clearTimeout(soon); };
  void syncNow();
}

export function stopSync(): void {
  stop?.();
  stop = null;
  current = null;
  setTransport(null);
  setCloudAccount(false);
  set({ state: 'off' });
}

/**
 * Signs a server account in on this device: pulls its data first (so a second device opens with your profile and looks, not
 * onboarding), optionally moves a guest or device account's data into it once, then opens it and starts syncing.
 */
export async function openServerAccount(user: ServerUser, moveFrom?: string): Promise<void> {
  localStorage.setItem(`fashion-fusion.server:${user.id}`, user.email);
  await pull(user.id);
  if (moveFrom && moveFrom !== user.id) {
    const hasServerProfile = !!(await db.profiles.get(user.id));
    await adoptLocalData(moveFrom, user.id, hasServerProfile, user);
  }
  await startServerSession(user);
  startSync(user.id);
}

/** Signs out of the server (best effort: offline, the cookie simply expires) and closes the account on this device. */
export async function signOutServer(all = false): Promise<void> {
  try { await (all ? server.logoutAll() : server.logout()); } catch (e) { if (all) throw e; }
  stopSync();
  await logout();
}
