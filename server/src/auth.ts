// Accounts and sessions.
//   Passwords: argon2id (OWASP parameters). Sessions: a random token in an httpOnly cookie; Redis keeps only its SHA-256, so a
//   Redis dump can't be replayed. Login always issues a new token (rotation). Reset and verification tokens: random, single use,
//   expiring, stored hashed (Redis GETDEL + TTL). CSRF: double-submit token checked on every unsafe request (see app.ts).
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Algorithm, hash, verify } from '@node-rs/argon2';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App, Deps } from './app.js';
import { AppError, ok } from './http.js';
import type { UserDoc } from './db.js';

export const SESSION_COOKIE = 'ff_sid';
export const CSRF_COOKIE = 'ff_csrf';
const ARGON = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
const DUMMY_HASH = await hash('timing-equaliser', ARGON); // verified against for unknown emails, so both paths take as long

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(32).toString('base64url');

export const Email = z.string().trim().toLowerCase().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Enter an email like name@example.com.');
export const Password = z.string().min(8, 'Use at least 8 characters.').max(200);
const Username = z.string().trim().regex(/^[\w.\- ]{2,30}$/, 'Use 2 to 30 letters, numbers, spaces, dots or dashes.');

export const publicUser = (u: UserDoc) => ({ id: u._id, email: u.email, username: u.username, emailVerified: u.emailVerified, createdAt: u.createdAt });

declare module 'fastify' {
  interface FastifyRequest { uid?: string; sessionHash?: string }
}

export function sessions(d: Deps) {
  const ttl = Math.round(d.config.SESSION_TTL_DAYS * 86400);
  const r = d.redis;
  return {
    async create(uid: string) {
      const t = token();
      const h = sha256(t);
      await r.multi().set(`sess:${h}`, uid, 'EX', ttl).sadd(`usess:${uid}`, h).expire(`usess:${uid}`, ttl).exec();
      return t;
    },
    async lookup(t: string) {
      const h = sha256(t);
      const uid = await r.get(`sess:${h}`);
      return uid ? { uid, hash: h } : null;
    },
    async revoke(uid: string, h: string) {
      await r.multi().del(`sess:${h}`).srem(`usess:${uid}`, h).exec();
    },
    async revokeAll(uid: string) {
      const hs = await r.smembers(`usess:${uid}`);
      await r.del(...hs.map(h => `sess:${h}`), `usess:${uid}`);
      return hs.length;
    },
    count: (uid: string) => r.scard(`usess:${uid}`),
  };
}

/** Single-use, expiring tokens for password reset and email verification. Only the hash is stored. */
export function tokens(d: Deps) {
  const r = d.redis;
  return {
    async issue(purpose: 'reset' | 'verify', uid: string, ttlSeconds: number) {
      const t = token();
      const key = `tok:${purpose}:${sha256(t)}`;
      const res = await r.multi().set(key, uid, 'PX', Math.round(ttlSeconds * 1000)).sadd(`utok:${uid}`, key).expire(`utok:${uid}`, 86400 * 2).exec();
      if (res?.some(([err]) => err)) throw new Error('could not store the token');
      return t;
    },
    /** Returns the account id once; the token is gone after that, used or not. */
    async consume(purpose: 'reset' | 'verify', t: string) {
      const key = `tok:${purpose}:${sha256(t)}`;
      const uid = await r.getdel(key);
      if (uid) await r.srem(`utok:${uid}`, key);
      return uid;
    },
    /** Cancels every pending token, or only those of one purpose. */
    async revokeAll(uid: string, purpose = '') {
      const keys = (await r.smembers(`utok:${uid}`)).filter(k => k.startsWith(`tok:${purpose}`));
      if (keys.length) await r.multi().del(...keys).srem(`utok:${uid}`, ...keys).exec();
    },
  };
}

export function audit(d: Deps, req: FastifyRequest, event: string, uid?: string, detail?: Record<string, unknown>) {
  return d.mongo.audit.insertOne({ event, ...(uid ? { uid } : {}), ip: req.ip, ua: String(req.headers['user-agent'] ?? '').slice(0, 200),
    requestId: String(req.id), ...(detail ? { detail } : {}), at: new Date() });
}

