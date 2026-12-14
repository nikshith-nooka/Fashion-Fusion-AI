import { describe, expect, it } from 'vitest';
import './setup';
import { CATALOG, generateOutfitsForMood, readMood } from '../services/styleEngine';
import { brandPicks, brandsInCatalog, buildHomeLooks, homeRequests, moodFromPreferences, styleImage, STYLE_CHOICES, withoutMoodQuote } from '../services/personalise';
import { emptyPreferences, genderFor } from '../services/dbService';

function rng(seed = 7) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

describe('profile answers drive the engine', () => {
  const prefs = { ...emptyPreferences('womenswear'), styles: ['bohemian'], colours: ['Rust', 'Olive'], climate: ['hot'], occasions: ['festive', 'work'] };

  it('turns answers into words the engine reads', () => {
    const mood = moodFromPreferences(prefs);
    const m = readMood(mood);
    expect(m.colours).toEqual(expect.arrayContaining(['Rust', 'Olive']));
    expect(m.avoid).toContain('Jacket'); // hot climate
    expect(moodFromPreferences(emptyPreferences())).toBe('');
  });

  it('home looks use your occasions, then fill in', () => {
    const r = homeRequests(prefs);
    expect(r.map(x => x.occasion)).toEqual(['Formal Event', 'Office / Professional']);
    expect(r[0].mood).toMatch(/^festive /);
    expect(homeRequests(emptyPreferences()).map(x => x.occasion)).toEqual(['Casual Hangout', 'Date Night']);
  });

  it('a womenswear profile only gets the women\'s line, menswear only the men\'s', async () => {
    for (const [category, line] of [['womenswear', 'Women'], ['menswear', 'Men']] as const) {
      for (let seed = 1; seed < 6; seed++) {
        const [req] = homeRequests({ ...prefs, category });
        const o = await generateOutfitsForMood(req.mood, req.occasion, genderFor(category), false, [], undefined, undefined, rng(seed));
        expect(o.pieces.every(p => p.gender === line)).toBe(true);
        expect(o.items.every(i => i.image?.includes('catalog/'))).toBe(true);
        expect(withoutMoodQuote(o, req.mood).description).not.toContain('built around');
      }
    }
  });

  it('the two home looks never share a piece', async () => {
    const wardrobe = [
      { id: 'w1', name: 'Charcoal Formal Shoes', category: 'Footwear', color: 'Charcoal', imageUrl: 'data:w1' },
      { id: 'w2', name: 'Black Dress', category: 'Dresses', color: 'Black', imageUrl: 'data:w2' },
    ] as Parameters<typeof buildHomeLooks>[2];
    const profiles = [prefs, emptyPreferences(), emptyPreferences('menswear'), { ...prefs, occasions: ['casual', 'date'] }];
    for (const p of profiles) {
      for (const w of [[], wardrobe]) {
        for (let seed = 1; seed <= 15; seed++) {
          const [a, b] = await buildHomeLooks(p, genderFor(p.category), w, undefined, undefined, rng(seed));
          const used = new Set(a.pieces.map(x => x.image));
          expect(b.pieces.filter(x => used.has(x.image))).toEqual([]);
        }
      }
    }
  });

  it('brands and style photos come from the catalogue', () => {
    const brands = brandsInCatalog();
    expect(brands.length).toBeGreaterThan(15);
    for (const b of brands) expect(b.count).toBeGreaterThan(0);
    const picks = brandPicks({ ...emptyPreferences('menswear'), brands: ['Nike'] });
    expect(picks.length).toBeGreaterThan(0);
    expect(picks.every(i => i.gender === 'Men' && i.name.startsWith('Nike'))).toBe(true);
    for (const s of STYLE_CHOICES) {
      const img = styleImage(s.id, 'womenswear');
      expect(CATALOG.find(i => img.endsWith(i.image))?.gender).toBe('Women');
    }
  });
});
