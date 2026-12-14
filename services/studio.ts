// Outfit Studio helpers built on the ranking engine (outfits.ts). Nothing here scores pieces on its own terms:
// the compatibility score is the engine's own look total, put on a 0 to 100 scale against the best look the engine
// found for the same request, and every other number is one of the engine's explanation scores.
import { contextOf, describeLook, pieceFromCatalog, rankOutfits, ruleViolations, CATALOG, type OutfitRequest, type Piece, type RankedOutfit } from './outfits';
import { outfitColourScore } from './colour';

export interface Compatibility {
  /** 0 to 100: this look's engine total as a share of the best total in `reference` (capped at 100). Null without a reference. */
  score: number | null;
  /** The engine's raw total for the look (pieces plus 2 x colour harmony, minus small penalties). */
  total: number;
  /** The best total in the reference list the score is measured against. */
  best: number | null;
  /** Engine explanation scores as percentages. */
  parts: { label: string; value: number; means: string }[];
}

const pct = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 100);

/**
 * How well a look holds together, from the engine's own scores.
 * score = round(100 x total / best total in the reference list), capped to 0..100. A look you changed can beat the
 * engine's best; it then shows 100. When the best total is not positive there is nothing to scale against: score is null.
 */
export function compatibility(look: RankedOutfit, reference: RankedOutfit[] = []): Compatibility {
  const totals = reference.map(r => r.scores.total);
  const best = totals.length ? Math.max(...totals, look.scores.total) : null;
  const score = best !== null && best > 0 ? Math.round(100 * Math.max(0, Math.min(1, look.scores.total / best))) : null;
  return {
    score, total: look.scores.total, best,
    parts: [
      { label: 'Colour harmony', value: pct(look.scores.colour), means: 'How well every pair of colours in the look goes together.' },
      { label: 'Right for the occasion', value: pct(look.scores.occasion), means: 'Share of pieces made for this occasion.' },
      { label: 'Style staples', value: pct(look.scores.style), means: `Share of pieces that are staples of the ${look.style.toLowerCase()} style.` },
    ],
  };
}

export interface Comparison {
  rows: { label: string; values: (number | string)[]; best: number[] }[];
  /** Piece photos that appear in more than one of the compared looks. */
  shared: string[];
}

/** Side-by-side numbers for 2 or 3 looks. `best` lists the indexes with the top value of a numeric row. */
export function compareLooks(looks: RankedOutfit[], reference: RankedOutfit[] = looks): Comparison {
  const top = (vals: number[]) => { const m = Math.max(...vals); return vals.flatMap((v, i) => (v === m ? [i] : [])); };
  const num = (label: string, f: (l: RankedOutfit) => number) => { const values = looks.map(f); return { label, values, best: top(values) }; };
  const text = (label: string, f: (l: RankedOutfit) => string) => ({ label, values: looks.map(f), best: [] as number[] });
  const comp = looks.map(l => compatibility(l, reference));
  const count = new Map<string, number>();
  looks.forEach(l => new Set(l.pieces.map(p => p.image)).forEach(img => count.set(img, (count.get(img) ?? 0) + 1)));
  return {
    rows: [
      num('Compatibility', l => comp[looks.indexOf(l)].score ?? 0),
      num('Colour harmony', l => pct(l.scores.colour)),
      num('Right for the occasion', l => pct(l.scores.occasion)),
      num('Style staples', l => pct(l.scores.style)),
      num('Pieces', l => l.pieces.length),
      text('Style', l => l.style),
      text('Occasion', l => l.occasion),
      text('Season', l => l.season),
    ],
    shared: [...count].filter(([, n]) => n > 1).map(([img]) => img),
  };
}

/** Days since 1 January 1970 in local time: the same number all day, a new one at midnight. */
export const dayNumber = (d: Date = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);

/** One look for today: the engine's best look for the request with today's date as the seed. Same day, same look. */
export async function outfitOfTheDay(req: OutfitRequest, d: Date = new Date()): Promise<RankedOutfit | null> {
  const [look] = await rankOutfits(req, { n: 1, seed: dayNumber(d) });
  return look ?? null;
}

/** The seasonal edit for a month: Winterwear from October to February, Summerwear otherwise (Discover categories). */
export const seasonalCategory = (d: Date = new Date()) => ([9, 10, 11, 0, 1].includes(d.getMonth()) ? 'winterwear' : 'summerwear');

/**
 * Accessories that could be added to a look without breaking a rule, best colour match first. Only for looks with no
 * accessory (the engine allows one).
 */
export function accessoryOptions(look: RankedOutfit, req: OutfitRequest, n = 6): Piece[] {
  if (look.pieces.some(p => p.category === 'Accessory')) return [];
  const { ctx } = contextOf(req);
  const line = look.gender;
  const colours = look.pieces.map(p => p.colour);
  return CATALOG.filter(i => i.category === 'Accessory' && (!line || i.gender === line))
    .map(pieceFromCatalog)
    .filter(p => !req.exclude?.has(p.image) && !ruleViolations([...look.pieces, p], ctx).length)
    .map(p => ({ p, v: outfitColourScore([...colours, p.colour]) }))
    .sort((a, b) => b.v - a.v || a.p.name.localeCompare(b.p.name))
    .filter((x, i, all) => all.findIndex(y => y.p.type === x.p.type && y.p.colour === x.p.colour) === i)
    .slice(0, n).map(x => x.p);
}

/** The look with a piece added, re-scored by the engine. The name stays. */
export const addPiece = (look: RankedOutfit, piece: Piece, req: OutfitRequest) => describeLook([...look.pieces, piece], req, { name: look.name });

/** The look without piece `index` (accessories and layers only: a look still needs its garments and shoes). */
export async function removePiece(look: RankedOutfit, index: number, req: OutfitRequest): Promise<RankedOutfit> {
  const p = look.pieces[index];
  if (!p || !['Accessory', 'Outerwear'].includes(p.category)) throw new Error('Only an accessory or a layer can be removed');
  return describeLook(look.pieces.filter((_, i) => i !== index), req, { name: look.name });
}
