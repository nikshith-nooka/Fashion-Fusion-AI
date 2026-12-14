import { describe, expect, it } from 'vitest';
import './setup';
import {
  analyzeQuizResults, archetypesOfDNA, CATALOG, generateOutfitsForMood, generateStyleQuiz, getFashionStyleInfo,
  getFashionTrends, rankArchetypes, readMood, STYLES,
} from '../services/styleEngine';
import { ARCHETYPE_KEYS } from '../data/archetypes';
import type { WardrobeItem } from '../types';

// Seeded random numbers so outfits are reproducible in tests.
function rng(seed = 1) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

describe('Style DNA quiz', () => {
  it('has the original shape: 5 questions, 4 answers, archetype values, ids 1-5', async () => {
    const q = await generateStyleQuiz(rng());
    expect(q.map(x => x.id)).toEqual([1, 2, 3, 4, 5]);
    for (const x of q) {
      expect(x.answers).toHaveLength(4);
      for (const a of x.answers) expect(ARCHETYPE_KEYS).toContain(a.value);
    }
  });
  it('ranks by count, ties to the first pick', () => {
    expect(rankArchetypes(['glam', 'classic', 'classic', 'glam', 'vintage'])).toEqual(['glam', 'classic', 'vintage']);
  });
  it('builds a Style DNA with title, summary, 3-5 traits and 5 colours', async () => {
    const dna = await analyzeQuizResults({ 1: 'minimalist', 2: 'streetwear', 3: 'minimalist', 4: 'classic', 5: 'minimalist' });
    expect(dna.title).toBe('Urban Minimalist');
    expect(dna.traits.length).toBeGreaterThanOrEqual(3);
    expect(dna.traits.length).toBeLessThanOrEqual(5);
    expect(dna.colorPalette.hexCodes).toHaveLength(5);
    expect(archetypesOfDNA(dna)).toEqual(['minimalist', 'streetwear']);
  });
});

describe('mood reading', () => {
  it('finds weather, colour and occasion words', () => {
    const m = readMood('cozy rainy day in navy');
    expect(m.types).toContain('Sweater');
    expect(m.colours).toContain('Navy Blue');
    expect(readMood('going to my cousin\'s wedding').usage).toBe('Ethnic');
  });
});

