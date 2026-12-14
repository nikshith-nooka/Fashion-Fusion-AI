// The email queue end to end: BullMQ on the test Redis, a worker, and a nodemailer transport that records instead of sending.
import nodemailer, { type SendMailOptions } from 'nodemailer';
import pino from 'pino';
import { expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { createMailer } from '../src/mail.js';

it('queues a message and the worker sends it through SMTP settings', async () => {
  const transport = nodemailer.createTransport({ jsonTransport: true });
  const sent: string[] = [];
  const orig = transport.sendMail.bind(transport);
  transport.sendMail = (async (m: SendMailOptions) => { sent.push(String(m.to)); return orig(m); }) as typeof transport.sendMail;
  const mailer = createMailer(loadConfig({ SMTP_HOST: 'smtp.test', MAIL_FROM: 'FF <ff@test>' }), process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/15',
    pino({ level: 'silent' }), transport);
  await mailer.send({ to: 'a@example.com', subject: 'Hi', text: 'Hello' });
  for (let i = 0; i < 50 && !sent.length; i++) await new Promise(r => setTimeout(r, 100));
  await mailer.close();
  expect(sent).toEqual(['a@example.com']);
});
