// Sync with the web app's outbox (services/sync.ts there).
//   push: a batch of queued changes. Each is applied once (its idempotency key is stored), last write wins by the time the
//         change was made, and a change older than the server's copy gets `conflict` with the server's time; the app then drops
//         it, or resends with `force` when its copy is newer.
//   pull: every change after a cursor (the account's change number), oldest first, so another device can catch up.
import { z } from 'zod';
import type { App, Deps } from './app.js';
import { requireUser } from './auth.js';
import { ok } from './http.js';
import { KINDS } from './db.js';
import { SCHEMAS, view } from './data.js';

const ChangeIn = z.object({
  key: z.string().min(8).max(100), kind: z.enum(KINDS), ref: z.string().min(1).max(4096), op: z.enum(['put', 'delete', 'clear']),
  data: z.unknown().optional(), at: z.number().nonnegative(), force: z.boolean().default(false),
});
export type ChangeResult = { key: string; status: 'ok' | 'duplicate' } & { hasPhoto?: boolean }
  | { key: string; status: 'conflict'; at: number } | { key: string; status: 'invalid'; error: string };

export async function syncRoutes(app: App, d: Deps) {
  const auth = requireUser(d);
  const { store, mongo } = d;

  app.post('/sync/push', {
    preHandler: auth, bodyLimit: 8 * 1024 * 1024,
    schema: { tags: ['sync'], summary: 'Apply queued changes from a device, in order', body: z.object({ changes: z.array(ChangeIn).min(1).max(100) }) },
  }, async req => {
    const uid = req.uid!;
    const results: ChangeResult[] = [];
    for (const c of req.body.changes) {
      if (await mongo.syncKeys.findOne({ uid, key: c.key })) {
        // A resend can follow a failed photo upload, so say again whether the photo is still missing.
        const piece = c.kind === 'wardrobe' && c.op === 'put' ? await store.get(uid, 'wardrobe', c.ref) : null;
        results.push({ key: c.key, status: 'duplicate', ...(piece ? { hasPhoto: !!piece.photo } : {}) });
        continue;
      }
      let r;
      if (c.op === 'clear') {
        if (c.kind !== 'feedback') { results.push({ key: c.key, status: 'invalid', error: 'only feedback can be cleared' }); continue; }
        r = await store.clearFeedback(uid, c.at, c.force);
      } else if (c.op === 'delete') {
        r = await store.remove(uid, c.kind, c.ref, c.at, c.force);
        if ('ok' in r && r.previous?.photo) await d.storage.delete([r.previous.photo.key]);
      } else {
        if (c.kind === 'profile' && c.ref !== uid) { results.push({ key: c.key, status: 'invalid', error: 'a profile change must name your own account' }); continue; }
        const parsed = SCHEMAS[c.kind].safeParse(c.data);
        if (!parsed.success) { results.push({ key: c.key, status: 'invalid', error: parsed.error.issues.slice(0, 3).map(i => `${i.path.join('.')}: ${i.message}`).join('; ') }); continue; }
        r = await store.put(uid, c.kind, c.ref, c.kind === 'profile' ? { ...parsed.data, uid } : parsed.data, c.at, c.force);
      }
      if ('conflict' in r) { results.push({ key: c.key, status: 'conflict', at: r.conflict.at }); continue; }
      await mongo.syncKeys.updateOne({ uid, key: c.key }, { $setOnInsert: { at: new Date() } }, { upsert: true });
      results.push({ key: c.key, status: 'ok', ...(c.kind === 'wardrobe' && c.op === 'put' ? { hasPhoto: !!r.doc.photo } : {}) });
    }
    return ok({ results });
  });

  app.get('/sync/pull', {
    preHandler: auth,
    schema: { tags: ['sync'], summary: 'Changes after a cursor, oldest first', querystring: z.object({ since: z.coerce.number().int().min(0).default(0), limit: z.coerce.number().int().min(1).max(500).default(200) }) },
  }, async req => {
    const { changes, cursor, hasMore } = await store.changesSince(req.uid!, req.query.since, req.query.limit);
    return ok({
      changes: changes.map(({ photo, ...c }) => (c.kind === 'wardrobe' && c.op === 'put'
        ? { ...c, data: view('wardrobe', { ...c, uid: req.uid!, data: c.data as Record<string, unknown>, deleted: false, updatedAt: new Date(), ...(photo ? { photo } : {}) }) }
        : c)),
      cursor, hasMore,
    });
  });
}
