import { describe, expect, it } from 'vitest';
import { client, setupApp } from './helpers.js';

const ctx = setupApp({ AI_TIMEOUT_MS: '300' });
const look = { name: 'Weekend Ease', items: [{ name: 'Navy Linen Shirt' }, { name: 'Stone Chinos' }] };
const chat = { message: 'What should I wear to brunch?', local: { answer: 'Try the Weekend Ease look.', notes: [], look } };

describe('cloud AI', () => {
  it('needs a session', async () => {
    expect((await client(ctx).post('/api/ai/chat', chat)).status).toBe(401);
  });

  it('answers when Gemini gives a grounded, well-formed reply, and passes the engine results in the prompt', async () => {
    const c = client(ctx);
    await c.signup();
    let prompt = '';
    ctx.ai.reply = async p => { prompt = p; return JSON.stringify({ text: 'Wear the Navy Linen Shirt with Stone Chinos.', pieces: ['Navy Linen Shirt', 'Stone Chinos'] }); };
    const r = await c.post('/api/ai/chat', chat);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ reply: 'Wear the Navy Linen Shirt with Stone Chinos.', model: 'test-model' });
    expect(prompt).toContain('- Navy Linen Shirt');
    expect(prompt).toContain('Try the Weekend Ease look.');
    expect(await ctx.deps.mongo.history.countDocuments({ kind: 'chat', ok: true })).toBe(1);
    const d = await c.post('/api/ai/describe', { look });
    expect(d.body.data.description).toContain('Navy Linen Shirt');
  });

  it('503 without a key, so the app answers on the device', async () => {
    ctx.ai.configured = false;
    const c = client(ctx);
    await c.signup();
    expect((await c.get('/api/ai/status')).body.data).toEqual({ available: false, model: null });
    const r = await c.post('/api/ai/chat', chat);
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe('ai_unavailable');
  });

  it('503 when the settings switch is off', async () => {
    await ctx.deps.mongo.settings.updateOne({ _id: 'cloudAi' }, { $set: { value: false } });
    const c = client(ctx);
    await c.signup();
    expect((await c.post('/api/ai/chat', chat)).status).toBe(503);
  });

  it('503 on a timeout, and the call is aborted', async () => {
    const c = client(ctx);
    await c.signup();
    let aborted = false;
    ctx.ai.reply = (_p, signal) => new Promise(res => { signal.addEventListener('abort', () => { aborted = true; }); setTimeout(() => res('{}'), 2000); });
    const r = await c.post('/api/ai/chat', chat);
    expect(r.status).toBe(503);
    expect(aborted).toBe(true);
  });

  it('503 on malformed output or a piece it was not given', async () => {
    const c = client(ctx);
    await c.signup();
    for (const reply of ['not json', JSON.stringify({ text: 42 }), JSON.stringify({ text: 'Add a Gucci belt.', pieces: ['Gucci Belt'] })]) {
      ctx.ai.reply = async () => reply;
      expect((await c.post('/api/ai/chat', chat)).status, reply).toBe(503);
    }
    ctx.ai.reply = async () => { throw new Error('quota'); };
    expect((await c.post('/api/ai/describe', { look })).status).toBe(503);
    expect(await ctx.deps.mongo.history.countDocuments({ ok: false })).toBe(4);
  });

  it('is rate limited per session', async () => {
    const c = client(ctx);
    await c.signup();
    ctx.ai.reply = async () => JSON.stringify({ text: 'ok', pieces: [] });
    const codes: number[] = [];
    for (let i = 0; i < 21; i++) codes.push((await c.post('/api/ai/chat', chat)).status);
    expect(codes.filter(s => s === 200)).toHaveLength(20);
    expect(codes[20]).toBe(429);
  });
});
