// Sends queued changes (the outbox in dbService) to a sync server, oldest first. When a server account is signed in,
// services/serverSync.ts calls setTransport() with the API; otherwise nothing is sent and every change stays on this device.
import { db, type OutboxEntry } from './dbService';

/** What the server said about one change. A conflict carries the time of the server's own copy. */
export type SendResult = { ok: true } | { conflict: { at: number } };

export interface Transport {
  /** Sends one change. `force` asks the server to overwrite its copy (ours is newer). Throw on a network or server error. */
  send(change: OutboxEntry, opts: { force: boolean }): Promise<SendResult>;
}

let transport: Transport | null = null;
export const setTransport = (t: Transport | null) => { transport = t; };
export const syncConfigured = () => transport !== null;

export interface DrainOptions {
  transport?: Transport;
  retries?: number;   // tries per change in one drain, after the first
  baseDelay?: number; // ms; doubles after each failure
  sleep?: (ms: number) => Promise<void>;
  uid?: string;       // only this account's changes (the signed-in server account); default every queued change
}

export interface DrainResult {
  sent: number;
  superseded: OutboxEntry[]; // the server had a newer copy (last write wins), so ours was dropped
  pending: number;           // still queued: no server, or it kept failing
}

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/**
 * Sends every queued change in order. A change that keeps failing stops the drain, so later changes never overtake it.
 * On a conflict the newer write wins: ours is resent with `force`, or dropped if the server's copy is newer.
 */
export async function drain({ transport: t = transport ?? undefined, retries = 4, baseDelay = 1000, sleep = wait, uid }: DrainOptions = {}): Promise<DrainResult> {
  const result: DrainResult = { sent: 0, superseded: [], pending: 0 };
  const queue = () => (uid ? db.outbox.where('uid').equals(uid) : db.outbox.toCollection());
  if (!t) return { ...result, pending: await queue().count() };
  for (;;) {
    const next = uid ? (await queue().sortBy('seq'))[0] : await db.outbox.orderBy('seq').first();
    if (!next) break;
    let done = false;
    for (let attempt = 0; attempt <= retries && !done; attempt++) {
      if (attempt) await sleep(baseDelay * 2 ** (attempt - 1));
      try {
        const r = await t.send(next, { force: false });
        if ('ok' in r) result.sent++;
        else if (r.conflict.at > next.at) result.superseded.push(next);
        else if ('ok' in await t.send(next, { force: true })) result.sent++;
        else throw new Error('the server refused a forced write');
        done = true;
      } catch {
        await db.outbox.update(next.seq!, { attempts: next.attempts + attempt + 1 });
      }
    }
    if (!done) break;
    await db.outbox.delete(next.seq!);
  }
  return { ...result, pending: await queue().count() };
}
