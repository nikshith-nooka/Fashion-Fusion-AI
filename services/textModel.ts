// Sentence embeddings with all-MiniLM-L6-v2 (public/models/minilm), run on the device.
// Used to match a mood to style archetypes, a search to a style, and a chat question to the style notes.

type Embedder = (texts: string[]) => Promise<number[][]>;
let loaded: Promise<Embedder> | null = null;

function load(): Promise<Embedder> {
  let t0 = 0;
  loaded ??= (async () => {
    t0 = performance.now();
    await import('./runtime');
    const { pipeline } = await import('@huggingface/transformers');
    const extractor = await pipeline('feature-extraction', 'minilm', { dtype: 'q8', device: 'wasm' });
    return async (texts: string[]) => {
      const out = await extractor(texts, { pooling: 'mean', normalize: true });
      return out.tolist() as number[][];
    };
  })().then(e => { performance.measure('ff:text-model-load', { start: t0 }); return e; });
  loaded.catch(() => { loaded = null; });
  return loaded;
}

/** For tests and Node scripts: use a different embedder (e.g. the Node build of the same model). */
export function setEmbedder(e: Embedder) {
  loaded = Promise.resolve(e);
}

const cache = new Map<string, number[]>();

export async function embed(texts: string[]): Promise<number[][]> {
  const missing = [...new Set(texts.filter(t => !cache.has(t)))];
  if (missing.length) {
    const e = await load();
    const t1 = performance.now();
    for (let i = 0; i < missing.length; i += 32) {
      const vecs = await e(missing.slice(i, i + 32));
      vecs.forEach((v, j) => cache.set(missing[i + j], v));
    }
    performance.measure('ff:text-embed', { start: t1 }); // load and run times, read in the browser for the README
  }
  return texts.map(t => cache.get(t)!);
}

/** Cosine similarity of two normalised vectors. */
export const cosine = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
