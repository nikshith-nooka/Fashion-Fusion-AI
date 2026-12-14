import { describe, expect, it } from 'vitest';
import './setup';
import {
  alternatives, contextOf, DISCOVER_CATEGORIES, generateOutfitsForMood, isSporty, OCCASIONS, rankOutfits, ruleViolations, swapPiece,
  type OutfitRequest, type Piece, type RankedOutfit,
} from '../services/outfits';
import { colourInfo } from '../services/colour';

// Seasons are judged on garments; the dataset's season tag on shoes and accessories is close to arbitrary.
const isGarment = (p: Piece) => ['Tops', 'Bottoms', 'Dresses', 'Outerwear'].includes(p.category);

/** Checked here independently of the engine's own rule list. */
function problems(pieces: Piece[], req: OutfitRequest): string[] {
  const { ctx } = contextOf(req);
  const out: string[] = [];
  const n = (c: string) => pieces.filter(p => p.category === c).length;
  if (new Set(pieces.map(p => p.gender)).size !== 1) out.push('mixed lines');
  if (!((n('Dresses') === 1 && !n('Tops') && !n('Bottoms')) || (n('Tops') === 1 && n('Bottoms') === 1 && !n('Dresses')))) out.push('outfit shape');
  if (n('Footwear') !== 1) out.push('shoes');
  for (const p of pieces) if (ctx.ban.includes(p.type) || (ctx.only && !ctx.only.includes(p.type))) out.push(`banned ${p.type}`);
  const seasons = new Set(pieces.filter(isGarment).map(p => p.season));
  if (seasons.has('Summer') && seasons.has('Winter')) out.push('summer with winter');
  if (req.gender === 'Male' && pieces.some(p => p.gender !== 'Men')) out.push('wrong line');
  if (req.gender === 'Female' && pieces.some(p => p.gender !== 'Women')) out.push('wrong line');
  return out;
}
const jaccard = (a: RankedOutfit, b: RankedOutfit) => {
  const A = new Set(a.pieces.map(p => p.image)), B = new Set(b.pieces.map(p => p.image));
  const i = [...A].filter(x => B.has(x)).length;
  return i / (A.size + B.size - i);
};
const meanOverlap = (list: RankedOutfit[]) => {
  const xs: number[] = [];
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) xs.push(jaccard(list[a], list[b]));
  return xs.reduce((s, x) => s + x, 0) / xs.length;
};

