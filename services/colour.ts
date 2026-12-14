// Colour names, dominant-colour extraction and the colour-pairing rule used by the stylist.
// Pure functions: they run the same in the browser and in Node (scripts/eval_colour.ts measures them).

export interface NamedColour {
  name: string;
  rgb: [number, number, number];
  family: string; // coarse group used for pairing and for the "same family" accuracy
  neutral: boolean;
  also?: [number, number, number][]; // extra reference shades for matching photos (e.g. light blue -> Blue)
}

// The catalogue's colour vocabulary (Fashion Product Images "baseColour"), with a reference RGB for each.
// Reference shades for black, charcoal, navy and the light tints were moved towards how those colours look in
// product photos (black fabric photographs as a dark grey); tuned on the validation photos, see MODEL_CARD_WARDROBE.md.
export const COLOURS: NamedColour[] = [
  { name: 'Black', rgb: [28, 28, 30], family: 'black', neutral: true, also: [[48, 48, 52]] },
  { name: 'Charcoal', rgb: [84, 86, 92], family: 'black', neutral: true },
  { name: 'Grey', rgb: [128, 128, 132], family: 'grey', neutral: true },
  { name: 'Silver', rgb: [192, 192, 196], family: 'grey', neutral: true },
  { name: 'White', rgb: [245, 245, 245], family: 'white', neutral: true, also: [[218, 218, 222]] },
  { name: 'Off White', rgb: [236, 232, 220], family: 'white', neutral: true },
  { name: 'Cream', rgb: [238, 226, 196], family: 'beige', neutral: true },
  { name: 'Beige', rgb: [212, 192, 160], family: 'beige', neutral: true },
  { name: 'Khaki', rgb: [180, 165, 120], family: 'beige', neutral: true },
  { name: 'Tan', rgb: [190, 150, 105], family: 'brown', neutral: true },
  { name: 'Brown', rgb: [110, 72, 45], family: 'brown', neutral: true, also: [[72, 54, 44]] },
  { name: 'Coffee Brown', rgb: [75, 52, 38], family: 'brown', neutral: true },
  { name: 'Navy Blue', rgb: [32, 40, 78], family: 'navy', neutral: true, also: [[45, 52, 80]] },
  { name: 'Blue', rgb: [50, 100, 185], family: 'blue', neutral: false, also: [[150, 180, 220], [70, 90, 130]] },
  { name: 'Turquoise Blue', rgb: [40, 175, 190], family: 'blue', neutral: false },
  { name: 'Teal', rgb: [20, 120, 120], family: 'green', neutral: false },
  { name: 'Sea Green', rgb: [70, 165, 120], family: 'green', neutral: false },
  { name: 'Green', rgb: [40, 130, 60], family: 'green', neutral: false, also: [[150, 200, 160], [40, 80, 50]] },
  { name: 'Olive', rgb: [100, 105, 50], family: 'olive', neutral: true },
  { name: 'Lime Green', rgb: [160, 205, 60], family: 'green', neutral: false },
  { name: 'Yellow', rgb: [240, 205, 50], family: 'yellow', neutral: false },
  { name: 'Mustard', rgb: [200, 155, 40], family: 'yellow', neutral: false },
  { name: 'Gold', rgb: [200, 165, 80], family: 'yellow', neutral: false },
  { name: 'Orange', rgb: [235, 120, 40], family: 'orange', neutral: false },
  { name: 'Rust', rgb: [170, 75, 40], family: 'orange', neutral: false },
  { name: 'Peach', rgb: [245, 185, 155], family: 'pink', neutral: false },
  { name: 'Red', rgb: [200, 35, 45], family: 'red', neutral: false },
  { name: 'Maroon', rgb: [110, 25, 40], family: 'red', neutral: false },
  { name: 'Pink', rgb: [235, 135, 170], family: 'pink', neutral: false, also: [[245, 200, 215]] },
  { name: 'Magenta', rgb: [200, 40, 130], family: 'pink', neutral: false },
  { name: 'Lavender', rgb: [190, 170, 220], family: 'purple', neutral: false },
  { name: 'Purple', rgb: [100, 50, 130], family: 'purple', neutral: false },
];

const byName = new Map(COLOURS.map(c => [c.name.toLowerCase(), c]));

// Catalogue colours not in the list above, folded into the nearest listed name.
const ALIASES: Record<string, string> = {
  'grey melange': 'Grey', steel: 'Silver', metallic: 'Silver', burgundy: 'Maroon', rose: 'Pink', mauve: 'Lavender',
  'mushroom brown': 'Brown', taupe: 'Beige', nude: 'Beige', skin: 'Beige', bronze: 'Brown', copper: 'Rust',
  'fluorescent green': 'Lime Green',
};

export function colourInfo(name: string): NamedColour | undefined {
  const k = name.trim().toLowerCase();
  return byName.get(k) ?? (ALIASES[k] ? byName.get(ALIASES[k].toLowerCase()) : undefined);
}

