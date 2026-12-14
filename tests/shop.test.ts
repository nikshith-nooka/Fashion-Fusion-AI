// V2.3 shop: search and filters, similar pieces, the honest description, and looks built around one piece.
import { describe, expect, it } from 'vitest';
import { CATALOG, contextOf, pieceFromCatalog, ruleViolations } from '../services/outfits';
import { describeItem, filterOptions, matchScore, pieceFirst, searchCatalog, similarItems, styleThisPiece } from '../services/shop';

const fields = (i: (typeof CATALOG)[number]) => `${i.name} ${i.brand} ${i.type} ${i.colour}`.toLowerCase().split(/[^a-z0-9]+/);

describe('shop search and filters', () => {
  it('every word must start a word of the name, brand, type or colour; nothing that matches is missed', () => {
    for (const q of ['navy shirt', 'nik spo sho', 'black dress', 'kurta', 'Levis jeans', 'zzz']) {
      const want = CATALOG.filter(i => q.toLowerCase().split(' ').every(w => fields(i).some(f => f.startsWith(w)))).map(i => i.id).sort();
      expect(searchCatalog(q).map(i => i.id).sort()).toEqual(want);
    }
    expect(searchCatalog('zzz')).toEqual([]);
    expect(searchCatalog('')).toHaveLength(CATALOG.length);
  });

  it('filters combine, and each option counts what it would show', () => {
    const f = { line: 'Women', type: 'Dress', colour: 'Black' };
    const got = searchCatalog('', f);
    expect(got.length).toBeGreaterThan(0);
    expect(got.map(i => i.id).sort()).toEqual(CATALOG.filter(i => i.gender === 'Women' && i.type === 'Dress' && i.colour === 'Black').map(i => i.id).sort());
    const all = { line: 'Men', category: 'Footwear', usage: 'Casual', season: 'Summer', brand: 'Puma' };
    expect(searchCatalog('', all).every(i => i.gender === 'Men' && i.category === 'Footwear' && i.usage === 'Casual' && i.season === 'Summer' && i.brand === 'Puma')).toBe(true);
    for (const key of ['type', 'colour', 'brand', 'usage', 'season'] as const) {
      const opts = filterOptions(key, { line: 'Women', category: 'Tops' });
      expect(opts.reduce((a, o) => a + o.count, 0)).toBe(searchCatalog('', { line: 'Women', category: 'Tops' }).length);
      for (const o of opts.slice(0, 3)) expect(searchCatalog('', { line: 'Women', category: 'Tops', [key]: o.value })).toHaveLength(o.count);
    }
    const withQuery = filterOptions('line', {}, 'navy shirt'); // counts follow the search too
    expect(withQuery.reduce((a, o) => a + o.count, 0)).toBe(searchCatalog('navy shirt').length);
  });

  it('sorts by relevance (a type or colour match beats a name-only match) or by name', () => {
    const rel = searchCatalog('shirt');
    expect(rel[0].type).toBe('Shirt');
    const navy = searchCatalog('navy shirt', { line: 'Men' });
    const types = navy.map(i => i.type);
    expect(types.indexOf('T-Shirt')).toBeGreaterThan(types.lastIndexOf('Shirt'));
    const scores = rel.map(i => matchScore(i, 'shirt'));
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    const byName = searchCatalog('shirt', {}, 'name').map(i => i.name);
    expect(byName).toEqual([...byName].sort((a, b) => a.localeCompare(b)));
  });
});

describe('product detail', () => {
  it('similar items are the same type and line, never the piece itself, same colour first', () => {
    for (const item of [CATALOG[0], CATALOG[500], CATALOG[1500]]) {
      const sim = similarItems(item);
      expect(sim.length).toBeGreaterThan(0);
      expect(sim.every(s => s.type === item.type && s.gender === item.gender && s.id !== item.id)).toBe(true);
      const same = CATALOG.filter(o => o.id !== item.id && o.type === item.type && o.gender === item.gender && o.colour === item.colour).length;
      expect(sim.slice(0, Math.min(same, 8)).every(s => s.colour === item.colour)).toBe(true); // the same colour comes first
    }
  });

  it('the description uses only the listing fields: no price, size, stock or fabric', () => {
    for (const item of CATALOG.slice(0, 200)) {
      const d = describeItem(item);
      expect(d).toContain(item.brand);
      expect(d.toLowerCase()).toContain(item.colour.toLowerCase());
      expect(d).not.toMatch(/₹|\$|price|size|stock|cotton|fabric|discount/i);
    }
  });

  it('"style this piece": one piece of every type and line, always in every look, 0 rule violations', async () => {
    const sample = [...new Map(CATALOG.map(i => [`${i.gender}|${i.type}`, i])).values()];
    let looks = 0;
    for (const item of sample) {
      const r = await styleThisPiece(item);
      expect(r.looks.length, `${item.gender} ${item.type}`).toBeGreaterThan(0);
      const { ctx } = contextOf(r.req);
      for (const l of r.looks) {
        expect(l.pieces.map(p => p.id)).toContain(item.id);
        expect(ruleViolations(l.pieces, ctx)).toEqual([]);
        looks++;
      }
    }
    expect(looks).toBeGreaterThan(sample.length * 3);
  });

  it('the product page gallery leads with the piece itself, not the first piece of a matching look', async () => {
    const belt = CATALOG.find(i => i.id === 18835)!; // Peter England Men Formal Brown Belt: its looks start with a shirt
    const photo = pieceFromCatalog(belt).image;
    const { looks } = await styleThisPiece(belt);
    expect(looks[0].items[0].image).not.toBe(photo);
    for (const l of looks) {
      const items = pieceFirst(l.items, photo);
      expect(items[0].image).toBe(photo);
      expect(items.map(i => i.image).sort()).toEqual(l.items.map(i => i.image).sort());
    }
  });
});
