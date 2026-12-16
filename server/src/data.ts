// What a user keeps, validated: the same shapes the web app stores on the device (types.ts, services/dbService.ts), so sync
// can pass them through. REST routes for profile, preferences, saved looks, feedback, wishlist and wardrobe (with photos), and
// account deletion. Every route reads the account from the session, never from the request, so nobody can reach another's data.
import { verify } from '@node-rs/argon2';
import { z } from 'zod';
import type { App, Deps } from './app.js';
import { audit, limit, requireUser, sessions, tokens, SESSION_COOKIE } from './auth.js';
import { AppError, notFound, ok, Page } from './http.js';
import type { ItemDoc, Kind } from './db.js';
import { photoKey, sanitise } from './photos.js';
import type { WriteResult } from './store.js';

const str = (max: number) => z.string().max(max);
const strs = (n: number, max = 60) => z.array(str(max)).max(n);
const Image = str(1_500_000).describe('a URL or a data: URL (a photo of your own piece)');

export const Preferences = z.object({
  category: z.enum(['menswear', 'womenswear', 'both', '']), ageRange: str(40), region: str(80), styles: strs(30), colours: strs(40),
  sizes: z.object({ top: str(20), bottom: str(20), shoe: str(20) }), height: str(10), fit: z.enum(['', 'Slim', 'Regular', 'Relaxed']),
  budget: str(40), brands: strs(60), occasions: strs(30), climate: strs(20),
});
export const Profile = z.object({
  username: z.string().trim().regex(/^[\w.\- ]{2,30}$/),
  email: str(254).optional(),
  styleDNA: z.object({ title: str(120), summary: str(2000), traits: strs(20, 120), colorPalette: z.object({ name: str(120), hexCodes: strs(12, 9) }) }).nullable(),
  bodyProfile: z.object({ bodyType: z.enum(['Hourglass', 'Pear', 'Apple', 'Rectangle', 'Inverted Triangle', '']) }),
  gender: z.enum(['Male', 'Female', 'Other', '']),
  preferences: Preferences,
  onboarding: z.object({ done: z.boolean(), skipped: z.boolean().optional() }),
});
const Piece = z.object({ name: str(300), description: str(2000), purchaseUrl: str(2000), image: Image.optional() });
const Look = z.object({ name: str(300), description: str(4000), imagePrompt: str(4000).default(''), imageUrl: str(3_000_000).default(''), items: z.array(Piece).max(12) });
export const Saved = z.object({ key: str(4096), look: Look, at: z.string().datetime() });
export const Feedback = z.object({
  key: str(4096), kind: z.enum(['like', 'dislike', 'hide']), target: z.enum(['look', 'piece']), style: str(60).optional(),
  pieces: z.array(z.object({ image: Image, colour: str(40), type: str(60), brand: str(80).optional() })).max(12),
});
export const Wishlist = z.object({ itemId: z.number().int().nonnegative(), at: z.string().datetime() });
export const Wardrobe = z.object({
  id: str(64), name: str(120), category: z.enum(['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Footwear', 'Accessory', 'Unknown']), color: str(40),
  type: str(60).optional(), size: str(20).optional(), brand: str(80).optional(), seasons: strs(4, 10).optional(), notes: str(1000).optional(),
  favourite: z.boolean().optional(), available: z.boolean().optional(), added: z.number().nonnegative(), hasPhoto: z.boolean().default(false),
  legacyImage: str(2000).optional(),
});

export const SCHEMAS: Record<Kind, z.ZodType<Record<string, unknown>>> = { profile: Profile, saved: Saved, feedback: Feedback, wishlist: Wishlist, wardrobe: Wardrobe };

/** A stored item as the API returns it. Wardrobe pieces get an authorized photo URL that changes when the photo does. */
export const view = (kind: Kind, d: ItemDoc) => ({
  ...d.data, ref: d.ref, at: d.at,
  ...(kind === 'wardrobe' ? { hasPhoto: !!d.photo, photoUrl: d.photo ? `/api/wardrobe/${encodeURIComponent(d.ref)}/photo?v=${d.photo.key.slice(-12, -4)}` : null } : {}),
});

const Ref = z.object({ ref: z.string().min(1).max(4096) });
const At = z.number().nonnegative().optional().describe('ms since 1970 when the change was made; default now. Older than the server copy = 409');

export function written(r: WriteResult) {
  if ('conflict' in r) throw new AppError(409, 'conflict', 'The server has a newer copy.', r.conflict);
  return r.doc;
}

