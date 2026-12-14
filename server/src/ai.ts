// Optional cloud AI (Gemini), server side only: the key never reaches the browser. The app sends what its on-device engine
// already found (the look it built, the style notes it retrieved) and Gemini may only rephrase that: its JSON answer lists the
// pieces it mentions, and any piece not in what we sent rejects the answer. No key, a timeout, an error or a bad answer all give
// 503 `ai_unavailable`, and the app answers on the device instead.
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import type { App, Deps } from './app.js';
import type { FastifyRequest } from 'fastify';
import { requireUser, sha256, SESSION_COOKIE } from './auth.js';
import { AppError, ok } from './http.js';

export interface CloudAI {
  model: string;
  configured: boolean;
  /** Returns the model's raw text (JSON asked for by `schema`). */
  generate(system: string, prompt: string, schema: object, signal: AbortSignal): Promise<string>;
}

export function gemini(apiKey: string | undefined, model: string, timeoutMs: number): CloudAI {
  const client = apiKey ? new GoogleGenAI({ apiKey, httpOptions: { timeout: timeoutMs } }) : null;
  return {
    model, configured: !!client,
    async generate(system, prompt, schema, signal) {
      if (!client) throw new Error('GEMINI_API_KEY is not set');
      const r = await client.models.generateContent({ model, contents: prompt,
        config: { systemInstruction: system, responseMimeType: 'application/json', responseJsonSchema: schema, temperature: 0.6, maxOutputTokens: 600, abortSignal: signal } });
      return r.text ?? '';
    },
  };
}

const Answer = z.object({ text: z.string().min(1).max(1500), pieces: z.array(z.string().max(300)).max(12) });
const ANSWER_SCHEMA = { type: 'object', properties: { text: { type: 'string' }, pieces: { type: 'array', items: { type: 'string' } } }, required: ['text', 'pieces'] };

const GROUNDING = 'You are FusionBot, the stylist in the Fashion Fusion app. Use only the facts in CONTEXT. Never invent products, brands, prices, ' +
  'links or clothing pieces: you may only name pieces listed under PIECES, spelled exactly as listed, and every piece you name must also be ' +
  'in your "pieces" array. If CONTEXT does not answer the question, say so briefly. Plain text, no markdown, under 120 words, warm and direct.';

const LookIn = z.object({ name: z.string().max(300), items: z.array(z.object({ name: z.string().max(300), description: z.string().max(1000).optional() })).max(12) });

export async function aiRoutes(app: App, d: Deps) {
  const auth = requireUser(d);
  const enabled = async () => d.ai.configured && (await d.mongo.settings.findOne({ _id: 'cloudAi' }))?.value !== false;
  // Limits run before the session is read, so they count per session cookie (or per IP without one).
  const limit = { rateLimit: { max: 20, timeWindow: '1 minute', keyGenerator: (req: FastifyRequest) => `ai:${req.cookies[SESSION_COOKIE] ? sha256(req.cookies[SESSION_COOKIE]!) : req.ip}` } };

  /** Asks the model, checks the shape and the grounding, records the call. Any failure is a 503 the app falls back on. */
  async function ask(uid: string, kind: 'chat' | 'describe', prompt: string, allowed: string[]) {
    if (!(await enabled())) throw new AppError(503, 'ai_unavailable', 'Cloud AI is not configured.');
    const ctl = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    try {
      const raw = await Promise.race([
        d.ai.generate(GROUNDING, prompt, ANSWER_SCHEMA, ctl.signal),
        new Promise<never>((_, rej) => { timer = setTimeout(() => { ctl.abort(); rej(new Error('timeout')); }, d.config.AI_TIMEOUT_MS); }),
      ]);
      const parsed = Answer.parse(JSON.parse(raw));
      const names = new Set(allowed.map(a => a.toLowerCase()));
      const stray = parsed.pieces.filter(p => !names.has(p.toLowerCase()));
      if (stray.length) throw new Error(`named pieces it was not given: ${stray.join(', ')}`);
      await d.mongo.history.insertOne({ uid, kind, model: d.ai.model, ok: true, pieces: parsed.pieces, at: new Date() });
      return parsed;
    } catch (e) {
      app.log.warn({ err: (e as Error).message, kind }, 'cloud AI failed; the app answers on the device');
      await d.mongo.history.insertOne({ uid, kind, model: d.ai.model, ok: false, pieces: [], at: new Date() });
      throw new AppError(503, 'ai_unavailable', 'Cloud AI did not answer. Answering on the device.');
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/ai/status', { schema: { tags: ['ai'], summary: 'Whether cloud AI is available' } }, async () => ok({ available: await enabled(), model: d.ai.configured ? d.ai.model : null }));

  app.post('/ai/chat', {
    preHandler: auth, config: limit,
    schema: { tags: ['ai'], summary: 'FusionBot reply, grounded in what the on-device engine found', body: z.object({
      message: z.string().min(1).max(1000),
      local: z.object({ answer: z.string().max(4000), notes: z.array(z.string().max(2000)).max(5).default([]), look: LookIn.optional() }),
      profile: z.object({ username: z.string().max(30), styleDNA: z.string().max(120).optional() }).optional(),
    }) },
  }, async req => {
    const { message, local, profile } = req.body;
    const pieces = local.look?.items.map(i => i.name) ?? [];
    const prompt = `CONTEXT\nOn-device answer: ${local.answer}\n${local.notes.length ? `Style notes:\n- ${local.notes.join('\n- ')}\n` : ''}` +
      `${local.look ? `Look "${local.look.name}"\n` : ''}PIECES\n${pieces.length ? pieces.map(p => `- ${p}`).join('\n') : '(none)'}\n` +
      `${profile ? `USER: ${profile.username}${profile.styleDNA ? `, Style DNA ${profile.styleDNA}` : ''}\n` : ''}QUESTION\n${message}`;
    const a = await ask(req.uid!, 'chat', prompt, pieces);
    return ok({ reply: a.text, pieces: a.pieces, model: d.ai.model });
  });

  app.post('/ai/describe', {
    preHandler: auth, config: limit,
    schema: { tags: ['ai'], summary: 'A short description of a look the engine built', body: z.object({ look: LookIn, occasion: z.string().max(200).optional() }) },
  }, async req => {
    const { look, occasion } = req.body;
    const pieces = look.items.map(i => i.name);
    const prompt = `CONTEXT\nLook "${look.name}"${occasion ? ` for ${occasion}` : ''}.\nPIECES\n${look.items.map(i => `- ${i.name}${i.description ? `: ${i.description}` : ''}`).join('\n')}\n` +
      'QUESTION\nIn two or three sentences, say why these pieces work together and how to wear them.';
    const a = await ask(req.uid!, 'describe', prompt, pieces);
    return ok({ description: a.text, pieces: a.pieces, model: d.ai.model });
  });
}