export function cookieOptions(d: Deps) {
  return { path: '/', httpOnly: true, secure: d.config.cookieSecure, sameSite: 'lax' as const, maxAge: Math.round(d.config.SESSION_TTL_DAYS * 86400) };
}

/** Adds req.uid for a valid session; throws 401 otherwise. Use as a preHandler on every route that touches user data. */
export function requireUser(d: Deps) {
  const s = sessions(d);
  return async (req: FastifyRequest) => {
    const t = req.cookies[SESSION_COOKIE];
    const found = t ? await s.lookup(t) : null;
    if (!found) throw new AppError(401, 'unauthenticated', 'Sign in to continue.');
    req.uid = found.uid;
    req.sessionHash = found.hash;
  };
}

/** Per-route limits, counted in Redis so they hold across instances. */
export const limit = (max: number, timeWindow: string, key?: (req: FastifyRequest) => string) =>
  ({ rateLimit: { max, timeWindow, ...(key ? { keyGenerator: key } : {}) } });

export async function authRoutes(app: App, d: Deps) {
  const s = sessions(d);
  const tk = tokens(d);
  const auth = requireUser(d);

  const startSession = async (reply: FastifyReply, req: FastifyRequest, uid: string) => {
    const old = req.cookies[SESSION_COOKIE];
    if (old) { const prev = await s.lookup(old); if (prev) await s.revoke(prev.uid, prev.hash); } // rotation: the old token dies
    reply.setCookie(SESSION_COOKIE, await s.create(uid), cookieOptions(d));
  };

  const sendVerification = async (u: UserDoc) => {
    if (!d.config.emailEnabled) return false;
    const t = await tk.issue('verify', u._id, d.config.VERIFY_TOKEN_TTL_HOURS * 3600);
    await d.mail.send({ to: u.email, subject: 'Confirm your Fashion Fusion email',
      text: `Hi ${u.username},\n\nConfirm your email by opening this link:\n${d.config.APP_ORIGIN}/verify-email?token=${t}\n\nIt works once and expires in ${d.config.VERIFY_TOKEN_TTL_HOURS} hours.` });
    return true;
  };

  app.get('/auth/csrf', { schema: { tags: ['auth'], summary: 'Get a CSRF token (also set as the ff_csrf cookie). Send it as X-CSRF-Token on every POST, PUT, PATCH and DELETE.' } },
    async (req, reply) => {
      const t = req.cookies[CSRF_COOKIE] ?? token();
      reply.setCookie(CSRF_COOKIE, t, { path: '/', httpOnly: false, secure: d.config.cookieSecure, sameSite: 'strict' });
      return ok({ csrfToken: t });
    });

  app.post('/auth/signup', {
    config: limit(5, '1 hour'),
    schema: { tags: ['auth'], summary: 'Create an account and sign in', body: z.object({ email: Email, username: Username, password: Password }) },
  }, async (req, reply) => {
    const { email, username, password } = req.body;
    const now = new Date();
    const user: UserDoc = { _id: randomUUID(), email, username, passwordHash: await hash(password, ARGON), emailVerified: false, seq: 0, createdAt: now, updatedAt: now };
    try {
      await d.mongo.users.insertOne(user);
    } catch (e) {
      if ((e as { code?: number }).code === 11000) throw new AppError(409, 'email_taken', 'An account with this email already exists. Log in instead.');
      throw e;
    }
    await startSession(reply, req, user._id);
    await audit(d, req, 'signup', user._id);
    await sendVerification(user);
    reply.code(201);
    return ok({ user: publicUser(user) });
  });

  app.post('/auth/login', {
    config: limit(10, '15 minutes', req => `login:${req.ip}`),
    schema: { tags: ['auth'], summary: 'Sign in (issues a new session cookie)', body: z.object({ email: Email, password: z.string().min(1).max(200) }) },
  }, async (req, reply) => {
    const u = await d.mongo.users.findOne({ email: req.body.email });
    const good = await verify(u?.passwordHash ?? DUMMY_HASH, req.body.password);
    if (!u || !good) {
      await audit(d, req, 'login.failed', u?._id);
      throw new AppError(401, 'invalid_credentials', "That email and password don't match an account.");
    }
    await startSession(reply, req, u._id);
    await audit(d, req, 'login', u._id);
    return ok({ user: publicUser(u) });
  });

  app.get('/auth/me', { preHandler: auth, schema: { tags: ['auth'], summary: 'The signed-in account' } }, async req => {
    const u = await d.mongo.users.findOne({ _id: req.uid! });
    if (!u) throw new AppError(401, 'unauthenticated', 'Sign in to continue.');
    return ok({ user: publicUser(u), sessions: await s.count(u._id) });
  });

  app.post('/auth/logout', { preHandler: auth, schema: { tags: ['auth'], summary: 'Sign out this device' } }, async (req, reply) => {
    await s.revoke(req.uid!, req.sessionHash!);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    await audit(d, req, 'logout', req.uid);
    return ok({});
  });

  app.post('/auth/logout-all', { preHandler: auth, schema: { tags: ['auth'], summary: 'Sign out every device, this one included' } }, async (req, reply) => {
    const n = await s.revokeAll(req.uid!);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    await audit(d, req, 'logout.all', req.uid, { sessions: n });
    return ok({ revoked: n });
  });

  app.post('/auth/password/forgot', {
    config: limit(5, '1 hour', req => `forgot:${req.ip}`),
    schema: { tags: ['auth'], summary: 'Email a password reset link. Answers the same whether or not the email has an account.', body: z.object({ email: Email }) },
  }, async (req, reply) => {
    reply.code(202);
    if (!d.config.emailEnabled) {
      req.log.warn('password reset requested but email is not configured (set SMTP_HOST)');
      return ok({ emailConfigured: false });
    }
    const u = await d.mongo.users.findOne({ email: req.body.email });
    if (u) {
      const t = await tk.issue('reset', u._id, d.config.RESET_TOKEN_TTL_MIN * 60);
      await d.mail.send({ to: u.email, subject: 'Reset your Fashion Fusion password',
        text: `Hi ${u.username},\n\nSomeone (hopefully you) asked to reset your password. Open this link to choose a new one:\n${d.config.APP_ORIGIN}/reset-password?token=${t}\n\nIt works once and expires in ${d.config.RESET_TOKEN_TTL_MIN} minutes. If you didn't ask, ignore this email.` });
    }
    await audit(d, req, 'password.reset.requested', u?._id);
    return ok({ emailConfigured: true });
  });

  app.post('/auth/password/reset', {
    config: limit(10, '1 hour', req => `reset:${req.ip}`),
    schema: { tags: ['auth'], summary: 'Set a new password with a reset token. Signs out every device.', body: z.object({ token: z.string().min(20).max(200), password: Password }) },
  }, async req => {
    const uid = await tk.consume('reset', req.body.token);
    const res = uid && await d.mongo.users.updateOne({ _id: uid }, { $set: { passwordHash: await hash(req.body.password, ARGON), updatedAt: new Date() } });
    if (!uid || !res || !res.matchedCount) throw new AppError(400, 'invalid_token', 'This reset link has expired or was already used. Ask for a new one.');
    await tk.revokeAll(uid, 'reset'); // other links sent earlier stop working too
    const n = await s.revokeAll(uid);
    await audit(d, req, 'password.reset', uid, { sessionsRevoked: n });
    return ok({});
  });

  app.post('/auth/email/verify-request', { preHandler: auth, config: limit(5, '1 hour'), schema: { tags: ['auth'], summary: 'Email a verification link again' } },
    async req => {
      const u = await d.mongo.users.findOne({ _id: req.uid! });
      return ok({ emailConfigured: d.config.emailEnabled, sent: !!u && !u.emailVerified && await sendVerification(u) });
    });

  app.post('/auth/email/verify', { config: limit(10, '1 hour'), schema: { tags: ['auth'], summary: 'Confirm an email address', body: z.object({ token: z.string().min(20).max(200) }) } },
    async req => {
      const uid = await tk.consume('verify', req.body.token);
      const res = uid && await d.mongo.users.updateOne({ _id: uid }, { $set: { emailVerified: true, updatedAt: new Date() } });
      if (!uid || !res || !res.matchedCount) throw new AppError(400, 'invalid_token', 'This link has expired or was already used.');
      await audit(d, req, 'email.verified', uid);
      return ok({});
    });
}