export async function dataRoutes(app: App, d: Deps) {
  const auth = requireUser(d);
  const store = d.store;

  // --- profile and preferences (one document per account) ---
  app.get('/profile', { preHandler: auth, schema: { tags: ['profile'], summary: 'Your profile' } }, async req => {
    const doc = await store.get(req.uid!, 'profile', req.uid!);
    return ok(doc ? view('profile', doc) : null);
  });
  app.put('/profile', { preHandler: auth, schema: { tags: ['profile'], summary: 'Replace your profile', body: z.object({ profile: Profile, at: At }) } },
    async req => ok(view('profile', written(await store.put(req.uid!, 'profile', req.uid!, { ...req.body.profile, uid: req.uid }, req.body.at ?? Date.now())))));
  app.get('/preferences', { preHandler: auth, schema: { tags: ['preferences'], summary: 'Your onboarding answers' } }, async req => {
    const doc = await store.get(req.uid!, 'profile', req.uid!);
    return ok((doc?.data?.preferences as unknown) ?? null);
  });
  app.put('/preferences', { preHandler: auth, schema: { tags: ['preferences'], summary: 'Replace your onboarding answers', body: z.object({ preferences: Preferences, at: At }) } },
    async req => {
      const doc = await store.get(req.uid!, 'profile', req.uid!);
      if (!doc) throw notFound('Save a profile first.');
      const r = await store.put(req.uid!, 'profile', req.uid!, { ...doc.data, preferences: req.body.preferences }, req.body.at ?? Date.now());
      return ok(written(r).data!.preferences);
    });

  // --- saved looks, feedback, wishlist, wardrobe: list, put, delete ---
  const routes: [Kind, string, string][] = [['saved', '/saved-looks', 'saved looks'], ['feedback', '/feedback', 'feedback'],
    ['wishlist', '/wishlist', 'wishlist'], ['wardrobe', '/wardrobe', 'wardrobe']];
  for (const [kind, path, tag] of routes) {
    app.get(path, { preHandler: auth, schema: { tags: [tag], summary: `List your ${tag}, newest change first`, querystring: Page } }, async req => {
      const { items, nextCursor } = await store.list(req.uid!, kind, req.query.limit, req.query.cursor);
      return ok(items.map(i => view(kind, i)), { nextCursor });
    });
    app.put(`${path}/:ref`, { preHandler: auth, schema: { tags: [tag], summary: `Add or replace one`, params: Ref, body: z.object({ data: SCHEMAS[kind], at: At }) } },
      async req => ok(view(kind, written(await store.put(req.uid!, kind, req.params.ref, req.body.data, req.body.at ?? Date.now())))));
    app.delete(`${path}/:ref`, { preHandler: auth, schema: { tags: [tag], summary: 'Delete one', params: Ref, querystring: z.object({ at: z.coerce.number().optional() }) } },
      async req => {
        const r = await store.remove(req.uid!, kind, req.params.ref, req.query.at ?? Date.now());
        written(r);
        if ('ok' in r && r.previous?.photo) await d.storage.delete([r.previous.photo.key]);
        return ok({});
      });
  }
  app.delete('/feedback', { preHandler: auth, schema: { tags: ['feedback'], summary: 'Forget every like, dislike and hidden look' } }, async req => {
    written(await store.clearFeedback(req.uid!, Date.now()));
    return ok({});
  });

  // --- wardrobe photos ---
  app.put('/wardrobe/:ref/photo', { preHandler: auth, schema: { tags: ['wardrobe'], summary: 'Upload the photo of a piece (multipart field "photo"; JPEG, PNG or WebP)', params: Ref } },
    async req => {
      if (!(await store.get(req.uid!, 'wardrobe', req.params.ref))) throw notFound('No such wardrobe piece.');
      const file = await req.file();
      if (!file) throw new AppError(400, 'validation_error', 'Send the photo as multipart field "photo".');
      const raw = await file.toBuffer(); // throws 413 past MAX_UPLOAD_MB (multipart limits in app.ts)
      const clean = await sanitise(raw);
      const key = photoKey(req.uid!);
      await d.storage.put(key, clean, 'image/jpeg');
      const before = await store.setPhoto(req.uid!, req.params.ref, { key, type: 'image/jpeg', bytes: clean.length });
      if (!before) { await d.storage.delete([key]); throw notFound('No such wardrobe piece.'); } // deleted meanwhile
      if (before.photo) await d.storage.delete([before.photo.key]);
      const after = await store.get(req.uid!, 'wardrobe', req.params.ref);
      return ok(view('wardrobe', after!));
    });
  app.get('/wardrobe/:ref/photo', { preHandler: auth, schema: { tags: ['wardrobe'], summary: 'The photo of one of your pieces', params: Ref } },
    async (req, reply) => {
      const doc = await store.get(req.uid!, 'wardrobe', req.params.ref);
      const body = doc?.photo && await d.storage.get(doc.photo.key);
      if (!body) throw notFound('No photo.');
      return reply.type('image/jpeg').header('cache-control', 'private, max-age=31536000, immutable').header('x-content-type-options', 'nosniff').send(body);
    });

  // --- account deletion: every trace, on every store ---
  app.delete('/account', { preHandler: auth, config: limit(10, '15 minutes'), schema: { tags: ['account'], summary: 'Delete your account and all its data (needs your password)', body: z.object({ password: z.string().min(1).max(200) }) } },
    async (req, reply) => {
      const uid = req.uid!;
      const u = await d.mongo.users.findOne({ _id: uid });
      if (!u || !(await verify(u.passwordHash, req.body.password))) throw new AppError(403, 'invalid_credentials', "That password isn't right.");
      const photos = await store.deleteAllFor(uid);
      await d.storage.delete(photos);
      await Promise.all([d.mongo.syncKeys.deleteMany({ uid }), d.mongo.history.deleteMany({ uid }), d.mongo.audit.deleteMany({ uid })]);
      await d.mongo.users.deleteOne({ _id: uid });
      await sessions(d).revokeAll(uid);
      await tokens(d).revokeAll(uid);
      await audit(d, req, 'account.deleted', undefined, { photos: photos.length }); // kept without the account id
      reply.clearCookie(SESSION_COOKIE, { path: '/' });
      return ok({});
    });
}