describe('outfits', () => {
  const shape = (o: Awaited<ReturnType<typeof generateOutfitsForMood>>) => {
    expect(o.name.length).toBeGreaterThan(3);
    expect(o.description.length).toBeGreaterThan(40);
    expect(o.items.length).toBeGreaterThanOrEqual(3);
    expect(o.items.length).toBeLessThanOrEqual(5);
    for (const i of o.items) {
      expect(i.name).toBeTruthy();
      expect(i.description).toBeTruthy();
      expect(i.purchaseUrl).toMatch(/^https:\/\/www\.myntra\.com\//);
    }
    expect(o.imagePrompt).toBeTruthy();
  };

  it('office look for a man: shirt-style top, formal shoes, no gym wear', async () => {
    const o = await generateOutfitsForMood('confident, sharp', 'Office / Professional', 'Male', false, [], undefined, undefined, rng(3));
    shape(o);
    expect(o.pieces.every(p => p.gender !== 'Women')).toBe(true);
    expect(o.pieces.some(p => ['Track Pants', 'Sports Shoes', 'Flip Flops', 'Cap'].includes(p.type))).toBe(false);
    expect(o.pieces.find(p => p.category === 'Footwear')).toBeTruthy();
  });

  it('workout look only uses sportswear', async () => {
    const o = await generateOutfitsForMood('energetic', 'Workout / Fitness', 'Female', false, [], undefined, undefined, rng(5));
    shape(o);
    for (const p of o.pieces) expect(['T-Shirt', 'Sweatshirt', 'Track Pants', 'Shorts', 'Leggings', 'Sports Shoes', 'Cap', 'Watch', 'Backpack']).toContain(p.type);
  });

  it('every occasion and gender gives a valid outfit', async () => {
    for (const occ of ['Casual Hangout', 'Date Night', 'Office / Professional', 'Formal Event', 'Creative / Artsy', 'Workout / Fitness', 'Cozy Day In', '']) {
      for (const g of ['Male', 'Female', 'Other', ''] as const) {
        const o = await generateOutfitsForMood('happy and relaxed', occ, g, false, [], undefined, { bodyType: 'Pear' }, rng(occ.length + g.length));
        shape(o);
        const cats = o.pieces.map(p => p.category);
        expect(cats.includes('Dresses') || (cats.includes('Tops') && cats.includes('Bottoms'))).toBe(true);
      }
    }
  });

  it('prefers your wardrobe and adds at most two shop pieces', async () => {
    const wardrobe: WardrobeItem[] = [
      { id: '1', name: 'White T-Shirt', category: 'Tops', color: 'White', imageUrl: 'data:,' },
      { id: '2', name: 'Blue Jeans', category: 'Bottoms', color: 'Blue', imageUrl: 'data:,' },
      { id: '3', name: 'White Casual Shoes', category: 'Footwear', color: 'White', imageUrl: 'data:,' },
    ];
    const o = await generateOutfitsForMood('easy weekend', 'Casual Hangout', 'Male', true, wardrobe, undefined, undefined, rng(9));
    shape(o);
    expect(o.pieces.filter(p => p.owned)).toHaveLength(3);
    expect(o.pieces.filter(p => !p.owned).length).toBeLessThanOrEqual(2);
    expect(o.description).toMatch(/already in your wardrobe/);
  });

  it("never mixes the men's and women's lines when no gender is set", async () => {
    for (let s = 0; s < 8; s++) {
      const o = await generateOutfitsForMood('cosy rainy brunch', 'Date Night', '', false, [], undefined, undefined, rng(s));
      expect(new Set(o.pieces.map(p => p.gender)).size).toBe(1);
    }
  });

  it('honours colours named in the mood', async () => {
    let hits = 0;
    for (let s = 1; s <= 10; s++) {
      const o = await generateOutfitsForMood('something in black', 'Casual Hangout', 'Female', false, [], undefined, undefined, rng(s));
      if (o.pieces.some(p => p.colour === 'Black')) hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(8);
  });
});

describe('Fashion Library', () => {
  it('finds a style by name or alias, with the original fields', async () => {
    const r = await getFashionStyleInfo('boho', 'Female', rng());
    expect(r.styleName).toBe('Boho-Chic');
    expect(r.closestTo).toBeUndefined();
    expect(r.keyElements.length).toBeGreaterThan(2);
    expect(r.shoppableLook.items.length).toBeGreaterThan(2);
    expect(r.sources[0].uri).toMatch(/wikipedia\.org/);
  });
  it('finds styles from a description', async () => {
    expect((await getFashionStyleInfo('hiking clothes worn in the city')).styleName).toBe('Gorpcore');
    expect((await getFashionStyleInfo('pink everything like a doll')).styleName).toBe('Barbiecore');
  });
  it('a starter look uses one catalogue line when no gender is set', async () => {
    for (const q of ['gorpcore', 'dark academia', 'saree', 'streetwear']) {
      const info = await getFashionStyleInfo(q, '', rng(q.length));
      const names = info.shoppableLook.items.map(i => CATALOG.find(c => c.name === i.name)!.gender);
      expect(new Set(names).size).toBe(1);
    }
  });

  it('says when it is only the closest match', async () => {
    const r = await getFashionStyleInfo('steampunk');
    expect(r.closestTo).toBe('steampunk');
  });
  it('every style and catalogue type is consistent', () => {
    const types = new Set(CATALOG.map(i => i.type));
    for (const s of STYLES) for (const t of s.types) expect(types, `${s.styleName}: ${t}`).toContain(t);
  });
});

describe('Trend Pulse', () => {
  it('returns markdown text and Wikipedia sources', async () => {
    const t = await getFashionTrends();
    expect(t.text).toMatch(/\*\*1\. /);
    expect(t.text.match(/\*\*\d\. /g)).toHaveLength(5);
    expect(t.sources.length).toBe(6);
  });
});
