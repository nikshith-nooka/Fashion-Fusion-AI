// Offline copies (services/offline.ts) against an in-memory Cache Storage, and the service worker routes in vite.config.ts.
import { describe, expect, it } from 'vitest';
import { MODEL_CACHE, MODEL_FILES, PHOTO_CACHE, countCached, fillCache, formatBytes, photoUrls, removeOfflineCopies } from '../services/offline';
import catalog from '../data/catalog.json';
import { runtimeCaching as routes } from '../vite.config';

/** Just enough of CacheStorage: open, has, delete; caches with match, add and keys. `fail` URLs reject like a network error. */
function fakeCaches(fail = new Set<string>()) {
  const stores = new Map<string, Map<string, string>>();
  let fetches = 0;
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    return {
      match: async (u: string) => m.get(u),
      add: async (u: string) => { fetches++; if (fail.has(u)) throw new TypeError('Failed to fetch'); m.set(u, 'body'); },
      keys: async () => [...m.keys()].map(u => ({ url: new URL(u, 'http://localhost').href })),
    };
  };
  const store = { open, has: async (n: string) => stores.has(n), delete: async (n: string) => stores.delete(n) } as unknown as CacheStorage;
  return { store, stores, fetches: () => fetches };
}

describe('offline copies', () => {
  it('a URL for every catalogue photo', () => {
    const urls = photoUrls(catalog.map(i => i.image));
    expect(urls).toHaveLength(1904);
    expect(new Set(urls).size).toBe(1904);
    expect(urls.every(u => /^\/catalog\/\d+\.jpg$/.test(u))).toBe(true);
  });

  it('fills a cache with progress, skips what is already there, and counts failures without stopping', async () => {
    const urls = Array.from({ length: 25 }, (_, i) => `/catalog/${i}.jpg`);
    const c = fakeCaches(new Set(['/catalog/3.jpg', '/catalog/17.jpg']));
    const seen: number[] = [];
    expect(await fillCache(PHOTO_CACHE, urls, d => seen.push(d), { store: c.store, concurrency: 4 })).toEqual({ failed: 2 });
    expect(seen).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    expect(await countCached(PHOTO_CACHE, urls, c.store)).toBe(23);
    const before = c.fetches();
    await fillCache(PHOTO_CACHE, urls, undefined, { store: c.store }); // a second run fetches only what is missing
    expect(c.fetches() - before).toBe(2);
  });

  it('counts by path, and an absent cache as empty', async () => {
    const c = fakeCaches();
    expect(await countCached(MODEL_CACHE, ['/models/minilm/config.json'], c.store)).toBe(0);
    await fillCache(MODEL_CACHE, ['/models/minilm/config.json'], undefined, { store: c.store });
    expect(await countCached(MODEL_CACHE, ['/models/minilm/config.json', '/models/x.json'], c.store)).toBe(1);
  });

  it('removes photo and model copies and nothing else', async () => {
    const c = fakeCaches();
    for (const n of [PHOTO_CACHE, MODEL_CACHE, 'workbox-precache-v2']) await fillCache(n, ['/a'], undefined, { store: c.store });
    await removeOfflineCopies(c.store);
    expect([...c.stores.keys()]).toEqual(['workbox-precache-v2']); // the app shell stays, so the app still opens
  });

  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(92 * 1024 * 1024)).toBe('92 MB');
    expect(formatBytes(3.2 * 1024 ** 3)).toBe('3.2 GB');
  });
});

describe('service worker routes', () => {
  const cacheFor = (path: string) => routes.find(r => (r.urlPattern as RegExp).test(`http://localhost${path}`))?.options?.cacheName;

  it('photos and models go to their caches; the optional chat model never does', () => {
    expect(cacheFor('/catalog/1794.jpg')).toBe(PHOTO_CACHE);
    for (const f of MODEL_FILES) expect(cacheFor(`/models/${f}`)).toBe(MODEL_CACHE);
    expect(cacheFor('/assets/ort-wasm-simd-threaded.asyncify-CxOG5pUO.wasm')).toBe(MODEL_CACHE);
    expect(cacheFor('/models/qwen2.5-0.5b-instruct/onnx/model_quantized.onnx')).toBeUndefined();
    expect(cacheFor('/assets/index-abc.js')).toBeUndefined(); // precached instead
  });

  it('the photo cache holds the whole catalogue', () => {
    expect(routes.find(r => r.options?.cacheName === PHOTO_CACHE)!.options!.expiration!.maxEntries).toBeGreaterThanOrEqual(catalog.length);
  });
});
