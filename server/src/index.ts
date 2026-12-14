// Starts the API: connects MongoDB and Redis, runs migrations, starts the email worker, listens. `npm run migrate` only migrates.
import { Redis } from 'ioredis';
import pino from 'pino';
import { loadConfig } from './config.js';
import { connectMongo, migrate } from './db.js';
import { createStore } from './store.js';
import { createStorage } from './photos.js';
import { createMailer, type Mailer } from './mail.js';
import { gemini } from './ai.js';
import { buildApp } from './app.js';

const config = loadConfig();
const log = pino({ level: config.LOG_LEVEL });
const mongo = await connectMongo(config.MONGO_URL);
const ran = await migrate(mongo.db);
if (ran.length) log.info({ ran }, 'migrations applied');
if (process.argv[2] === 'migrate') { await mongo.client.close(); process.exit(0); }

const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 2 });
const mail: Mailer = config.emailEnabled
  ? createMailer(config, config.REDIS_URL, log)
  : { async send() { throw new Error('email is not configured'); }, async close() {} };
if (!config.emailEnabled) log.warn('SMTP_HOST is not set: password reset and verification emails cannot be sent');

const app = await buildApp({ config, mongo, redis, store: createStore(mongo), storage: createStorage(config), mail,
  ai: gemini(config.GEMINI_API_KEY, config.GEMINI_MODEL, config.AI_TIMEOUT_MS) });
await app.listen({ port: config.PORT, host: config.HOST });

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sig, async () => {
    await app.close();
    await mail.close();
    redis.disconnect();
    await mongo.client.close();
    process.exit(0);
  });
}