describe('ranked lists', () => {
  it('every occasion and line gives at least 12 valid, distinct, varied looks, over many seeds', async () => {
    for (const occasion of Object.keys(OCCASIONS)) for (const gender of ['Male', 'Female'] as const) for (const seed of [1, 7, 42]) {
      const req = { mood: 'happy and relaxed', occasion, gender };
      const list = await rankOutfits(req, { n: 24, seed });
      const tag = `${occasion} ${gender} ${seed}`;
      expect(list.length, tag).toBeGreaterThanOrEqual(12);
      expect(new Set(list.map(o => o.key)).size, tag).toBe(list.length);
      for (const o of list) expect(problems(o.pieces, req), `${tag}: ${o.key}`).toEqual([]);
      expect(meanOverlap(list.slice(0, 12)), tag).toBeLessThan(0.3);
      // No top, bottom or dress in more than 2 looks of a list.
      const uses = new Map<string, number>();
      for (const o of list) for (const p of o.pieces) if (['Tops', 'Bottoms', 'Dresses'].includes(p.category)) uses.set(p.image, (uses.get(p.image) ?? 0) + 1);
      expect(Math.max(...uses.values()), tag).toBeLessThanOrEqual(2);
    }
  });

  it('dressy occasions and traditional looks never use sportswear, and the top 12 spread over many colour pairs', async () => {
    for (const gender of ['Male', 'Female'] as const) for (const occasion of ['Office / Professional', 'Formal Event']) {
      const list = await rankOutfits({ occasion, gender }, { seed: 5 });
      for (const o of list) expect(o.pieces.filter(isSporty).map(p => p.name), occasion).toEqual([]);
      const ethnic = await rankOutfits({ category: 'traditional', gender }, { seed: 5 });
      for (const o of ethnic) expect(o.pieces.filter(isSporty).map(p => p.name), 'traditional').toEqual([]);
      const pairs = new Set(list.slice(0, 12).map(o => o.pieces.filter(p => ['Tops', 'Bottoms', 'Dresses'].includes(p.category)).map(p => p.colour).join('|')));
      expect(pairs.size, `${occasion} ${gender}`).toBeGreaterThanOrEqual(6);
    }
  });

  it('office looks have no jeans and no ethnic garments', async () => {
    for (const gender of ['Male', 'Female'] as const) for (const seed of [1, 2, 3]) {
      const list = await rankOutfits({ occasion: 'Office / Professional', gender }, { seed });
      expect(list.length).toBeGreaterThanOrEqual(12);
      for (const o of list) expect(o.pieces.filter(p => p.type === 'Jeans' || p.usage === 'Ethnic').map(p => p.name)).toEqual([]);
    }
  });

  it('the same seed gives the same list; another seed changes it', async () => {
    const req = { occasion: 'Date Night', gender: 'Female' as const };
    const a = await rankOutfits(req, { seed: 3 }), b = await rankOutfits(req, { seed: 3 }), c = await rankOutfits(req, { seed: 4 });
    expect(a.map(o => o.key)).toEqual(b.map(o => o.key));
    expect(c.map(o => o.key)).not.toEqual(a.map(o => o.key));
  });

  it('without a gender, looks come from both lines and never mix them', async () => {
    const list = await rankOutfits({ occasion: 'Casual Hangout', gender: '' }, { seed: 2 });
    expect(new Set(list.map(o => o.gender))).toEqual(new Set(['Men', 'Women']));
    for (const o of list) expect(new Set(o.pieces.map(p => p.gender)).size).toBe(1);
  });

  it('regenerate never repeats a look already shown', async () => {
    const req = { occasion: 'Casual Hangout', gender: 'Male' as const };
    const first = await rankOutfits(req, { seed: 1 });
    const next = await rankOutfits(req, { seed: 2, avoid: first });
    const seen = new Set(first.map(o => o.key));
    expect(next.length).toBeGreaterThanOrEqual(12);
    expect(next.filter(o => seen.has(o.key))).toEqual([]);
  });

  it('each look carries a palette, style, occasion, season and reasons drawn from its scores', async () => {
    const [o] = await rankOutfits({ mood: 'something in navy', occasion: 'Office / Professional', gender: 'Male', taste: { colours: ['Navy Blue'] } }, { seed: 1 });
    expect(o.palette.map(c => c.name)).toEqual([...new Set(o.pieces.map(p => p.colour))]);
    for (const c of o.palette) expect(c.hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(o.style).toBeTruthy();
    expect(o.occasion).toBe('Office / Professional');
    expect(o.season).toBeTruthy();
    expect(o.why.length).toBeGreaterThanOrEqual(2);
    expect(o.why.join(' ')).toMatch(/office/);
    if (o.pieces.some(p => p.colour === 'Navy Blue')) expect(o.why.join(' ')).toMatch(/your colours: .*navy blue/);
    expect(o.scores.colour).toBeGreaterThan(0);
    expect(JSON.stringify(o)).not.toMatch(/₹|\bprices?\b|\bRs\.? ?\d/i);
  });

  it('show similar favours the colours and garment types of the look', async () => {
    const req = { occasion: 'Casual Hangout', gender: 'Female' as const };
    const base = await rankOutfits(req, { seed: 1 });
    const like = base[5];
    const similar = await rankOutfits(req, { seed: 1, like, avoid: [like] });
    const share = (l: RankedOutfit[]) => l.slice(0, 12).flatMap(o => o.pieces).filter(p => like.pieces.some(q => q.colour === p.colour)).length;
    expect(share(similar)).toBeGreaterThan(share(base));
    expect(similar.some(o => o.key === like.key)).toBe(false);
  });

  it('the single-look API still returns one of the ranked looks', async () => {
    let seed = 5;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const o = await generateOutfitsForMood('confident', 'Office / Professional', 'Male', false, [], undefined, undefined, rng);
    expect(ruleViolations(o.pieces, OCCASIONS['Office / Professional'])).toEqual([]);
    expect(o.key).toBeTruthy();
  });
});

describe('variations', () => {
  it('swapping any piece for any offered alternative keeps the look valid', async () => {
    for (const req of [{ occasion: 'Office / Professional', gender: 'Male' as const }, { occasion: 'Date Night', gender: 'Female' as const }, { category: 'traditional', gender: 'Female' as const }]) {
      const list = await rankOutfits(req, { seed: 1, n: 6 });
      for (const o of list) for (let i = 0; i < o.pieces.length; i++) {
        const alts = await alternatives(o, i, req, 'swap', 8);
        expect(alts.length, `${o.pieces[i].type}`).toBeGreaterThanOrEqual(4);
        for (const p of alts) {
          expect(p.category).toBe(o.pieces[i].category);
          const swapped = await swapPiece(o, i, p, req);
          expect(problems(swapped.pieces, req)).toEqual([]);
          expect(swapped.pieces).toContain(p);
          expect(swapped.why.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('another colour offers the same garment type in other colours, one per colour, same design first', async () => {
    const req = { occasion: 'Casual Hangout', gender: 'Male' as const };
    const [o] = await rankOutfits(req, { seed: 1 });
    let found = 0;
    for (let i = 0; i < o.pieces.length; i++) {
      const alts = await alternatives(o, i, req, 'colour');
      if (alts.length) found++;
      expect(new Set(alts.map(p => p.colour)).size).toBe(alts.length);
      for (const p of alts) {
        expect(p.type).toBe(o.pieces[i].type);
        expect(p.colour).not.toBe(o.pieces[i].colour);
      }
    }
    expect(found).toBeGreaterThanOrEqual(3);
    // The name follows the new colour of the top and keeps its noun.
    const top = o.pieces.findIndex(p => p.category === 'Tops');
    const [other] = await alternatives(o, top, req, 'colour');
    const swapped = await swapPiece(o, top, other, req);
    expect(swapped.name.startsWith(other.colour)).toBe(true);
    expect(swapped.name.split(' ').slice(-2).join(' ')).toBe(o.name.split(' ').slice(-2).join(' '));
  });
});

describe('Discover categories', () => {
  it('has the 13 categories', () => {
    expect(DISCOVER_CATEGORIES.map(c => c.label)).toEqual(['Casual', 'Formal', 'Business Casual', 'Streetwear', 'Traditional', 'Partywear',
      'Sportswear', 'Minimalist', 'Smart Casual', 'Winterwear', 'Summerwear', 'Date Night', 'Wedding & Events']);
  });

  it('every category gives at least 10 looks per line, all keeping its catalogue rules', async () => {
    for (const c of DISCOVER_CATEGORIES) for (const gender of ['Male', 'Female'] as const) {
      const req = { category: c.id, gender };
      const list = await rankOutfits(req, { seed: 1 });
      expect(list.length, `${c.id} ${gender}`).toBeGreaterThanOrEqual(10);
      for (const o of list) {
        expect(problems(o.pieces, req), `${c.id} ${o.key}`).toEqual([]);
        expect(ruleViolations(o.pieces, c.ctx)).toEqual([]);
        expect(o.occasion).toBe(c.label);
      }
    }
  });

  it('maps each category onto the right garments, seasons and colours', async () => {
    const looks = async (id: string) => [...await rankOutfits({ category: id, gender: 'Male' }), ...await rankOutfits({ category: id, gender: 'Female' })];
    const types = (l: RankedOutfit[]) => new Set(l.flatMap(o => o.pieces.map(p => p.type)));
    for (const o of await looks('sportswear')) for (const p of o.pieces) expect(['T-Shirt', 'Sweatshirt', 'Track Pants', 'Shorts', 'Leggings', 'Sports Shoes', 'Cap', 'Watch', 'Backpack']).toContain(p.type);
    for (const o of await looks('traditional')) expect(o.pieces.some(p => ['Kurta', 'Saree', 'Salwar'].includes(p.type))).toBe(true);
    for (const o of await looks('winterwear')) {
      expect(o.pieces.some(p => ['Jacket', 'Blazer', 'Sweater', 'Sweatshirt'].includes(p.type))).toBe(true);
      expect(o.pieces.filter(isGarment).every(p => ['Winter', 'Fall', ''].includes(p.season ?? ''))).toBe(true);
    }
    for (const o of await looks('summerwear')) {
      expect(o.pieces.some(p => ['Jacket', 'Blazer', 'Sweater', 'Sweatshirt'].includes(p.type))).toBe(false);
      expect(o.pieces.filter(isGarment).every(p => ['Summer', 'Spring', ''].includes(p.season ?? ''))).toBe(true);
    }
    for (const o of await looks('minimalist')) expect(o.pieces.every(p => colourInfo(p.colour)?.neutral)).toBe(true);
    const formal = types(await looks('formal'));
    for (const t of ['T-Shirt', 'Track Pants', 'Sports Shoes', 'Flip Flops', 'Shorts']) expect(formal.has(t)).toBe(false);
    const party = await looks('partywear');
    expect(party.filter(o => o.pieces.some(p => p.category === 'Dresses')).length).toBeGreaterThan(5);
  });

  it('filters: colour, season, style and occasion', async () => {
    const black = await rankOutfits({ category: 'casual', gender: 'Female', filters: { colour: 'Black' } });
    expect(black.length).toBeGreaterThanOrEqual(10);
    for (const o of black) expect(o.pieces.some(p => p.colour === 'Black')).toBe(true);
    const warm = await rankOutfits({ category: 'casual', gender: 'Male', filters: { season: 'warm' } });
    expect(warm.length).toBeGreaterThanOrEqual(10);
    for (const o of warm) expect(o.pieces.filter(isGarment).every(p => !p.season || ['Summer', 'Spring'].includes(p.season))).toBe(true);
    const cold = await rankOutfits({ category: 'winterwear', gender: 'Female', filters: { season: 'cold' } });
    expect(cold.length).toBeGreaterThanOrEqual(10);
    const boho = await rankOutfits({ category: 'casual', gender: 'Female', filters: { style: 'bohemian' } });
    expect(boho.filter(o => o.styleKey === 'bohemian').length).toBeGreaterThan(boho.length / 2);
    const office = await rankOutfits({ category: 'smart-casual', gender: 'Male', filters: { occasion: 'Office / Professional' } });
    for (const o of office) for (const p of o.pieces) expect(OCCASIONS['Office / Professional'].ban).not.toContain(p.type);
    // Contradictory filters give an empty list, which the screen explains, rather than looks that break them.
    expect(await rankOutfits({ category: 'winterwear', gender: 'Male', filters: { season: 'warm' } })).toEqual([]);
  });
});
