// Every setting comes from the environment (see .env.example). Parsed once; a bad value stops the server at startup.
import { z } from 'zod';

const bool = z.enum(['true', 'false', '1', '0']).transform(v => v === 'true' || v === '1');

const Env = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** The web app's origin: the only one CORS allows, and the base of links in emails. */
  APP_ORIGIN: z.string().url().default('http://localhost:3000'),
  /** Behind a TLS-terminating proxy (Fly, Nginx): trust X-Forwarded-* so req.ip and req.protocol are the client's. */
  TRUST_PROXY: bool.default(false),
  /** Secure cookies (HTTPS only). Defaults to on in production. */
  COOKIE_SECURE: bool.optional(),
  MONGO_URL: z.string().default('mongodb://localhost:27017/fashion_fusion'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  SESSION_TTL_DAYS: z.coerce.number().positive().default(30),
  RESET_TOKEN_TTL_MIN: z.coerce.number().positive().default(60),
  VERIFY_TOKEN_TTL_HOURS: z.coerce.number().positive().default(48),
  /** Photo storage: "local" (a directory, e.g. a mounted volume) or "s3" (any S3-compatible store: AWS, Fly Tigris, MinIO). */
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(5),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default('auto'),
  S3_ENDPOINT: z.string().url().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: bool.default(false),
  /** SMTP. Without SMTP_HOST no email is sent, and the API says so. */
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: bool.default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('Fashion Fusion <no-reply@localhost>'),
  /** Optional cloud AI. Without a key the app answers on the device. */
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
});

export type Config = z.infer<typeof Env> & { cookieSecure: boolean; emailEnabled: boolean };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const blankless = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== '')); // FOO= means unset
  const c = Env.parse(blankless);
  if (c.STORAGE_DRIVER === 's3' && !c.S3_BUCKET) throw new Error('STORAGE_DRIVER=s3 needs S3_BUCKET');
  return { ...c, cookieSecure: c.COOKIE_SECURE ?? c.NODE_ENV === 'production', emailEnabled: !!c.SMTP_HOST };
}
