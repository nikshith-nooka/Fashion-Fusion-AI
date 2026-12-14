import { describe, expect, it } from 'vitest';
import './setup';
import { buildFeedback, feedbackScore, HALF_LIFE_DAYS, type FeedbackEvent } from '../services/feedback';
import { alternatives, rankOutfits, type RankedOutfit } from '../services/outfits';

type Ev = Omit<FeedbackEvent, 'uid'>;
const now = Date.parse('2026-12-14T12:00:00Z');
const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();
const fbPieces = (o: RankedOutfit) => o.pieces.map(p => ({ image: p.image, colour: p.colour, type: p.type, brand: p.brand }));
const lookEvent = (o: RankedOutfit, kind: Ev['kind'], age = 0): Ev => ({ kind, target: 'look', key: o.key, pieces: fbPieces(o), style: o.styleKey, at: daysAgo(age) });

describe('feedback model', () => {
  const piece = { image: '/catalog/1.jpg', colour: 'Olive', type: 'Jacket', brand: 'Nike' };
  it('a like raises the piece, its colour, type and brand; a dislike lowers them', () => {
    const up = buildFeedback([{ kind: 'like', target: 'piece', key: piece.image, pieces: [piece], at: daysAgo(0) }], now);
    expect(up.colour.get('Olive')!).toBeGreaterThan(0);
    expect(feedbackScore(piece, up)).toBeGreaterThan(0);
    expect(feedbackScore({ ...piece, image: 'other' }, up)).toBeGreaterThan(0); // another olive Nike jacket gains too
    const down = buildFeedback([{ kind: 'dislike', target: 'piece', key: piece.image, pieces: [piece], at: daysAgo(0) }], now);
    expect(feedbackScore(piece, down)).toBeLessThan(0);
  });
  it('old feedback counts less (half after 30 days) and every affinity stays between -1 and 1', () => {
    const ev = (age: number): Ev => ({ kind: 'like', target: 'piece', key: piece.image, pieces: [piece], at: daysAgo(age) });
    const fresh = Math.atanh(buildFeedback([ev(0)], now).piece.get(piece.image)!);
    const old = Math.atanh(buildFeedback([ev(HALF_LIFE_DAYS)], now).piece.get(piece.image)!);
    expect(old).toBeCloseTo(fresh / 2, 5);
    const many = buildFeedback(Array.from({ length: 200 }, () => ev(0)), now);
    expect(many.piece.get(piece.image)!).toBeLessThanOrEqual(1);
  });
  it('not interested hides the look or the piece', () => {
    const m = buildFeedback([
      { kind: 'hide', target: 'look', key: 'a|b|c', pieces: [], at: daysAgo(1) },
      { kind: 'hide', target: 'piece', key: piece.image, pieces: [piece], at: daysAgo(1) },
    ], now);
    expect(m.hiddenLooks.has('a|b|c')).toBe(true);
    expect(m.hiddenPieces.has(piece.image)).toBe(true);
  });
});

describe('feedback changes the ranking', () => {
  const req = { occasion: 'Casual Hangout', gender: 'Female' as const };
  const count = (l: RankedOutfit[], f: (p: RankedOutfit['pieces'][number]) => boolean) => l.slice(0, 12).flatMap(o => o.pieces).filter(f).length;

  it('liking looks with a colour brings more of that colour', async () => {
    const base = await rankOutfits(req, { seed: 1, n: 24 });
    const colour = 'Olive';
    const liked = (await rankOutfits({ ...req, filters: { colour } }, { seed: 1, n: 6 })).slice(0, 3);
    const m = buildFeedback(liked.map(o => lookEvent(o, 'like')), now);
    const after = await rankOutfits({ ...req, feedback: m }, { seed: 1, n: 24 });
    expect(count(after, p => p.colour === colour)).toBeGreaterThan(count(base, p => p.colour === colour));
    const withReason = after.find(o => o.pieces.some(p => p.colour === colour));
    expect(withReason?.why.join(' ')).toMatch(/liked/);
  });

  it('disliking looks lowers their colours and types', async () => {
    const base = await rankOutfits(req, { seed: 1, n: 24 });
    const top = base[0].pieces.find(p => p.category === 'Tops' || p.category === 'Dresses')!;
    const m = buildFeedback(base.slice(0, 4).map(o => lookEvent(o, 'dislike')), now);
    const after = await rankOutfits({ ...req, feedback: m }, { seed: 1, n: 24 });
    expect(after.slice(0, 4).map(o => o.key)).not.toEqual(base.slice(0, 4).map(o => o.key));
    expect(count(after, p => p.image === top.image)).toBeLessThanOrEqual(count(base, p => p.image === top.image));
  });

  it('a piece or look marked not interested never comes back, in lists or as an alternative', async () => {
    const base = await rankOutfits(req, { seed: 1, n: 24 });
    const shoe = base[0].pieces.find(p => p.category === 'Footwear')!;
    const m = buildFeedback([
      { kind: 'hide', target: 'piece', key: shoe.image, pieces: [{ image: shoe.image, colour: shoe.colour, type: shoe.type }], at: daysAgo(0) },
      lookEvent(base[1], 'hide'),
    ], now);
    for (const seed of [1, 2, 3]) {
      const after = await rankOutfits({ ...req, feedback: m }, { seed, n: 24 });
      expect(after.length).toBeGreaterThanOrEqual(12);
      expect(after.some(o => o.pieces.some(p => p.image === shoe.image))).toBe(false);
      expect(after.some(o => o.key === base[1].key)).toBe(false);
    }
    const i = base[2].pieces.findIndex(p => p.category === 'Footwear');
    const alts = await alternatives(base[2], i, { ...req, feedback: m }, 'swap', 50);
    expect(alts.some(p => p.image === shoe.image)).toBe(false);
  });
});
