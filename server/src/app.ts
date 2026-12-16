// The HTTP app: security headers, CORS for the app origin only, cookies, CSRF, rate limits, request ids, JSON logs, the
// response envelope and one error handler. Routes live under /api; the OpenAPI document is at /api/docs.
import { randomUUID, timingSafeEqual } from 'node:crypto';
import Fastify, { type FastifyInstance, type FastifyBaseLogger, type RawServerDefault, type RawRequestDefaultExpression, type RawReplyDefaultExpression } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import { hasZodFastifySchemaValidationErrors, jsonSchemaTransform, serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Redis } from 'ioredis';
import type { Config } from './config.js';
import type { Mongo } from './db.js';
import type { Store } from './store.js';
import type { Storage } from './photos.js';
import type { Mailer } from './mail.js';
import type { CloudAI } from './ai.js';
import { AppError } from './http.js';
import { authRoutes, CSRF_COOKIE } from './auth.js';
import { dataRoutes } from './data.js';
import { syncRoutes } from './sync.js';
import { aiRoutes } from './ai.js';

export interface Deps { config: Config; mongo: Mongo; redis: Redis; store: Store; storage: Storage; mail: Mailer; ai: CloudAI }
export type App = FastifyInstance<RawServerDefault, RawRequestDefaultExpression, RawReplyDefaultExpression, FastifyBaseLogger, ZodTypeProvider>;

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const same = (a: string, b: string) => { const [x, y] = [Buffer.from(a), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y); };

export async function buildApp(d: Deps): Promise<App> {
  const c = d.config;
  const app = Fastify({
    logger: { level: c.LOG_LEVEL, redact: ['req.headers.cookie', 'req.headers.authorization', 'req.headers["x-csrf-token"]', 'res.headers["set-cookie"]'] },
    trustProxy: c.TRUST_PROXY,
    bodyLimit: 1024 * 1024,
    genReqId: () => randomUUID(), // never taken from the client
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(helmet, { contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, crossOriginResourcePolicy: { policy: 'same-site' } });
  await app.register(cors, { origin: c.APP_ORIGIN, credentials: true, methods: ['GET', 'POST', 'PUT', 'DELETE'], allowedHeaders: ['content-type', 'x-csrf-token'] });
  await app.register(cookie);
  await app.register(rateLimit, { global: false, redis: d.redis, nameSpace: 'rl:' });
  await app.register(multipart, { limits: { fileSize: c.MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 0, parts: 1 } });
  await app.register(swagger, {
    openapi: { info: { title: 'Fashion Fusion API', version: '2.5.0',
      description: 'JSON envelope: `{ ok: true, data, meta? }` or `{ ok: false, error: { code, message, details? }, requestId }`. Cookie sessions; send the CSRF token from GET /api/auth/csrf as `X-CSRF-Token` on unsafe methods.' } },
    transform: jsonSchemaTransform,
  });

  app.addHook('onSend', async (req, reply) => { reply.header('x-request-id', req.id); });

  // CSRF: unsafe requests must carry the double-submit token (cookie == header) and, when the browser sends one, our Origin.
  app.addHook('onRequest', async req => {
    if (!UNSAFE.has(req.method)) return;
    const origin = req.headers.origin;
    if (origin && origin !== c.APP_ORIGIN) throw new AppError(403, 'bad_origin', 'Requests must come from the app.');
    const cookieToken = req.cookies[CSRF_COOKIE];
    const header = req.headers['x-csrf-token'];
    if (!cookieToken || typeof header !== 'string' || !same(cookieToken, header)) throw new AppError(403, 'csrf', 'Missing or wrong CSRF token. Get one from GET /api/auth/csrf.');
  });

  app.setErrorHandler((err: Error, req, reply) => {
    const requestId = req.id;
    const fail = (status: number, code: string, message: string, details?: unknown) =>
      reply.code(status).send({ ok: false, error: { code, message, ...(details === undefined ? {} : { details }) }, requestId });
    if (err instanceof AppError) return fail(err.status, err.code, err.message, err.details);
    if (hasZodFastifySchemaValidationErrors(err)) {
      return fail(400, 'validation_error', 'Some fields are missing or invalid.', err.validation.map(v => ({ path: v.instancePath, message: v.message })));
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status === 429) return fail(429, 'rate_limited', 'Too many tries. Wait a little and try again.');
    if (status === 413 || (err as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') return fail(413, 'too_large', 'That is too large.');
    if (status >= 400 && status < 500) return fail(status, 'bad_request', err.message);
    req.log.error({ err }, 'unhandled error');
    return fail(500, 'internal', 'Something went wrong on our side.');
  });
  app.setNotFoundHandler((req, reply) => reply.code(404).send({ ok: false, error: { code: 'not_found', message: 'No such route.' }, requestId: req.id }));

  await app.register(async api => {
    const a = api as unknown as App;
    a.get('/health', { schema: { tags: ['health'], summary: 'Liveness and dependencies. 503 when MongoDB or Redis is down.' } }, async (_req, reply) => {
      const check = async (f: () => Promise<unknown>) => { try { await Promise.race([f(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 1500))]); return 'up' as const; } catch { return 'down' as const; } };
      const [mongo, redis] = await Promise.all([check(() => d.mongo.db.command({ ping: 1 })), check(() => d.redis.ping())]);
      const healthy = mongo === 'up' && redis === 'up';
      reply.code(healthy ? 200 : 503);
      return { ok: healthy, data: { status: healthy ? 'ok' : 'degraded', mongo, redis, email: c.emailEnabled, cloudAi: d.ai.configured } };
    });
    a.get('/docs', { schema: { hide: true } }, async () => app.swagger());
    await authRoutes(a, d);
    await dataRoutes(a, d);
    await syncRoutes(a, d);
    await aiRoutes(a, d);
  }, { prefix: '/api' });

  return app as unknown as App;
}
