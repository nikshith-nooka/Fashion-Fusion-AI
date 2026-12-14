// "What's missing": which one piece would add the most complete outfits to what you own.
//
// A complete outfit is a top and a bottom (or a dress, where the occasion has dresses) plus one pair of shoes, all
// from your available pieces, that breaks none of the engine's rules for the occasion (ruleViolations) and has no
// two clashing colours (pairScore below 0.5: two unrelated brights). For every garment type and colour the catalogue
// has in your line, we add that piece to your wardrobe in our heads and count the new complete outfits it makes,
// occasion by occasion. Those counts are exact, not estimates: outfitCount(with) - outfitCount(without).
import { CATALOG, OCCASIONS, DEFAULT_CONTEXT, pieceFromWardrobe, ruleViolations, type CatalogItem, type Context, type Line, type Piece } from './outfits';
import { pairScore } from './colour';
import type { WardrobeItem } from '../types';

const CORE = ['Tops', 'Bottoms', 'Dresses', 'Footwear'];
const clash = (ps: Piece[]) => ps.some((a, i) => ps.slice(i + 1).some(b => pairScore(a.colour, b.colour) < 0.5));
const ok = (ps: Piece[], ctx: Context) => !ruleViolations(ps, ctx).length && !clash(ps);

/** Complete outfits that can be made from these pieces for one occasion (see the top of the file). */
export function outfitCount(pieces: Piece[], ctx: Context): number {
  return outfitsWith(pieces, ctx).length;
}

/** The complete outfits themselves; with `must`, only those that use that piece. */
export function outfitsWith(pieces: Piece[], ctx: Context, must?: Piece): Piece[][] {
  const of = (c: string) => pieces.filter(p => p.category === c);
  const shoes = of('Footwear');
  const bases: Piece[][] = [...of('Tops').flatMap(t => of('Bottoms').map(b => [t, b])), ...(ctx.dress > 0 ? of('Dresses').map(d => [d]) : [])];
  const out: Piece[][] = [];
  for (const base of bases) for (const s of shoes) {
    const look = [...base, s];
    if ((!must || look.includes(must)) && ok(look, ctx)) out.push(look);
  }
  return out;
}

export interface Gap {
  type: string; category: string; colour: string;
  added: number;                       // new complete outfits, all occasions together
  byOccasion: Record<string, number>;  // new complete outfits per occasion
  suggestions: CatalogItem[];          // catalogue pieces of this type and colour, in your line
}

/** Your available pieces as the engine sees them; pieces it can't place (category "not sure") are left out. */
export const ownedPieces = (wardrobe: WardrobeItem[]) => wardrobe.filter(w => w.available !== false).map(pieceFromWardrobe).filter(p => CORE.includes(p.category));

export const contextFor = (occasion: string): Context => OCCASIONS[occasion] ?? DEFAULT_CONTEXT;

/**
 * The pieces that would add the most complete outfits, best first: one colour per garment type (the colour that adds
 * most), only pieces that add at least one outfit. Ties go to the colour with more catalogue pieces to choose from.
 * A type and colour you already own (even a piece that is in the wash) is never suggested.
 */
export function findGaps(wardrobe: WardrobeItem[], occasions: string[], lines: Line[], n = 6): { now: Record<string, number>; gaps: Gap[] } {
  const owned = ownedPieces(wardrobe);
  const have = new Set(wardrobe.map(pieceFromWardrobe).map(p => `${p.type}|${p.colour}`));
  const ctxs = occasions.map(o => [o, contextFor(o)] as const);
  const now = Object.fromEntries(ctxs.map(([o, ctx]) => [o, outfitCount(owned, ctx)]));
  const groups = new Map<string, CatalogItem[]>();
  for (const i of CATALOG) {
    const k = `${i.type}|${i.colour}`;
    if (!lines.includes(i.gender) || !CORE.includes(i.category) || have.has(k)) continue;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  const best = new Map<string, Gap>();
  for (const items of groups.values()) {
    const { type, category, colour } = items[0];
    // The piece as if you owned it: same rules as your own clothes.
    const piece = pieceFromWardrobe({ id: 'candidate', name: `${colour} ${type}`, type, category, color: colour, imageUrl: 'candidate' });
    const byOccasion = Object.fromEntries(ctxs.map(([o, ctx]) => [o, outfitsWith([...owned, piece], ctx, piece).length]));
    const added = Object.values(byOccasion).reduce((a, b) => a + b, 0);
    if (!added) continue;
    const prev = best.get(type);
    if (!prev || added > prev.added || (added === prev.added && items.length > prev.suggestions.length)) {
      best.set(type, { type, category, colour, added, byOccasion, suggestions: items });
    }
  }
  const gaps = [...best.values()].sort((a, b) => b.added - a.added || b.suggestions.length - a.suggestions.length || a.type.localeCompare(b.type)).slice(0, n);
  return { now, gaps };
}
