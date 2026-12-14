// Offline copies of the catalogue photos and the two on-device models, in Cache Storage. The service worker (vite.config.ts)
// serves both caches cache-first and fills them on first use; "Make available offline" (Profile) fills them all at once.
// The optional chat model is never cached: it is 512 MB and only on machines that ran `npm run fetch-chat-model`.

export const PHOTO_CACHE = 'ff-catalogue-photos';
export const MODEL_CACHE = 'ff-models';
/** Model files the app reads, under /models/: the text model (mood, search, chat retrieval) and the wardrobe photo model. */
export const MODEL_FILES = [
  'minilm/config.json', 'minilm/tokenizer.json', 'minilm/tokenizer_config.json', 'minilm/special_tokens_map.json', 'minilm/onnx/model_quantized.onnx',
  'dinov2-small/config.json', 'dinov2-small/preprocessor_config.json', 'dinov2-small/onnx/model_quantized.onnx', 'garment-heads.json',
];

const base = () => import.meta.env.BASE_URL;
export const photoUrls = (images: string[]) => images.map(i => `${base()}${i}`);
export async function modelUrls(): Promise<string[]> {
  const { ortFiles } = await import('./runtime');
  return [...MODEL_FILES.map(f => `${base()}models/${f}`), ...ortFiles];
}

/** Adds every URL not already in the cache, a few at a time. A failed file is counted and skipped; run it again to retry. */
export async function fillCache(name: string, urls: string[], onProgress: (done: number, total: number) => void = () => {},
  { concurrency = 6, store = caches }: { concurrency?: number; store?: CacheStorage } = {}): Promise<{ failed: number }> {
  const cache = await store.open(name);
  let next = 0, done = 0, failed = 0;
  const worker = async () => {
    while (next < urls.length) {
      const url = urls[next++];
      try { if (!await cache.match(url)) await cache.add(url); } catch { failed++; }
      onProgress(++done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, worker));
  return { failed };
}

/** How many of these URLs are in the cache. */
export async function countCached(name: string, urls: string[], store: CacheStorage = caches): Promise<number> {
  if (!await store.has(name)) return 0;
  const have = new Set((await (await store.open(name)).keys()).map(r => new URL(r.url).pathname));
  return urls.filter(u => have.has(new URL(u, 'http://x').pathname)).length;
}

/** Deletes the photo and model copies. The app itself stays installed, so it still opens. */
export async function removeOfflineCopies(store: CacheStorage = caches): Promise<void> {
  await Promise.all([store.delete(PHOTO_CACHE), store.delete(MODEL_CACHE)]);
}

export interface StorageInfo { usage: number | null; quota: number | null; persisted: boolean | null }
export async function storageInfo(): Promise<StorageInfo> {
  const s = navigator.storage;
  const [est, persisted] = await Promise.all([s?.estimate?.().catch(() => null), s?.persisted?.().catch(() => null)]);
  return { usage: est?.usage ?? null, quota: est?.quota ?? null, persisted: persisted ?? null };
}
/** Asks the browser not to clear this site's data when space runs low. Browsers decide on their own; the answer is reported as given. */
export const requestPersist = async (): Promise<boolean | null> => navigator.storage?.persist?.().catch(() => null) ?? null;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${units[i]}`;
}
