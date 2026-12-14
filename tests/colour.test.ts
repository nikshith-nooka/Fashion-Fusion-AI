import { describe, expect, it } from 'vitest';
import { colourInfo, dominantColour, nearestColour, outfitColourScore, pairScore } from '../services/colour';

function image(w: number, h: number, fill: (x: number, y: number) => [number, number, number]) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = fill(x, y);
    px.set([r, g, b, 255], (y * w + x) * 4);
  }
  return px;
}

describe('colour names', () => {
  it('names reference colours', () => {
    expect(nearestColour([30, 40, 80]).name).toBe('Navy Blue');
    expect(nearestColour([250, 250, 250]).name).toBe('White');
    expect(nearestColour([200, 30, 40]).name).toBe('Red');
  });
  it('folds catalogue aliases', () => {
    expect(colourInfo('Burgundy')?.name).toBe('Maroon');
    expect(colourInfo('grey melange')?.name).toBe('Grey');
    expect(colourInfo('not a colour')).toBeUndefined();
  });
});

describe('dominantColour', () => {
  it('ignores a plain white background', () => {
    // a red shirt in the middle of a white photo
    const px = image(64, 64, (x, y) => (x > 16 && x < 48 && y > 12 && y < 52 ? [190, 30, 40] : [252, 252, 252]));
    expect(dominantColour(px, 64, 64).name).toBe('Red');
  });
  it('uses the whole frame when the garment fills it', () => {
    const px = image(64, 64, () => [32, 40, 78]);
    expect(dominantColour(px, 64, 64).name).toBe('Navy Blue');
  });
  it('picks the biggest colour, not a small logo', () => {
    const px = image(64, 64, (x, y) => (x > 28 && x < 36 && y > 28 && y < 36 ? [240, 205, 50] : [40, 130, 60]));
    expect(dominantColour(px, 64, 64).name).toBe('Green');
  });
});

describe('pairing rule', () => {
  it('neutrals go with anything', () => expect(pairScore('Navy Blue', 'Red')).toBe(1));
  it('same family is tonal', () => expect(pairScore('Red', 'Maroon')).toBe(0.8));
  it('complementary beats clashing', () => expect(pairScore('Blue', 'Orange')).toBeGreaterThan(pairScore('Yellow', 'Pink')));
  it('three loud colours are penalised', () => {
    expect(outfitColourScore(['Red', 'Green', 'Purple'])).toBeLessThan(outfitColourScore(['Red', 'Black', 'White']));
  });
});
