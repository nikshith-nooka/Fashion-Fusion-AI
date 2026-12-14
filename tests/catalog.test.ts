import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../services/outfits';
import { colourInfo } from '../services/colour';

const dir = resolve(__dirname, '../public/catalog');
const CATEGORY_OF: Record<string, string[]> = {
  Tops: ['T-Shirt', 'Shirt', 'Top', 'Kurta', 'Sweatshirt', 'Sweater'],
  Bottoms: ['Jeans', 'Trousers', 'Shorts', 'Track Pants', 'Skirt', 'Leggings', 'Salwar'],
  Dresses: ['Dress', 'Saree', 'Jumpsuit'],
  Outerwear: ['Jacket', 'Blazer'],
  Footwear: ['Casual Shoes', 'Sports Shoes', 'Formal Shoes', 'Heels', 'Flats', 'Sandals', 'Flip Flops'],
  Accessory: ['Watch', 'Handbag', 'Backpack', 'Sunglasses', 'Belt', 'Cap', 'Wallet', 'Earrings', 'Necklace', 'Scarf', 'Tie', 'Bracelet'],
};

/** Width and height from a baseline or progressive JPEG's frame header; null if the file isn't a whole JPEG. */
function jpegSize(b: Buffer): [number, number] | null {
  if (b[0] !== 0xff || b[1] !== 0xd8 || b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return null;
  let i = 2;
  while (i < b.length - 9) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xc0 || marker === 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

describe('catalogue', () => {
  it('has 1,500 to 2,000 items from both lines', () => {
    expect(CATALOG.length).toBeGreaterThanOrEqual(1500);
    expect(CATALOG.length).toBeLessThanOrEqual(2000);
    expect(CATALOG.filter(i => i.gender === 'Men').length).toBeGreaterThan(700);
    expect(CATALOG.filter(i => i.gender === 'Women').length).toBeGreaterThan(700);
  });

  it('every item has valid fields', () => {
    const types = Object.values(CATEGORY_OF).flat();
    for (const i of CATALOG) {
      expect(Number.isInteger(i.id), `${i.id}`).toBe(true);
      expect(i.name.trim().length, `${i.id}`).toBeGreaterThan(3);
      expect(i.brand.trim().length, `${i.id}`).toBeGreaterThan(0);
      expect(i.name.startsWith(i.brand) || i.name.toLowerCase().startsWith(i.brand.toLowerCase()), `${i.id} ${i.brand}`).toBe(true);
      expect(types, `${i.id}`).toContain(i.type);
      expect(CATEGORY_OF[i.category], `${i.id}`).toContain(i.type);
      expect(colourInfo(i.colour)?.name, `${i.id} ${i.colour}`).toBe(i.colour);
      expect(['Men', 'Women']).toContain(i.gender);
      expect(['Casual', 'Formal', 'Ethnic', 'Sports', 'Party', 'Smart Casual']).toContain(i.usage);
      expect(['Summer', 'Fall', 'Winter', 'Spring', '']).toContain(i.season);
      expect(i.image).toBe(`catalog/${i.id}.jpg`);
    }
    expect(new Set(CATALOG.map(i => i.id)).size).toBe(CATALOG.length);
  });

  it('no near-duplicate listings: one name per colour', () => {
    const keys = CATALOG.map(i => `${i.name.toLowerCase()}|${i.colour}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('every photo exists, is a whole 240x320-or-smaller JPEG and small; no photo is left over', () => {
    const files = new Set(readdirSync(dir).filter(f => f.endsWith('.jpg')));
    for (const i of CATALOG) {
      const f = `${i.id}.jpg`;
      expect(files.has(f), f).toBe(true);
      const b = readFileSync(resolve(dir, f));
      expect(b.length, f).toBeGreaterThan(1000);
      expect(b.length, f).toBeLessThan(40_000);
      const size = jpegSize(b);
      expect(size, f).not.toBeNull();
      const [w, h] = size!;
      expect(w <= 240 && h <= 320 && w >= 150 && h >= 200, `${f} ${w}x${h}`).toBe(true);
    }
    expect(files.size).toBe(CATALOG.length);
  });

  it('each line has enough of every outfit slot to build varied looks', () => {
    for (const g of ['Men', 'Women'] as const) {
      const n = (c: string) => CATALOG.filter(i => i.gender === g && i.category === c).length;
      expect(n('Tops')).toBeGreaterThan(200);
      expect(n('Bottoms')).toBeGreaterThan(150);
      expect(n('Footwear')).toBeGreaterThan(150);
      expect(n('Accessory')).toBeGreaterThan(100);
      expect(n('Outerwear')).toBeGreaterThan(25);
    }
    expect(CATALOG.filter(i => i.category === 'Dresses').length).toBeGreaterThan(100);
  });
});
