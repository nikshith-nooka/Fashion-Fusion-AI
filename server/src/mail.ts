// Email through SMTP (nodemailer), sent from a BullMQ queue so a slow mail server never holds up a request and failed sends are
// retried. Without SMTP_HOST nothing is queued and callers say "email is not configured"; nothing pretends to send.
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import nodemailer, { type Transporter } from 'nodemailer';
import type { Config } from './config.js';
import type { FastifyBaseLogger } from 'fastify';

export interface Mail { to: string; subject: string; text: string }
export interface Mailer { send(m: Mail): Promise<void>; close(): Promise<void> }

const QUEUE = 'email';

export function smtpTransport(c: Config): Transporter {
  return nodemailer.createTransport({ host: c.SMTP_HOST, port: c.SMTP_PORT, secure: c.SMTP_SECURE,
    ...(c.SMTP_USER ? { auth: { user: c.SMTP_USER, pass: c.SMTP_PASS } } : {}) });
}

/** The queue, plus a worker in this process. ponytail: run the worker separately if email volume ever matters. */
export function createMailer(c: Config, redisUrl: string, log: FastifyBaseLogger, transport: Transporter = smtpTransport(c)): Mailer {
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null }); // BullMQ blocks on Redis; it needs unlimited retries
  const queue = new Queue<Mail>(QUEUE, { connection, defaultJobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: true, removeOnFail: 100 } });
  const worker = new Worker<Mail>(QUEUE, async job => {
    await transport.sendMail({ from: c.MAIL_FROM, ...job.data });
  }, { connection });
  // Never log the body: it holds a reset link.
  worker.on('failed', (job, err) => log.error({ err: err.message, attempts: job?.attemptsMade }, 'email send failed'));
  return {
    async send(m) { await queue.add('send', m); },
    async close() { await worker.close(); await queue.close(); connection.disconnect(); },
  };
}
