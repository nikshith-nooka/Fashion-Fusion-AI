// The outfit moodboard: the real photos of the chosen pieces laid out on one square image (a data URL),
// so the outfit card shows it exactly where the generated picture used to be.
import type { Piece } from './styleEngine';

const SIZE = 900;
const GAP = 18;
const TILE = '#e9ecf2'; // --tile in index.css

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`couldn't load ${src}`));
    img.src = src;
  });
}

/** Cell rectangles: main pieces (top, bottom or dress) on the left, the rest stacked on the right. */
export function layout(main: number, side: number): [number, number, number, number][] {
  const cells: [number, number, number, number][] = [];
  const leftW = side ? Math.round(SIZE * 0.58) : SIZE;
  const col = (n: number, x: number, w: number) => {
    const h = (SIZE - GAP * (n + 1)) / n;
    for (let i = 0; i < n; i++) cells.push([x + GAP, GAP + i * (h + GAP), w - GAP * 2 + (x ? GAP : 0), h]);
  };
  col(main, 0, leftW + (side ? GAP / 2 : 0));
  if (side) col(side, leftW - GAP / 2, SIZE - leftW + GAP / 2);
  return cells;
}

export async function generateImageForOutfit(pieces: Piece[]): Promise<string> {
  const main = pieces.filter(p => ['Tops', 'Bottoms', 'Dresses'].includes(p.category));
  const side = pieces.filter(p => !main.includes(p));
  const imgs = await Promise.all([...main, ...side].map(p => loadImage(p.image).catch(() => null)));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  // One grey board, the same tile colour as the app; photos are multiplied so their white backgrounds disappear.
  ctx.fillStyle = TILE;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.globalCompositeOperation = 'multiply';
  layout(main.length || 1, side.length).forEach(([x, y, w, h], i) => {
    const img = imgs[i];
    if (!img) return;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 16);
    const k = Math.min((w - 16) / img.width, (h - 16) / img.height); // contain, with a small margin
    const dw = img.width * k, dh = img.height * k;
    ctx.save();
    ctx.clip();
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  });
  return canvas.toDataURL('image/jpeg', 0.88);
}
