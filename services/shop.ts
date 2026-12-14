// The shop: search and filters over the catalogue, a plain description of each piece, similar pieces, and looks built
// around one piece. The catalogue is a 2011 to 2017 sample of Myntra listings: it has no prices, sizes or stock,
// so nothing here shows or guesses them.
import { CATALOG, DISCOVER_CATEGORIES, contextOf, pieceFromCatalog, rankOutfits, type CatalogItem, type OutfitRequest, type RankedOutfit } from './outfits';
import { colourInfo, pairScore } from './colour';

export interface ShopFilters { line?: string; category?: string; type?: string; colour?: string; brand?: string; usage?: string; season?: string }
export type ShopSort = 'relevance' | 'name';
const FILTER_FIELD: Record<keyof ShopFilters, keyof CatalogItem> = { line: 'gender', category: 'category', type: 'type', colour: 'colour', brand: 'brand', usage: 'usage', season: 'season' };

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const INDEX = new Map(CATALOG.map(i => [i.id, { name: words(i.name), brand: words(i.brand), type: words(i.type), colour: words(i.colour) }]));

/**
 * How well an item matches a search, or 0 if it doesn't. Every word typed must start a word in the name, brand, type
 * or colour ("nav sh" finds "Navy Blue Shirt"). A word that is the type or colour counts most, then brand, then name;
 * typing every word of the type or colour counts extra.
 */
export function matchScore(item: CatalogItem, query: string): number {
  const q = words(query);
  if (!q.length) return 1;
  const f = INDEX.get(item.id)!;
  let score = 0;
  for (const w of q) {
    const hit = (xs: string[]) => xs.some(x => x.startsWith(w));
    const exact = (xs: string[]) => xs.includes(w);
    const s = (exact(f.type) ? 4 : hit(f.type) ? 3 : 0) + (exact(f.colour) ? 3 : hit(f.colour) ? 2 : 0) + (hit(f.brand) ? 2 : 0) + (hit(f.name) ? 1 : 0);
    if (!s) return 0;
    score += s;
  }
  // Every word of the type typed out ("navy shirt") puts shirts above t-shirts; the same for colour (blue above navy blue).
  const all = (xs: string[]) => xs.every(x => q.includes(x));
  return score + (all(f.type) ? 3 : 0) + (all(f.colour) ? 2 : 0);
}

/** Catalogue items that match the search and every filter, best match first (or A to Z by name). */
export function searchCatalog(query: string, filters: ShopFilters = {}, sort: ShopSort = 'relevance', items: CatalogItem[] = CATALOG): CatalogItem[] {
  const active = (Object.keys(filters) as (keyof ShopFilters)[]).filter(k => filters[k]);
  const scored: { i: CatalogItem; s: number }[] = [];
  for (const i of items) {
    if (!active.every(k => i[FILTER_FIELD[k]] === filters[k])) continue;
    const s = matchScore(i, query);
    if (s) scored.push({ i, s });
  }
  const byName = (a: CatalogItem, b: CatalogItem) => a.name.localeCompare(b.name) || a.id - b.id;
  return scored.sort((a, b) => (sort === 'relevance' && b.s - a.s) || byName(a.i, b.i)).map(x => x.i);
}

/** The values a filter can take, A to Z, counted within the search and the other filters' choices (so no option leads to nothing). */
export function filterOptions(key: keyof ShopFilters, filters: ShopFilters = {}, query = ''): { value: string; count: number }[] {
  const others = { ...filters, [key]: undefined };
  const n = new Map<string, number>();
  for (const i of searchCatalog(query, others, 'name')) { const v = String(i[FILTER_FIELD[key]]); n.set(v, (n.get(v) ?? 0) + 1); }
  return [...n].map(([value, count]) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value));
}

export const USAGE_WORD: Record<string, string> = { Casual: 'casual', Formal: 'formal', Ethnic: 'traditional', Sports: 'sports', Party: 'party', 'Smart Casual': 'smart-casual' };
export const SEASON_WORD: Record<string, string> = { Spring: 'spring', Summer: 'summer', Fall: 'autumn', Winter: 'winter' };

