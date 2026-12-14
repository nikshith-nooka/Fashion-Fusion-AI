// Wardrobe photo -> garment type, category and colour, all on the device.
// Features: DINOv2-small (public/models/dinov2-small) -> [CLS token, mean of patch tokens] = 768 numbers.
// Heads: two linear classifiers (softmax) trained on those features by ml/train_garments.py.
import type { WardrobeItemData } from '../types';

export type Category = WardrobeItemData['category'];

export interface Heads {
  dim: number;
  type: { labels: string[]; W: number[][]; b: number[] };
  category: { labels: string[]; W: number[][]; b: number[] };
  categoryOfType: Record<string, Category>;
  unsureBelow: number; // below this category confidence the item is filed as 'Unknown'
}

export interface GarmentPrediction {
  type: string;
  category: Category;
  confidence: number;
  features: number[];
}

/** CLS token plus the mean of the patch tokens, from last_hidden_state [1, tokens, hidden]. */
export function pool(hidden: Float32Array | number[], tokens: number, size: number): number[] {
  const out = new Array(size * 2).fill(0);
  for (let j = 0; j < size; j++) out[j] = hidden[j];
  for (let t = 1; t < tokens; t++) for (let j = 0; j < size; j++) out[size + j] += hidden[t * size + j];
  for (let j = 0; j < size; j++) out[size + j] /= tokens - 1;
  return out;
}

export function softmax(z: number[]): number[] {
  const m = Math.max(...z);
  const e = z.map(v => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map(v => v / s);
}

function linear(head: { W: number[][]; b: number[] }, x: number[]): number[] {
  return head.W.map((row, k) => row.reduce((acc, w, j) => acc + w * x[j], head.b[k]));
}

/** Apply both heads. The category head decides the category; the type is the best type inside that category. */
export function predict(heads: Heads, features: number[]): Omit<GarmentPrediction, 'features'> {
  const pc = softmax(linear(heads.category, features));
  const ci = pc.indexOf(Math.max(...pc));
  const category = heads.category.labels[ci] as Category;
  const pt = softmax(linear(heads.type, features));
  let best = -1, type = '';
  heads.type.labels.forEach((t, i) => {
    if (heads.categoryOfType[t] === category && pt[i] > best) { best = pt[i]; type = t; }
  });
  if (pc[ci] < heads.unsureBelow) return { type: type || 'Item', category: 'Unknown', confidence: pc[ci] };
  return { type, category, confidence: pc[ci] };
}

let loaded: Promise<{ extract: (img: unknown) => Promise<number[]>; heads: Heads }> | null = null;

function load() {
  let t0 = 0;
  loaded ??= (async () => {
    t0 = performance.now();
    const { env } = await import('./runtime');
    const { AutoProcessor, AutoModel } = await import('@huggingface/transformers');
    const [processor, model, heads] = await Promise.all([
      AutoProcessor.from_pretrained('dinov2-small'),
      AutoModel.from_pretrained('dinov2-small', { dtype: 'q8', device: 'wasm' }),
      fetch(`${env.localModelPath}garment-heads.json`).then(r => r.json() as Promise<Heads>),
    ]);
    const extract = async (img: unknown) => {
      const inputs = await processor(img);
      const { last_hidden_state: h } = await model(inputs);
      const [, tokens, size] = h.dims as number[];
      return pool(h.data as Float32Array, tokens, size);
    };
    return { extract, heads };
  })().then(m => { performance.measure('ff:photo-model-load', { start: t0 }); return m; });
  loaded.catch(() => { loaded = null; });
  return loaded;
}

export async function classifyGarment(file: Blob): Promise<GarmentPrediction> {
  const { RawImage } = await import('@huggingface/transformers');
  const { extract, heads } = await load();
  const t1 = performance.now();
  const features = await extract(await RawImage.fromBlob(file));
  performance.measure('ff:photo-classify', { start: t1 });
  return { ...predict(heads, features), features };
}

/** Pixels of a photo scaled to 64x64, for the colour reader. */
async function pixels64(file: Blob): Promise<Uint8ClampedArray> {
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, 64, 64);
  bmp.close();
  return ctx.getImageData(0, 0, 64, 64).data;
}

/**
 * Same result as before ({ name, category, color }), plus what the correction log needs.
 * The name is the colour and garment type ("Navy Blue Shirt"); an unsure guess is filed as Unknown.
 */
export async function analyzeClothingImage(file: File): Promise<Omit<WardrobeItemData, 'imageUrl' | 'id'> & { type: string; features: number[] }> {
  const { dominantColour } = await import('./colour');
  const [g, px] = await Promise.all([classifyGarment(file), pixels64(file)]);
  const color = dominantColour(px, 64, 64).name;
  const name = g.category === 'Unknown' ? `${color} Item` : `${color} ${g.type}`;
  return { name, category: g.category, color, type: g.type, features: g.features };
}
