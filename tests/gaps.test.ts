// V2.3 gap finder: counts of complete outfits and of the new outfits one more piece would make, on a fixture wardrobe.
import { describe, expect, it } from 'vitest';
import { contextFor, findGaps, outfitCount, ownedPieces } from '../services/gaps';
import { pieceFromWardrobe } from '../services/outfits';
import type { WardrobeItem } from '../types';

const item = (id: string, name: string, category: WardrobeItem['category'], color: string, extra: Partial<WardrobeItem> = {}): WardrobeItem =>
  ({ id, name, category, color, imageUrl: `data:${id}`, ...extra });

// White shirt, blue jeans, black trousers, brown casual shoes, and a red t-shirt that is in the wash.
const wardrobe = [
  item('1', 'White Shirt', 'Tops', 'White'), item('2', 'Blue Jeans', 'Bottoms', 'Blue'), item('3', 'Black Trousers', 'Bottoms', 'Black'),
  item('4', 'Brown Casual Shoes', 'Footwear', 'Brown'), item('5', 'Red T-Shirt', 'Tops', 'Red', { available: false }),
];
const occasions = ['Casual Hangout', 'Office / Professional'];

describe('gap finder', () => {
  it('counts complete outfits by hand: casual 2 (shirt with either bottom), office 1 (no jeans at the office)', () => {
    const { now } = findGaps(wardrobe, occasions, ['Men']);
    expect(now).toEqual({ 'Casual Hangout': 2, 'Office / Professional': 1 });
  });

  it('each suggestion adds exactly outfitCount(with it) - outfitCount(without it), checked occasion by occasion', () => {
    const { gaps } = findGaps(wardrobe, occasions, ['Men'], 50);
    expect(gaps.length).toBeGreaterThan(5);
    const owned = ownedPieces(wardrobe);
    for (const g of gaps) {
      const piece = pieceFromWardrobe(item('x', `${g.colour} ${g.type}`, g.category as WardrobeItem['category'], g.colour, { type: g.type }));
      for (const o of occasions) {
        const ctx = contextFor(o);
        expect(g.byOccasion[o], `${g.colour} ${g.type} at ${o}`).toBe(outfitCount([...owned, piece], ctx) - outfitCount(owned, ctx));
      }
      expect(g.added).toBe(Object.values(g.byOccasion).reduce((a, b) => a + b, 0));
      expect(g.suggestions.length).toBeGreaterThan(0);
      expect(g.suggestions.every(s => s.type === g.type && s.colour === g.colour && s.gender === 'Men')).toBe(true);
    }
    const added = gaps.map(g => g.added);
    expect(added).toEqual([...added].sort((a, b) => b - a)); // best first
    expect(new Set(gaps.map(g => g.type)).size).toBe(gaps.length); // one colour per type
    // never something you already own, even the red t-shirt in the wash
    for (const [t, c] of [['Shirt', 'White'], ['Jeans', 'Blue'], ['Trousers', 'Black'], ['Casual Shoes', 'Brown'], ['T-Shirt', 'Red']]) {
      expect(gaps.some(g => g.type === t && g.colour === c), `${c} ${t}`).toBe(false);
    }
  });

  it('known answers: another shirt adds 3, a t-shirt 2 (casual only), formal shoes 1 (office only), and a clashing colour adds less', () => {
    const { gaps } = findGaps(wardrobe, occasions, ['Men'], 50);
    const by = (t: string) => gaps.find(g => g.type === t)!;
    expect(by('Shirt').added).toBe(3);
    expect(by('T-Shirt').byOccasion).toEqual({ 'Casual Hangout': 2, 'Office / Professional': 0 });
    expect(by('Formal Shoes').byOccasion).toEqual({ 'Casual Hangout': 0, 'Office / Professional': 1 });
    const owned = ownedPieces(wardrobe);
    const red = pieceFromWardrobe(item('r', 'Red Shirt', 'Tops', 'Red'));
    expect(outfitCount([...owned, red], contextFor('Casual Hangout')) - outfitCount(owned, contextFor('Casual Hangout'))).toBe(1); // red with blue jeans clashes
  });

  it('the unavailable red t-shirt is not counted, and an empty wardrobe makes no outfits and no one piece can fix that', () => {
    const all = wardrobe.map(w => ({ ...w, available: true }));
    expect(findGaps(all, occasions, ['Men']).now['Casual Hangout']).toBe(3); // back from the wash, the red t-shirt adds 1 (it clashes with the blue jeans)
    const empty = findGaps([], occasions, ['Men', 'Women']);
    expect(empty.now).toEqual({ 'Casual Hangout': 0, 'Office / Professional': 0 });
    expect(empty.gaps).toEqual([]); // one piece alone never completes an outfit
  });
});