/** A plain description written only from the listing's own fields. */
export function describeItem(i: CatalogItem): string {
  const line = i.gender === 'Men' ? "men's" : "women's";
  const type = i.type.toLowerCase();
  const plural = /s$/.test(i.type) && i.type !== 'Dress';
  return `${plural ? 'These' : 'A'} ${i.colour.toLowerCase()} ${type} by ${i.brand} from the ${line} line. ` +
    `The listing files ${plural ? 'them' : 'it'} as ${USAGE_WORD[i.usage] ?? i.usage.toLowerCase()} wear for ${SEASON_WORD[i.season] ?? i.season.toLowerCase()}.`;
}

/**
 * Pieces like this one: always the same garment type and line, then ranked by colour (same colour, then colours
 * that pair well), brand, usage and season.
 */
export function similarItems(item: CatalogItem, n = 8): CatalogItem[] {
  const fam = colourInfo(item.colour)?.family;
  const score = (o: CatalogItem) => (o.colour === item.colour ? 4 : colourInfo(o.colour)?.family === fam ? 2.5 : pairScore(o.colour, item.colour) >= 0.75 ? 1 : 0)
    + (o.brand === item.brand ? 1.5 : 0) + (o.usage === item.usage ? 1 : 0) + (o.season === item.season ? 0.5 : 0);
  return CATALOG.filter(o => o.id !== item.id && o.type === item.type && o.gender === item.gender)
    .map(o => ({ o, s: score(o) })).sort((a, b) => b.s - a.s || a.o.id - b.o.id).slice(0, n).map(x => x.o);
}

// The Discover categories to try first for a piece, by what the listing says it is for. Then every other category.
const FIRST_FOR: Record<string, string[]> = {
  Casual: ['casual', 'smart-casual', 'streetwear', 'summerwear', 'winterwear'], 'Smart Casual': ['smart-casual', 'business-casual', 'casual'],
  Formal: ['formal', 'business-casual', 'smart-casual'], Ethnic: ['traditional', 'wedding'], Sports: ['sportswear', 'streetwear', 'casual'],
  Party: ['partywear', 'date-night', 'casual'],
};

/**
 * Ranked looks built around one catalogue piece. The piece is in every look; the rest is chosen by the outfit engine
 * under the first category (by the piece's usage) where it fits and at least one valid look can be made.
 */
export async function styleThisPiece(item: CatalogItem, base: OutfitRequest = {}, n = 6): Promise<{ label: string; looks: RankedOutfit[]; req: OutfitRequest }> {
  const anchor = pieceFromCatalog(item);
  const order = [...new Set([...(FIRST_FOR[item.usage] ?? []), ...DISCOVER_CATEGORIES.map(c => c.id)])];
  for (const category of order) {
    const req: OutfitRequest = { ...base, useWardrobe: false, mood: '', occasion: '', filters: {}, category, gender: item.gender === 'Men' ? 'Male' : 'Female', anchor };
    const looks = await rankOutfits(req, { n, seed: 1 });
    if (looks.length) return { label: contextOf({ category }).label, looks, req };
  }
  return { label: '', looks: [], req: base };
}

/** A look's pieces with the given photo first, so a collage shows that piece as its large lead frame. */
export function pieceFirst<T extends { image?: string }>(items: T[], image: string): T[] {
  return [...items.filter(i => i.image === image), ...items.filter(i => i.image !== image)];
}

/** The design without its colour: "Nike Men Blue T-shirt" -> "nike men t-shirt". */
const designOf = (i: CatalogItem) => i.name.toLowerCase().replace(i.colour.toLowerCase(), '').replace(/\s+/g, ' ').trim();

/**
 * Colour variants: the same design (name without the colour), type, brand and line in other colours that are really
 * in the catalogue, one per colour. Empty when the sample has no other colour of this design.
 */
export function colourVariants(item: CatalogItem): CatalogItem[] {
  const design = designOf(item);
  const seen = new Set([item.colour]);
  return CATALOG.filter(o => o.id !== item.id && o.type === item.type && o.gender === item.gender && o.brand === item.brand && designOf(o) === design)
    .sort((a, b) => a.colour.localeCompare(b.colour) || a.id - b.id)
    .filter(o => (seen.has(o.colour) ? false : (seen.add(o.colour), true)));
}
