import { describe, expect, it } from 'vitest';
import './setup';
import { rankOutfits, ruleViolations, contextOf, CATALOG, type OutfitRequest } from '../services/outfits';
import { accessoryOptions, addPiece, compareLooks, compatibility, dayNumber, outfitOfTheDay, removePiece, seasonalCategory } from '../services/studio';
import { colourVariants } from '../services/shop';

const req: OutfitRequest = { occasion: 'Casual Hangout', gender: 'Male' };

describe('compatibility score', () => {
  it('is the look total as a share of the best total in the list, so the best look scores 100', async () => {
    const looks = await rankOutfits(req, { n: 12, seed: 3 });
    const best = Math.max(...looks.map(l => l.scores.total));
    for (const l of looks) {
      const c = compatibility(l, looks);
      expect(c.score).toBe(Math.round(100 * Math.max(0, Math.min(1, l.scores.total / best))));
      expect(c.score).toBeGreaterThanOrEqual(0);
      expect(c.score).toBeLessThanOrEqual(100);
      expect(c.total).toBe(l.scores.total);
    }
    expect(compatibility(looks.find(l => l.scores.total === best)!, looks).score).toBe(100);
  });
  it('has no score without a reference list, and caps a look that beats its list at 100', async () => {
    const [a, b] = await rankOutfits(req, { n: 2, seed: 3 });
    expect(compatibility(a).score).toBeNull();
    expect(compatibility(a, [b]).score).toBe(a.scores.total >= b.scores.total ? 100 : expect.any(Number));
    const weak = { ...b, scores: { ...b.scores, total: b.scores.total / 2 } };
    expect(compatibility(a, [weak]).score).toBe(100);
  });
  it('reports the engine explanation scores as percentages', async () => {
    const [l] = await rankOutfits(req, { n: 1 });
    const parts = compatibility(l).parts;
    expect(parts.map(p => p.value)).toEqual([Math.round(l.scores.colour * 100), Math.round(l.scores.occasion * 100), Math.round(l.scores.style * 100)]);
  });
  it('is null when the best total is not positive', async () => {
    const [l] = await rankOutfits(req, { n: 1 });
    const neg = { ...l, scores: { ...l.scores, total: -1 } };
    expect(compatibility(neg, [neg]).score).toBeNull();
  });
});

describe('compare', () => {
  it('lines up the same rows for every look and marks the best', async () => {
    const looks = (await rankOutfits(req, { n: 3, seed: 5 }));
    const c = compareLooks(looks);
    for (const r of c.rows) expect(r.values).toHaveLength(3);
    const colour = c.rows.find(r => r.label === 'Colour harmony')!;
    const top = Math.max(...(colour.values as number[]));
    expect(colour.best.every(i => colour.values[i] === top)).toBe(true);
    expect(c.rows.find(r => r.label === 'Compatibility')!.best).toContain(0); // the list is best first
  });
  it('finds pieces shared between looks', async () => {
    const [a] = await rankOutfits(req, { n: 1 });
    const c = compareLooks([a, a]);
    expect(c.shared.sort()).toEqual([...new Set(a.pieces.map(p => p.image))].sort());
  });
});

describe('outfit of the day', () => {
  it('is the same look all day and changes with the date', async () => {
    const morning = new Date(2026, 11, 14, 8), night = new Date(2026, 11, 14, 23, 30), next = new Date(2026, 11, 15, 9);
    expect(dayNumber(morning)).toBe(dayNumber(night));
    expect(dayNumber(next)).toBe(dayNumber(morning) + 1);
    const a = await outfitOfTheDay(req, morning), b = await outfitOfTheDay(req, night);
    expect(a?.key).toBe(b?.key);
    const days = await Promise.all([0, 1, 2, 3, 4].map(d => outfitOfTheDay(req, new Date(2026, 11, 14 + d))));
    expect(new Set(days.map(l => l?.key)).size).toBeGreaterThan(1);
  });
  it('picks the seasonal edit by month', () => {
    expect(seasonalCategory(new Date(2026, 11, 1))).toBe('winterwear');
    expect(seasonalCategory(new Date(2026, 5, 1))).toBe('summerwear');
  });
});

describe('accessories in the studio', () => {
  it('offers only accessories that keep the look valid, and adds and removes them', async () => {
    const office: OutfitRequest = { ...req, occasion: 'Office / Professional' };
    const looks = await rankOutfits(office, { n: 24, seed: 2 });
    const bare = looks.find(l => !l.pieces.some(p => p.category === 'Accessory'))!;
    expect(bare).toBeDefined();
    const opts = accessoryOptions(bare, office);
    expect(opts.length).toBeGreaterThan(0);
    const { ctx } = contextOf(office);
    for (const o of opts) expect(ruleViolations([...bare.pieces, o], ctx)).toEqual([]);
    const added = await addPiece(bare, opts[0], office);
    expect(added.pieces).toHaveLength(bare.pieces.length + 1);
    expect(added.name).toBe(bare.name);
    expect(accessoryOptions(added, office)).toEqual([]);
    const back = await removePiece(added, added.pieces.findIndex(p => p.category === 'Accessory'), office);
    expect(back.key).toBe(bare.key);
    await expect(removePiece(added, added.pieces.findIndex(p => p.category === 'Footwear'), office)).rejects.toThrow();
  });
});

describe('colour variants', () => {
  it('lists the same design in other colours, one per colour', () => {
    const belt = CATALOG.find(i => i.id === 18835)!; // Peter England Men Formal Belt, brown
    const v = colourVariants(belt);
    expect(v.map(i => i.colour).sort()).toEqual(['Black', 'Tan']);
    for (const i of v) expect([i.type, i.brand, i.gender]).toEqual([belt.type, belt.brand, belt.gender]);
  });
  it('is empty when the sample has no other colour of the design', () => {
    const lonely = CATALOG.find(i => colourVariants(i).length === 0);
    expect(lonely).toBeDefined();
  });
});