// --- sRGB -> CIELAB (D65) ---
function lin(c: number) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
export function toLab([r, g, b]: [number, number, number]): [number, number, number] {
  const R = lin(r), G = lin(g), B = lin(b);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const dist2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const REFS = COLOURS.flatMap(c => [c.rgb, ...(c.also ?? [])].map(rgb => ({ lab: toLab(rgb), colour: c })));

function nearestLab(lab: number[]): NamedColour {
  let best = REFS[0];
  for (const r of REFS) if (dist2(lab, r.lab) < dist2(lab, best.lab)) best = r;
  return best.colour;
}

export function nearestColour(rgb: [number, number, number]): NamedColour {
  return nearestLab(toLab(rgb));
}

/**
 * Dominant garment colour from RGBA pixels (any size; the app passes 64x64).
 * 1. The background is the median colour of the outer ring; pixels close to it are ignored
 *    (only when the ring is uniform, i.e. a plain backdrop, and the rest still covers 3% of the centre).
 * 2. The remaining pixels of the central 80% are clustered with k-means (k = 4, in Lab, fixed start).
 * 3. The biggest cluster's mean is named with the nearest catalogue colour.
 */
export function dominantColour(px: Uint8ClampedArray | Uint8Array, w: number, h: number): NamedColour {
  const at = (x: number, y: number) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2]] as [number, number, number]; };
  const ring: [number, number, number][] = [];
  const m = Math.max(1, Math.round(Math.min(w, h) * 0.04));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < m || y < m || x >= w - m || y >= h - m) ring.push(at(x, y));
  const med = [0, 1, 2].map(k => ring.map(p => p[k]).sort((a, b) => a - b)[ring.length >> 1]) as [number, number, number];
  const bgLab = toLab(med);
  const ringLabs = ring.map(toLab);
  const uniform = ringLabs.filter(l => dist2(l, bgLab) < 100).length / ring.length > 0.6;

  const centre: number[][] = [];
  const x0 = Math.floor(w * 0.1), x1 = Math.ceil(w * 0.9), y0 = Math.floor(h * 0.1), y1 = Math.ceil(h * 0.9);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (px[(y * w + x) * 4 + 3] >= 128) centre.push(toLab(at(x, y))); // skip transparent pixels
  }
  let pts = uniform ? centre.filter(l => dist2(l, bgLab) >= 144) : centre;
  // Under 3% left means the "background" was the garment itself (a close-up that fills the frame).
  if (pts.length < 0.03 * centre.length) pts = centre;
  if (pts.length < 20) return nearestColour(med);

  // k-means, deterministic start: points spread along lightness.
  const k = Math.min(4, pts.length);
  const sorted = [...pts].sort((a, b) => a[0] - b[0]);
  let cent = Array.from({ length: k }, (_, i) => sorted[Math.floor((i + 0.5) * sorted.length / k)].slice());
  const assign = new Int32Array(pts.length);
  for (let it = 0; it < 12; it++) {
    for (let i = 0; i < pts.length; i++) {
      let b = 0;
      for (let c = 1; c < k; c++) if (dist2(pts[i], cent[c]) < dist2(pts[i], cent[b])) b = c;
      assign[i] = b;
    }
    const sum = cent.map(() => [0, 0, 0, 0]);
    pts.forEach((p, i) => { const s = sum[assign[i]]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
    cent = sum.map((s, c) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : cent[c]));
  }
  const counts = new Array(k).fill(0);
  assign.forEach(a => counts[a]++);
  return nearestLab(cent[counts.indexOf(Math.max(...counts))]);
}

// --- Pairing rule (documented in README "Rules") ---
// Hue angle (degrees) for each chromatic family; neutrals pair with everything.
const HUE: Record<string, number> = { red: 0, orange: 30, yellow: 55, green: 130, blue: 215, purple: 280, pink: 330 };

/**
 * How well two garment colours go together, 0..1.
 * - Any neutral (black, white, grey, beige, brown, navy, olive) with anything: 1.
 * - Same chromatic family (tonal): 0.8.
 * - Analogous hues (<= 60 degrees apart): 0.75. Complementary (150-210 degrees): 0.65.
 * - Anything else (two unrelated brights): 0.2.
 */
export function pairScore(a: string, b: string): number {
  const A = colourInfo(a), B = colourInfo(b);
  if (!A || !B || A.neutral || B.neutral) return 1;
  if (A.family === B.family) return 0.8;
  const d = Math.abs(HUE[A.family] - HUE[B.family]);
  const diff = Math.min(d, 360 - d);
  if (diff <= 60) return 0.75;
  if (diff >= 150) return 0.65;
  return 0.2;
}

/** Whole-outfit colour score: mean pair score, minus a penalty for more than two bright colours. */
export function outfitColourScore(colours: string[]): number {
  if (colours.length < 2) return 1;
  let s = 0, n = 0;
  for (let i = 0; i < colours.length; i++) for (let j = i + 1; j < colours.length; j++) { s += pairScore(colours[i], colours[j]); n++; }
  const brights = new Set(colours.map(colourInfo).filter(c => c && !c.neutral).map(c => c!.family)).size;
  return s / n - Math.max(0, brights - 2) * 0.3;
}

export function hexOf(name: string): string {
  const c = colourInfo(name);
  if (!c) return '#888888';
  return '#' + c.rgb.map(v => v.toString(16).padStart(2, '0')).join('');
}
