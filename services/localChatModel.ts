// Optional: a small instruction-tuned language model (Qwen2.5-0.5B-Instruct, Apache-2.0) that phrases FusionBot's
// answers from the retrieved style notes. Its weights (~0.5 GB) are not part of the repository; install them with
// `npm run fetch-chat-model`. Without them FusionBot answers with the notes as written.
import type { ChatSession } from './chat';

const MODEL = 'qwen2.5-0.5b-instruct';
const SYSTEM = "You are FusionBot, a witty, sharp and helpful fashion stylist. You give honest advice, sometimes with a bit of playful roasting, like a best friend with amazing taste. Keep replies to 2-4 sentences. Base your advice on the notes provided; if they don't cover the question, say so briefly.";

let available: Promise<boolean> | null = null;

export function chatModelAvailable(): Promise<boolean> {
  available ??= (async () => {
    try {
      const { env } = await import('./runtime');
      const r = await fetch(`${env.localModelPath}${MODEL}/config.json`);
      // A dev server answers unknown paths with index.html, so check that the file really is the model config.
      return r.ok && !!(await r.json().catch(() => null))?.model_type;
    } catch {
      return false;
    }
  })();
  return available;
}

type Generator = (messages: { role: string; content: string }[], opts: Record<string, unknown>) => Promise<unknown>;
let loaded: Promise<{ gen: Generator; Streamer: any; tokenizer: any }> | null = null;

function load() {
  loaded ??= (async () => {
    await import('./runtime');
    const { pipeline, TextStreamer } = await import('@huggingface/transformers');
    const webgpu = typeof navigator !== 'undefined' && 'gpu' in navigator && !!(await (navigator as any).gpu?.requestAdapter());
    const gen = await pipeline('text-generation', MODEL, webgpu ? { dtype: 'q4f16', device: 'webgpu' } : { dtype: 'q8', device: 'wasm' });
    return { gen: gen as unknown as Generator, Streamer: TextStreamer, tokenizer: (gen as any).tokenizer };
  })();
  loaded.catch(() => { loaded = null; });
  return loaded;
}

export async function* generate(session: ChatSession, message: string, notes: string[]): AsyncGenerator<string> {
  const { gen, Streamer, tokenizer } = await load();
  const p = session.profile;
  const about = [p.styleDNA ? `The user's Style DNA is ${p.styleDNA.title}.` : '', p.gender ? `Gender: ${p.gender}.` : '',
    p.bodyProfile.bodyType ? `Body type: ${p.bodyProfile.bodyType}.` : ''].filter(Boolean).join(' ');
  const messages = [
    { role: 'system', content: `${SYSTEM}\n\nNotes:\n${notes.map(n => `- ${n}`).join('\n')}${about ? `\n\n${about}` : ''}` },
    ...session.history.slice(-4).map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.content })),
    { role: 'user', content: message },
  ];
  const queue: string[] = [];
  let done = false;
  let wake: () => void = () => {};
  const streamer = new Streamer(tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: (t: string) => { queue.push(t); wake(); } });
  const run = gen(messages, { max_new_tokens: 160, do_sample: false, repetition_penalty: 1.1, streamer })
    .finally(() => { done = true; wake(); });
  while (!done || queue.length) {
    if (queue.length) yield queue.shift()!;
    else await new Promise<void>(r => { wake = r; });
  }
  await run;
}
