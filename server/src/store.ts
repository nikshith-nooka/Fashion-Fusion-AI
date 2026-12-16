// Data access for everything a user keeps (profile, saved looks, feedback, wishlist, wardrobe). REST routes and sync both
// write through here, so every write gets a change number (seq) that pulls read, and last-write-wins is checked in one place.
import type { ItemDoc, Kind, Mongo } from './db.js';
import { KINDS } from './db.js';

export type WriteResult = { ok: true; doc: ItemDoc; previous: ItemDoc | null } | { conflict: { at: number } };
export interface Change { kind: Kind; ref: string; op: 'put' | 'delete' | 'clear'; data?: unknown; at: number; seq: number }

const CLEAR_REF = '*'; // feedback "clear all" marker

export function createStore(m: Mongo) {
  const nextSeq = async (uid: string) => {
    const u = await m.users.findOneAndUpdate({ _id: uid }, { $inc: { seq: 1 } }, { returnDocument: 'after', projection: { seq: 1 } });
    if (!u) throw new Error('no such user');
    return u.seq;
  };

  /** The newest time the server already holds for this thing (a feedback clear counts for every feedback key). */
  const serverAt = async (uid: string, kind: Kind, ref: string): Promise<{ at: number; doc: ItemDoc | null }> => {
    const doc = await m.items(kind).findOne({ uid, ref });
    let at = doc?.at ?? -Infinity;
    if (kind === 'feedback' && ref !== CLEAR_REF) at = Math.max(at, (await m.items(kind).findOne({ uid, ref: CLEAR_REF }))?.at ?? -Infinity);
    return { at, doc };
  };

  async function write(uid: string, kind: Kind, ref: string, at: number, set: Pick<ItemDoc, 'data' | 'deleted'> & Partial<ItemDoc>,
    force = false): Promise<WriteResult> {
    const { at: theirs, doc: previous } = await serverAt(uid, kind, ref);
    if (theirs > at && !force) return { conflict: { at: theirs } }; // the server's copy is newer: last write wins
    // ponytail: check-then-write, so two devices writing the same thing in the same instant race; fine for one person's devices.
    const seq = await nextSeq(uid);
    const unset = set.deleted ? { $unset: { photo: '' as const } } : {}; // a deleted piece's photo file is removed by the caller
    const doc = await m.items(kind).findOneAndUpdate({ uid, ref }, { $set: { ...set, at, seq, updatedAt: new Date() }, ...unset },
      { upsert: true, returnDocument: 'after' });
    return { ok: true, doc: doc!, previous };
  }

  return {
    put: (uid: string, kind: Kind, ref: string, data: Record<string, unknown>, at: number, force = false) =>
      write(uid, kind, ref, at, { data, deleted: false }, force),

    /** Leaves a tombstone so other devices learn about the delete. */
    remove: (uid: string, kind: Kind, ref: string, at: number, force = false) => write(uid, kind, ref, at, { data: null, deleted: true }, force),

    /** Forgets every like, dislike and hide made before `at`. A newer one (from another device) stays. */
    async clearFeedback(uid: string, at: number, force = false): Promise<WriteResult> {
      const r = await write(uid, 'feedback', CLEAR_REF, at, { data: null, deleted: true }, force);
      if ('ok' in r) await m.items('feedback').deleteMany({ uid, ref: { $ne: CLEAR_REF }, at: { $lt: at } });
      return r;
    },

    /** Takes a new change number, so devices that already pulled the piece come back for its photo. */
    setPhoto: async (uid: string, ref: string, photo: NonNullable<ItemDoc['photo']>) =>
      m.items('wardrobe').findOneAndUpdate({ uid, ref, deleted: false }, { $set: { photo, seq: await nextSeq(uid), updatedAt: new Date() } }, { returnDocument: 'before' }),

    get: (uid: string, kind: Kind, ref: string) => m.items(kind).findOne({ uid, ref, deleted: false }),

    /** Newest change first; `before` is the `seq` cursor from the previous page. */
    async list(uid: string, kind: Kind, limit: number, before?: number) {
      const docs = await m.items(kind).find({ uid, deleted: false, ref: { $ne: CLEAR_REF }, ...(before ? { seq: { $lt: before } } : {}) })
        .sort({ seq: -1 }).limit(limit + 1).toArray();
      return { items: docs.slice(0, limit), nextCursor: docs.length > limit ? docs[limit - 1].seq : null };
    },

    /** Every change after `since`, oldest first, across all kinds. */
    async changesSince(uid: string, since: number, limit: number) {
      const per = await Promise.all(KINDS.map(kind => m.items(kind).find({ uid, seq: { $gt: since } }).sort({ seq: 1 }).limit(limit + 1).toArray()
        .then(docs => docs.map(d => ({ kind, d })))));
      const all = per.flat().sort((a, b) => a.d.seq - b.d.seq);
      const page = all.slice(0, limit);
      const changes: (Change & { photo?: ItemDoc['photo'] })[] = page.map(({ kind, d }) => ({
        kind, ref: d.ref, at: d.at, seq: d.seq,
        op: kind === 'feedback' && d.ref === CLEAR_REF ? 'clear' : d.deleted ? 'delete' : 'put',
        ...(d.deleted ? {} : { data: d.data }), ...(d.photo ? { photo: d.photo } : {}),
      }));
      return { changes, cursor: page.length ? page[page.length - 1].d.seq : since, hasMore: all.length > limit };
    },

    /** Every item document of this user, all kinds. Returns the wardrobe photo keys so the caller can delete the files. */
    async deleteAllFor(uid: string): Promise<string[]> {
      const photos = (await m.items('wardrobe').find({ uid, photo: { $exists: true } }, { projection: { photo: 1 } }).toArray()).map(d => d.photo!.key);
      await Promise.all(KINDS.map(k => m.items(k).deleteMany({ uid })));
      return photos;
    },
  };
}

export type Store = ReturnType<typeof createStore>;
