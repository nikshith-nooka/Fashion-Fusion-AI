// Outfits: the catalogue, mood reading and the ranking engine that turns a request into a ranked, varied list of
// complete looks. The single-look functions the rest of the app uses (generateOutfitsForMood) are built on it.
// The rules and weights are documented in README.md ("How looks are ranked").
import catalogData from '../data/catalog.json';
import { ARCHETYPES, ARCHETYPE_KEYS, type Archetype } from '../data/archetypes';
import { colourInfo, hexOf, nearestColour, outfitColourScore, pairScore, toLab } from './colour';
import { cosine, embed } from './textModel';
import { feedbackReason, feedbackScore, NO_FEEDBACK, plural, type FeedbackModel } from './feedback';
import type { BodyProfile, ClothingItem, Outfit, StyleDNA, UserProfile, WardrobeItem } from '../types';

type Category = WardrobeItem['category'];
export type Rng = () => number;
export type Line = 'Men' | 'Women';

export interface CatalogItem {
  id: number; name: string; brand: string; type: string; category: Category; colour: string;
  gender: Line; usage: string; season: string; image: string;
}
/** One garment in an outfit, with what the collage needs. `id` is set for catalogue pieces. */
export interface Piece {
  id?: number; name: string; brand?: string; type: string; category: Category; colour: string; image: string; owned: boolean;
  usage: string; gender?: Line; season?: string;
}

export const CATALOG = catalogData as CatalogItem[];

const pick = <T,>(xs: T[], rng: Rng) => xs[Math.floor(rng() * xs.length)];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const an = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a');

/** Seeded random numbers (mulberry32), so a list is the same every time for the same seed. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Recovers the archetypes from a saved Style DNA title ("Urban Minimalist" -> minimalist, streetwear). */
export function archetypesOfDNA(dna?: StyleDNA | null): Archetype[] {
  if (!dna) return [];
  const t = dna.title.toLowerCase();
  const primary = ARCHETYPE_KEYS.find(k => t.endsWith(ARCHETYPES[k].noun.toLowerCase()));
  const secondary = ARCHETYPE_KEYS.find(k => t.startsWith(ARCHETYPES[k].modifier.toLowerCase()));
  return [...new Set([primary, secondary].filter(Boolean) as Archetype[])];
}

export const STYLE_LABEL: Record<Archetype, string> = { minimalist: 'Minimal', classic: 'Classic', streetwear: 'Streetwear',
  bohemian: 'Boho', glam: 'Glam', vintage: 'Vintage', eclectic: 'Eclectic' };

/**
 * What an occasion or a Discover category allows and prefers.
 * Hard rules: `only`/`ban` (garment types), `seasons` (every garment's catalogue season, accessories excepted),
 * `need` (at least one of these types), `neutral` (neutral colours only). Everything else is a score nudge.
 */
export interface Context {
  usages: string[];  // catalogue usages, best first: the first scores 1, the others 0.6
  noun: string[];
  phrase: string;
  ban: string[];
  only?: string[];
  outer: number;     // 0.5 or more adds a layer (jacket or blazer)
  dress: number;     // how much dress-based looks are preferred (0 to 1)
  shoes: string;
  seasons?: string[];
  need?: string[];
  neutral?: boolean;
  favour?: string[]; // types that score a little higher
  style?: Archetype; // the style this category leans to
}

export const OCCASIONS: Record<string, Context> = {
  'Casual Hangout': { usages: ['Casual'], noun: ['Weekend Edit', 'Hangout Look', 'Easy Day Look'], phrase: 'a casual hangout',
    ban: ['Tie', 'Saree', 'Blazer', 'Formal Shoes', 'Heels'], outer: 0.3, dress: 0.3, shoes: 'keep it easy for a day on your feet' },
  'Date Night': { usages: ['Party', 'Casual', 'Smart Casual'], noun: ['Date Night Look', 'Dinner Date Look'], phrase: 'date night',
    ban: ['Track Pants', 'Flip Flops', 'Sports Shoes', 'Backpack', 'Cap', 'Sweatshirt', 'Tie', 'Leggings'], outer: 0.3, dress: 0.6, shoes: 'add polish without trying too hard' },
  'Office / Professional': { usages: ['Formal', 'Smart Casual'], noun: ['Office Edit', 'Workday Look', 'Boardroom Look'], phrase: 'the office',
    ban: ['T-Shirt', 'Sweatshirt', 'Track Pants', 'Shorts', 'Jeans', 'Leggings', 'Flip Flops', 'Sports Shoes', 'Cap', 'Backpack', 'Jumpsuit', 'Sunglasses', 'Earrings'], outer: 0.5, dress: 0.25, shoes: 'keep it sharp from desk to meeting' },
  'Formal Event': { usages: ['Formal', 'Party', 'Ethnic'], noun: ['Evening Look', 'Occasion Edit'], phrase: 'a formal event',
    ban: ['T-Shirt', 'Sweatshirt', 'Track Pants', 'Shorts', 'Leggings', 'Flip Flops', 'Sports Shoes', 'Casual Shoes', 'Cap', 'Backpack', 'Jeans', 'Sandals'], outer: 0.5, dress: 0.6, shoes: 'finish the line properly' },
  'Creative / Artsy': { usages: ['Casual', 'Smart Casual'], noun: ['Studio Look', 'Gallery Day Look'], phrase: 'a creative day out',
    ban: ['Tie', 'Formal Shoes', 'Track Pants'], outer: 0.35, dress: 0.4, shoes: 'keep you comfortable while you explore' },
  'Workout / Fitness': { usages: ['Sports'], noun: ['Training Kit', 'Gym Fit'], phrase: 'a workout',
    only: ['T-Shirt', 'Sweatshirt', 'Track Pants', 'Shorts', 'Leggings', 'Sports Shoes', 'Cap', 'Watch', 'Backpack'], ban: [], outer: 0, dress: 0, shoes: 'give you grip and support' },
  'Cozy Day In': { usages: ['Casual'], noun: ['Lounge Set', 'Slow Sunday Look'], phrase: 'a cosy day in',
    only: ['T-Shirt', 'Sweatshirt', 'Sweater', 'Top', 'Track Pants', 'Leggings', 'Shorts', 'Flip Flops', 'Sandals', 'Casual Shoes'], ban: [], outer: 0, dress: 0, shoes: 'are the easiest thing to slip on' },
};
export const DEFAULT_CONTEXT: Context = { usages: ['Casual', 'Smart Casual'], noun: ['Look', 'Edit'], phrase: 'your day',
  ban: ['Tie', 'Saree'], outer: 0.3, dress: 0.35, shoes: 'tie the look together' };

// Mood keyword rules. Each can add colours, favour or avoid types, switch the usage, or pick an occasion.
const MOOD_RULES: { re: RegExp; colours?: string[]; types?: string[]; avoid?: string[]; usage?: string; occasion?: string; adj?: string }[] = [
  { re: /\b(cozy|cosy|comfy|lazy|chill(ed)?|relaxed|snug)\b/, types: ['Sweater', 'Sweatshirt', 'Track Pants', 'Leggings'], adj: 'Cozy' },
  { re: /\b(cold|winter|chilly|snow|freezing|autumn|fall)\b/, types: ['Jacket', 'Sweater', 'Sweatshirt', 'Jeans', 'Trousers'], avoid: ['Shorts', 'Flip Flops', 'Sandals'], adj: 'Winter' },
  { re: /\b(hot|summer|sunny|beach|goa|humid|heat|vacation|holiday)\b/, types: ['Shorts', 'T-Shirt', 'Sandals', 'Flip Flops', 'Dress', 'Sunglasses', 'Top'], avoid: ['Jacket', 'Sweater', 'Sweatshirt', 'Blazer'], adj: 'Sunny' },
  { re: /\b(rain|rainy|monsoon|wet)\b/, types: ['Jacket', 'Casual Shoes', 'Jeans'], avoid: ['Saree', 'Flats', 'Heels'], adj: 'Rainy-Day' },
  { re: /\b(gym|workout|run|running|sport|sporty|athletic|yoga|training)\b/, usage: 'Sports', occasion: 'Workout / Fitness', adj: 'Active' },
  { re: /\b(ethnic|traditional|desi|festive|festival|diwali|wedding|shaadi|puja|pooja|eid|mehendi|sangeet|navratri|garba|haldi|onam|pongal)\b/, usage: 'Ethnic', occasion: 'Formal Event', adj: 'Festive' },
  { re: /\b(party|club|clubbing|night out|glam|sparkle|cocktail)\b/, usage: 'Party', occasion: 'Date Night', adj: 'Party' },
  { re: /\b(interview|office|meeting|work|professional|presentation|boardroom)\b/, usage: 'Formal', occasion: 'Office / Professional', adj: 'Power' },
  { re: /\b(date|romantic|romance|valentine)\b/, occasion: 'Date Night', adj: 'Romantic' },
  { re: /\b(confident|powerful|boss|bold|fierce)\b/, adj: 'Bold' },
  { re: /\b(sad|down|tired|low|blue mood|meh)\b/, types: ['Sweater', 'Sweatshirt'], adj: 'Comfort' },
  { re: /\b(happy|cheerful|excited|joyful|playful|fun)\b/, adj: 'Sunny' },
  { re: /\b(calm|peaceful|quiet|soft|gentle)\b/, adj: 'Soft' },
  { re: /\b(retro|vintage|nostalgic|throwback|90s|80s|70s)\b/, adj: 'Retro' },
  { re: /\b(pastel|pastels)\b/, colours: ['Peach', 'Lavender', 'Pink', 'Sea Green', 'Cream'] },
  { re: /\b(neon|bright|vibrant|colou?rful)\b/, colours: ['Yellow', 'Lime Green', 'Magenta', 'Orange', 'Turquoise Blue'] },
  { re: /\b(earthy|earth tones?|autumnal|rustic)\b/, colours: ['Brown', 'Olive', 'Rust', 'Beige', 'Mustard'] },
  { re: /\b(all black|monochrome|dark|gothic|goth|edgy)\b/, colours: ['Black', 'Charcoal', 'Grey'] },
  { re: /\b(white|clean|crisp|fresh)\b/, colours: ['White', 'Off White', 'Cream'] },
];
const COLOUR_WORDS = ['navy blue', 'navy', 'black', 'white', 'grey', 'gray', 'beige', 'cream', 'brown', 'tan', 'khaki', 'olive', 'green',
  'blue', 'teal', 'turquoise', 'yellow', 'mustard', 'gold', 'orange', 'rust', 'peach', 'red', 'maroon', 'burgundy', 'pink', 'magenta',
  'lavender', 'purple', 'silver'];
const COLOUR_WORD_MAP: Record<string, string> = { navy: 'Navy Blue', gray: 'Grey', turquoise: 'Turquoise Blue', burgundy: 'Maroon' };

export interface MoodSignals { colours: string[]; types: string[]; avoid: string[]; usage?: string; occasion?: string; adjective?: string }

export function readMood(mood: string): MoodSignals {
  const m = ` ${mood.toLowerCase()} `;
  const out: MoodSignals = { colours: [], types: [], avoid: [] };
  for (const r of MOOD_RULES) {
    if (!r.re.test(m)) continue;
    out.colours.push(...(r.colours ?? []));
    out.types.push(...(r.types ?? []));
    out.avoid.push(...(r.avoid ?? []));
    out.usage ??= r.usage;
    out.occasion ??= r.occasion;
    out.adjective ??= r.adj;
  }
  for (const w of COLOUR_WORDS) {
    if (new RegExp(`\\b${w}\\b`).test(m)) out.colours.push(COLOUR_WORD_MAP[w] ?? w.replace(/\b\w/g, c => c.toUpperCase()));
  }
  out.colours = [...new Set(out.colours)].filter(c => colourInfo(c));
  return out;
}

/** Mood text -> archetype weights (sum 1): sentence-embedding similarity to each archetype's description. */
export async function moodArchetypes(mood: string): Promise<Record<Archetype, number>> {
  const flat = Object.fromEntries(ARCHETYPE_KEYS.map(k => [k, 1 / ARCHETYPE_KEYS.length])) as Record<Archetype, number>;
  if (!mood.trim()) return flat;
  const [q, ...refs] = await embed([mood, ...ARCHETYPE_KEYS.map(k => ARCHETYPES[k].describe)]);
  const sims = refs.map(r => cosine(q, r));
  const e = sims.map(s => Math.exp(s * 12)); // temperature: a clear winner gets most of the weight
  const z = e.reduce((a, b) => a + b, 0);
  return Object.fromEntries(ARCHETYPE_KEYS.map((k, i) => [k, e[i] / z])) as Record<Archetype, number>;
}

const BODY: Record<Exclude<BodyProfile['bodyType'], ''>, { tip: string; adjust: (p: Piece) => number; outer?: number; dress?: number }> = {
  Pear: { tip: 'A darker bottom with a lighter, brighter top draws the eye up and balances wider hips.',
    adjust: p => (p.category === 'Bottoms' ? (isDark(p.colour) ? 0.5 : 0) + (p.type === 'Skirt' ? 0.3 : 0) - (p.type === 'Leggings' ? 0.3 : 0)
      : p.category === 'Tops' && !colourInfo(p.colour)?.neutral ? 0.3 : 0) },
  Apple: { tip: 'Longer tops and easy, straight shapes skim the middle and lengthen the body.',
    adjust: p => (['Kurta', 'Shirt', 'Top'].includes(p.type) ? 0.3 : 0) + (p.category === 'Dresses' ? 0.3 : 0) - (p.type === 'Belt' ? 0.4 : 0), dress: 0.1 },
  Hourglass: { tip: 'Pieces that follow your waist, like a belt or a fitted dress, show off your balanced shape.',
    adjust: p => (p.type === 'Belt' ? 0.5 : 0) + (p.type === 'Dress' ? 0.4 : 0), dress: 0.15 },
  Rectangle: { tip: 'Layers and a defined waist add shape, so a jacket or belt does a lot of work here.',
    adjust: p => (p.type === 'Belt' ? 0.4 : 0) + (p.category === 'Outerwear' ? 0.4 : 0), outer: 0.25 },
  'Inverted Triangle': { tip: 'A darker top with a brighter or fuller bottom balances broader shoulders.',
    adjust: p => (p.category === 'Tops' && isDark(p.colour) ? 0.4 : 0) + (p.category === 'Bottoms' && !colourInfo(p.colour)?.neutral ? 0.3 : 0)
      + (p.type === 'Skirt' ? 0.3 : 0) - (p.type === 'Blazer' ? 0.3 : 0) },
};

function isDark(colour: string): boolean {
  const c = colourInfo(colour);
  return !!c && toLab(c.rgb)[0] < 45;
}

// Garment types, longest first, to read the type out of a wardrobe item's name ("Navy Blue Casual Shoes").
const TYPES = [...new Set(CATALOG.map(i => i.type)), 'Jacket', 'Blazer', 'Dress', 'Saree', 'Jumpsuit', 'Tie']
  .filter((t, i, a) => a.indexOf(t) === i).sort((a, b) => b.length - a.length);
const DEFAULT_TYPE: Record<Category, string> = { Tops: 'Top', Bottoms: 'Trousers', Dresses: 'Dress', Outerwear: 'Jacket',
  Footwear: 'Casual Shoes', Accessory: 'Accessory', Unknown: 'Item' };
const TYPE_USAGE: Record<string, string> = { 'Formal Shoes': 'Formal', Blazer: 'Formal', Tie: 'Formal', Trousers: 'Smart Casual',
  Shirt: 'Smart Casual', 'Track Pants': 'Sports', 'Sports Shoes': 'Sports', Kurta: 'Ethnic', Saree: 'Ethnic', Heels: 'Party' };

export function pieceFromWardrobe(item: WardrobeItem): Piece {
  const n = item.name.toLowerCase();
  const type = item.type || (TYPES.find(t => n.includes(t.toLowerCase())) ?? DEFAULT_TYPE[item.category]);
  const colour = colourInfo(item.color)?.name ?? item.color;
  return { name: item.name, type, category: item.category, colour, image: item.imageUrl, owned: true, usage: TYPE_USAGE[type] ?? 'Casual' };
}
export const pieceFromCatalog = (i: CatalogItem): Piece => ({ id: i.id, name: i.name, brand: i.brand, type: i.type, category: i.category, colour: i.colour,
  image: `${import.meta.env?.BASE_URL ?? '/'}${i.image}`, owned: false, usage: i.usage, gender: i.gender, season: i.season });


/**
 * Profile answers the engine reads on every look (personalise.ts builds this from onboarding).
 * Each is a small nudge, smaller than words you type, so a typed mood still decides the look.
 */
export interface Taste {
  colours?: string[];  // favourite colours
  styles?: string[];   // archetype keys
  brands?: string[];   // brand names as they start catalogue product names
  seasons?: string[];  // catalogue seasons that suit your climate
  fit?: string;        // 'Slim' | 'Regular' | 'Relaxed'
}
// The catalogue has no fit data, so fit leans on garment types that are loose or tailored by nature.
const FIT_TYPES: Record<string, string[]> = {
  Relaxed: ['Sweatshirt', 'Sweater', 'Kurta', 'Track Pants', 'Shorts', 'Jumpsuit'],
  Slim: ['Shirt', 'Blazer', 'Trousers', 'Leggings'],
};
export const TASTE_WEIGHTS = { colour: 0.6, brand: 0.6, season: 0.4, fit: 0.3, styles: 0.3 };
const brandMatch = (p: Piece, brands: string[] = []) => brands.find(b => p.brand?.toLowerCase() === b.toLowerCase());

export function tasteScore(p: Piece, t: Taste = {}): number {
  let v = 0;
  if (t.colours?.includes(p.colour)) v += TASTE_WEIGHTS.colour;
  if (!p.owned && brandMatch(p, t.brands)) v += TASTE_WEIGHTS.brand;
  if (p.season && t.seasons?.includes(p.season)) v += TASTE_WEIGHTS.season;
  if (t.fit && FIT_TYPES[t.fit]?.includes(p.type)) v += TASTE_WEIGHTS.fit;
  return v;
}


// ---------------------------------------------------------------- Discover categories

const SPORT_TYPES = ['T-Shirt', 'Sweatshirt', 'Track Pants', 'Shorts', 'Leggings', 'Sports Shoes', 'Cap', 'Watch', 'Backpack'];

/**
 * The 13 Discover categories, each mapped onto catalogue attributes (usage, season, garment type, colour).
 * README.md has the same mapping as a table.
 */
export const DISCOVER_CATEGORIES: { id: string; label: string; blurb: string; ctx: Context }[] = [
  { id: 'casual', label: 'Casual', blurb: 'Easy everyday pieces', ctx: { ...OCCASIONS['Casual Hangout'], ban: [...OCCASIONS['Casual Hangout'].ban, 'Salwar', 'Kurta'] } },
  { id: 'formal', label: 'Formal', blurb: 'Shirts, tailoring and polished shoes', ctx: { usages: ['Formal', 'Smart Casual'], noun: ['Formal Edit', 'Tailored Look'], phrase: 'a formal day',
    only: ['Shirt', 'Top', 'Trousers', 'Skirt', 'Dress', 'Blazer', 'Formal Shoes', 'Heels', 'Flats', 'Watch', 'Belt', 'Tie', 'Handbag'], ban: [],
    outer: 0.3, dress: 0.2, shoes: 'finish the line properly', style: 'classic' } },
  { id: 'business-casual', label: 'Business Casual', blurb: 'Office-ready without a tie', ctx: { usages: ['Smart Casual', 'Formal', 'Casual'], noun: ['Workday Look', 'Desk-to-Dinner Look'],
    phrase: 'a relaxed office day', only: ['Shirt', 'Top', 'Sweater', 'Trousers', 'Skirt', 'Dress', 'Blazer', 'Formal Shoes', 'Casual Shoes', 'Flats', 'Heels', 'Watch', 'Belt', 'Handbag'],
    ban: [], outer: 0.3, dress: 0.25, shoes: 'keep it sharp from desk to meeting', style: 'classic' } },
  { id: 'streetwear', label: 'Streetwear', blurb: 'Sneakers, sweatshirts, city', ctx: { usages: ['Casual', 'Sports'], noun: ['Street Look', 'City Fit'], phrase: 'a day in the city',
    only: ['T-Shirt', 'Sweatshirt', 'Shirt', 'Top', 'Jeans', 'Track Pants', 'Shorts', 'Jacket', 'Casual Shoes', 'Sports Shoes', 'Cap', 'Backpack', 'Sunglasses', 'Watch'],
    ban: [], outer: 0.3, dress: 0, shoes: 'keep it comfortable for a day out', favour: ['Sweatshirt', 'Jeans', 'Casual Shoes', 'Cap'], style: 'streetwear' } },
  { id: 'traditional', label: 'Traditional', blurb: 'Kurtas, sarees and ethnic sets', ctx: { usages: ['Ethnic'], noun: ['Festive Look', 'Ethnic Edit'], phrase: 'a traditional occasion',
    only: ['Kurta', 'Saree', 'Salwar', 'Leggings', 'Trousers', 'Skirt', 'Top', 'Jacket', 'Sandals', 'Flats', 'Heels', 'Formal Shoes', 'Casual Shoes', 'Earrings', 'Necklace', 'Bracelet', 'Scarf', 'Watch', 'Handbag'],
    ban: [], need: ['Kurta', 'Saree', 'Salwar'], outer: 0, dress: 0.4, shoes: 'finish the look simply', style: 'bohemian' } },
  { id: 'partywear', label: 'Partywear', blurb: 'Evening shine and statement pieces', ctx: { usages: ['Party', 'Casual', 'Formal'], noun: ['Party Look', 'Night-Out Look'], phrase: 'a party',
    ban: ['Track Pants', 'Flip Flops', 'Sports Shoes', 'Backpack', 'Cap', 'Sweatshirt', 'Tie', 'Leggings', 'Kurta', 'Salwar', 'Saree', 'Sweater', 'Shorts'],
    outer: 0.2, dress: 0.7, shoes: 'are made for a night out', favour: ['Dress', 'Heels', 'Handbag', 'Earrings', 'Necklace', 'Jacket'], style: 'glam' } },
  { id: 'sportswear', label: 'Sportswear', blurb: 'Training and active days', ctx: { usages: ['Sports'], noun: ['Training Kit', 'Gym Fit'], phrase: 'a workout',
    only: SPORT_TYPES, ban: [], outer: 0, dress: 0, shoes: 'give you grip and support', style: 'streetwear' } },
  { id: 'minimalist', label: 'Minimalist', blurb: 'Neutral colours, clean lines', ctx: { usages: ['Casual', 'Smart Casual', 'Formal'], noun: ['Clean Edit', 'Quiet Look'], phrase: 'any day',
    ban: ['Tie', 'Saree', 'Track Pants', 'Salwar', 'Kurta', 'Cap'], neutral: true, outer: 0.3, dress: 0.3, shoes: 'keep the line simple', style: 'minimalist' } },
  { id: 'smart-casual', label: 'Smart Casual', blurb: 'Relaxed, but put together', ctx: { usages: ['Smart Casual', 'Casual'], noun: ['Smart Casual Look', 'Weekend Smart Look'], phrase: 'a smart-casual plan',
    only: ['Shirt', 'T-Shirt', 'Top', 'Sweater', 'Jeans', 'Trousers', 'Skirt', 'Dress', 'Blazer', 'Jacket', 'Casual Shoes', 'Formal Shoes', 'Flats', 'Heels', 'Watch', 'Belt', 'Sunglasses', 'Handbag'],
    ban: [], outer: 0.3, dress: 0.3, shoes: 'dress it up just enough', favour: ['Shirt', 'Jeans', 'Trousers', 'Watch'], style: 'classic' } },
  { id: 'winterwear', label: 'Winterwear', blurb: 'Layers for cold days', ctx: { usages: ['Casual', 'Smart Casual', 'Formal'], noun: ['Winter Layers', 'Cold-Day Look'], phrase: 'a cold day',
    ban: ['Shorts', 'Flip Flops', 'Sandals', 'Saree', 'Sunglasses'], seasons: ['Winter', 'Fall'], need: ['Jacket', 'Blazer', 'Sweater', 'Sweatshirt'],
    outer: 0.6, dress: 0.1, shoes: 'keep your feet warm', favour: ['Sweater', 'Sweatshirt', 'Jacket', 'Jeans', 'Scarf'] } },
  { id: 'summerwear', label: 'Summerwear', blurb: 'Light pieces for hot days', ctx: { usages: ['Casual'], noun: ['Summer Look', 'Sunny Day Look'], phrase: 'a hot day',
    ban: ['Jacket', 'Blazer', 'Sweater', 'Sweatshirt', 'Track Pants', 'Tie', 'Scarf', 'Formal Shoes'], seasons: ['Summer', 'Spring'],
    outer: 0, dress: 0.4, shoes: 'keep it breezy', favour: ['Shorts', 'T-Shirt', 'Dress', 'Sandals', 'Flip Flops', 'Sunglasses', 'Top'] } },
  { id: 'date-night', label: 'Date Night', blurb: 'Dinner dates and evenings out', ctx: OCCASIONS['Date Night'] },
  { id: 'wedding', label: 'Wedding & Events', blurb: 'Weddings, receptions, big days', ctx: { usages: ['Ethnic', 'Formal', 'Party'], noun: ['Celebration Look', 'Occasion Edit'], phrase: 'a wedding or big event',
    only: ['Kurta', 'Saree', 'Salwar', 'Shirt', 'Trousers', 'Blazer', 'Jacket', 'Dress', 'Formal Shoes', 'Heels', 'Flats', 'Sandals', 'Earrings', 'Necklace', 'Bracelet', 'Watch', 'Handbag', 'Tie', 'Scarf'],
    ban: [], need: ['Kurta', 'Saree', 'Salwar', 'Blazer', 'Dress', 'Shirt'], outer: 0.3, dress: 0.6, shoes: 'finish the look properly',
    favour: ['Kurta', 'Saree', 'Necklace', 'Earrings'], style: 'glam' } },
];

// ---------------------------------------------------------------- Requests and scoring

export interface OutfitFilters { style?: string; colour?: string; season?: string; occasion?: string }
/**
 * The weather filter. The dataset tags a listing with the season it was sold in, and very few garments are tagged
 * Winter alone, so the filter pairs seasons: warm = summer and spring, cold = autumn and winter.
 */
export const WEATHER: Record<string, string[]> = { warm: ['Summer', 'Spring'], cold: ['Fall', 'Winter'] };

/** Everything a list of looks depends on. Leave a field out to ignore it. */
export interface OutfitRequest {
  mood?: string;
  occasion?: string;      // a Stylist occasion ('Date Night')
  category?: string;      // a Discover category id ('streetwear'); wins over occasion
  gender?: UserProfile['gender']; // 'Male' / 'Female' pick one line; anything else gives looks from both lines
  useWardrobe?: boolean;
  wardrobe?: WardrobeItem[];      // pieces marked unavailable (in the wash, lent out) are left out
  wardrobeOnly?: boolean;         // with useWardrobe: only your own pieces, never the shop
  anchor?: Piece;                 // "style this piece": every look is built around it
  styleDNA?: StyleDNA;
  bodyProfile?: BodyProfile;
  taste?: Taste;
  feedback?: FeedbackModel;
  filters?: OutfitFilters;
  exclude?: ReadonlySet<string>; // piece photos never to use
}

interface Prep {
  ctx: Context; occasionLabel: string; signals: MoodSignals; weights: Record<Archetype, number>; palette: string[];
  body?: BodyProfile; taste: Taste; fb: FeedbackModel; lines: Line[]; owned: Piece[]; useWardrobe: boolean; colour?: string;
  styleDNA?: StyleDNA; mood: string; gender: UserProfile['gender']; wardrobeOnly: boolean; anchor?: Piece;
}

const moodCache = new Map<string, Promise<Record<Archetype, number>>>();
const SHOP = CATALOG.map(pieceFromCatalog);

/** The occasion or category rules a request is held to, with its filters applied. */
export function contextOf(req: OutfitRequest, signals: MoodSignals = readMood(req.mood ?? '')): { ctx: Context; label: string } {
  const f = req.filters ?? {};
  const cat = req.category ? DISCOVER_CATEGORIES.find(c => c.id === req.category) : undefined;
  const occ = cat ? '' : req.occasion || signals.occasion || '';
  let ctx = cat?.ctx ?? OCCASIONS[occ] ?? DEFAULT_CONTEXT;
  const fo = f.occasion ? OCCASIONS[f.occasion] : undefined;
  if (fo) ctx = { ...ctx, ban: [...ctx.ban, ...fo.ban], only: ctx.only && fo.only ? ctx.only.filter(t => fo.only!.includes(t)) : ctx.only ?? fo.only };
  if (f.season) {
    const want = WEATHER[f.season] ?? [f.season];
    ctx = { ...ctx, seasons: ctx.seasons ? ctx.seasons.filter(s => want.includes(s)) : want };
  }
  return { ctx, label: cat?.label ?? (occ || 'Everyday') };
}

async function prepare(req: OutfitRequest): Promise<Prep> {
  const mood = req.mood ?? '';
  const signals = readMood(mood);
  const f = req.filters ?? {};
  if (f.colour) signals.colours = [...new Set([...signals.colours, f.colour])];
  const { ctx, label } = contextOf(req, signals);
  if (!moodCache.has(mood)) moodCache.set(mood, moodArchetypes(mood));
  const weights = { ...(await moodCache.get(mood)!) };
  archetypesOfDNA(req.styleDNA).forEach((k, i) => { weights[k] += i === 0 ? 0.35 : 0.15; }); // your Style DNA nudges the look
  const taste = req.taste ?? {};
  const liked = (taste.styles ?? []).filter((k): k is Archetype => k in ARCHETYPES);
  liked.forEach(k => { weights[k] += TASTE_WEIGHTS.styles / liked.length; }); // and so do the styles you picked
  if (ctx.style) weights[ctx.style] += 0.5;
  if (f.style && f.style in ARCHETYPES) weights[f.style as Archetype] += 0.8;
  const fb = req.feedback ?? NO_FEEDBACK;
  for (const k of ARCHETYPE_KEYS) weights[k] = Math.max(0, weights[k] + FEEDBACK_STYLE * (fb.style.get(k) ?? 0));
  const gender = req.gender ?? '';
  const useWardrobe = !!req.useWardrobe;
  const exclude = req.exclude ?? new Set<string>();
  const owned = useWardrobe ? (req.wardrobe ?? []).filter(i => i.available !== false).map(pieceFromWardrobe)
    .filter(p => p.category !== 'Unknown' && !exclude.has(p.image)) : [];
  const anchor = req.anchor;
  const lines: Line[] = anchor?.gender ? [anchor.gender] : gender === 'Male' ? ['Men'] : gender === 'Female' ? ['Women'] : ['Men', 'Women'];
  return {
    ctx, occasionLabel: label, signals, weights, body: req.bodyProfile, taste, fb, owned, useWardrobe, colour: f.colour,
    palette: (req.styleDNA?.colorPalette.hexCodes ?? []).map(h => nearestColour(hexRgb(h)).name),
    lines, styleDNA: req.styleDNA, mood, gender, wardrobeOnly: useWardrobe && !!req.wardrobeOnly, anchor,
  };
}
/** How much a liked or disliked style (affinity -1..1) moves that style's weight. */
const FEEDBACK_STYLE = 0.4;

interface ScoreInput { prep: Prep; rng: Rng; jitter: number; exclude: ReadonlySet<string>; boost?: Boost }
interface Boost { colours: string[]; types: string[]; brands: string[] }

/** A piece's score: occasion fit, style, colours asked for, palette, body, wardrobe, profile, feedback, a little randomness. */
function scorePiece(p: Piece, s: ScoreInput): number {
  const { ctx, signals, weights, palette, body, taste, fb } = s.prep;
  let v = 0;
  const ui = ctx.usages.indexOf(p.usage);
  v += ui === 0 ? 1 : ui > 0 ? 0.6 : 0;
  if (signals.usage && p.usage === signals.usage) v += 1.2;
  for (const k of ARCHETYPE_KEYS) {
    if (ARCHETYPES[k].colours.includes(p.colour)) v += 0.8 * weights[k];
    if (ARCHETYPES[k].types.includes(p.type)) v += 0.6 * weights[k];
  }
  if (signals.colours.includes(p.colour)) v += 1.2;
  if (palette.includes(p.colour)) v += 0.5;
  if (signals.types.includes(p.type)) v += 0.8;
  if (signals.avoid.includes(p.type)) v -= 3;
  if (ctx.favour?.includes(p.type)) v += 0.6;
  if (body?.bodyType) v += BODY[body.bodyType].adjust(p);
  if (p.owned) v += 1.5;
  v += tasteScore(p, taste);
  v += feedbackScore(p, fb);
  if (s.boost) {
    if (s.boost.colours.includes(p.colour)) v += 0.8;
    if (s.boost.types.includes(p.type)) v += 0.6;
    if (p.brand && s.boost.brands.includes(p.brand)) v += 0.5;
  }
  return v + s.rng() * s.jitter;
}

function allowed(p: Piece, s: ScoreInput, line: Line): boolean {
  const { ctx, fb } = s.prep;
  if (p.category === 'Unknown' || s.exclude.has(p.image) || fb.hiddenPieces.has(p.image)) return false;
  if (p.gender && p.gender !== line) return false;
  if (p.owned && p.category === 'Accessory') return true; // your own accessories go with anything
  if (ctx.only && !ctx.only.includes(p.type)) return false;
  if (ctx.ban.includes(p.type)) return false;
  if (ctx.seasons && p.season && isGarment(p) && !ctx.seasons.includes(p.season)) return false;
  if (ctx.neutral && !colourInfo(p.colour)?.neutral) return false;
  if (sportyAtDressy(p, ctx)) return false;
  if (ethnicAtWork(p, ctx)) return false;
  return true;
}

/** Sportswear (a football jacket, sports sandals) has no place where neither sports nor casual wear fits (office, ethnic, party). */
// Shoes and sandals from sports brands read as sportswear even when the listing says "Casual".
const SPORT_BRANDS = new Set(['adidas', 'nike', 'puma', 'reebok', 'fila', 'asics', 'skechers', 'converse', 'vans', 'kappa', 'lotto', 'crocs']);
export const isSporty = (p: Piece) => p.usage === 'Sports' || (p.category === 'Footwear' && SPORT_BRANDS.has(p.brand?.toLowerCase() ?? ''));
const sportyAtDressy = (p: Piece, ctx: Context) =>
  !p.owned && isSporty(p) && !ctx.usages.includes('Sports') && !ctx.usages.includes('Casual');

/** Ethnic garments (a Nehru jacket, a kurta) don't mix into formal western looks unless the occasion is ethnic too. */
const ethnicAtWork = (p: Piece, ctx: Context) =>
  !p.owned && p.usage === 'Ethnic' && isGarment(p) && ctx.usages.includes('Formal') && !ctx.usages.includes('Ethnic');

// Seasons apply to garments only: the dataset's season tag on shoes and accessories is close to arbitrary.
const isGarment = (p: Piece) => ['Tops', 'Bottoms', 'Dresses', 'Outerwear'].includes(p.category);

/**
 * Every rule a finished look must keep; an empty list means it is valid. The engine never returns a look that
 * breaks one, and the offline report counts them as a check.
 */
export function ruleViolations(pieces: Piece[], ctx: Context = DEFAULT_CONTEXT): string[] {
  const v: string[] = [];
  const n = (c: Category) => pieces.filter(p => p.category === c).length;
  if (new Set(pieces.map(p => p.gender).filter(Boolean)).size > 1) v.push("mixes the men's and women's lines");
  if (n('Tops') > 1) v.push('two tops');
  if (n('Bottoms') > 1) v.push('two bottoms');
  if (n('Dresses') > 1 || (n('Dresses') && (n('Tops') || n('Bottoms')))) v.push('a dress with separates');
  if (!n('Dresses') && !(n('Tops') && n('Bottoms'))) v.push('no complete outfit');
  if (n('Footwear') !== 1) v.push('not one pair of shoes');
  if (n('Outerwear') > 1 || n('Accessory') > 1) v.push('too many extras');
  if (new Set(pieces.map(p => `${p.name}|${p.image}`)).size < pieces.length) v.push('the same piece twice');
  for (const p of pieces) {
    if (p.owned && p.category === 'Accessory') continue;
    if (ctx.ban.includes(p.type) || (ctx.only && !ctx.only.includes(p.type))) v.push(`${p.type} is not for ${ctx.phrase}`);
    if (ctx.seasons && p.season && isGarment(p) && !ctx.seasons.includes(p.season)) v.push(`${p.type} is for ${p.season}`);
    if (ctx.neutral && !colourInfo(p.colour)?.neutral) v.push(`${p.colour} is not neutral`);
    if (sportyAtDressy(p, ctx)) v.push(`sportswear is not for ${ctx.phrase}`);
  }
  const seasons = new Set(pieces.filter(isGarment).map(p => p.season));
  if (seasons.has('Summer') && seasons.has('Winter')) v.push('summer and winter pieces together');
  if (ctx.need && !pieces.some(p => ctx.need!.includes(p.type))) v.push(`needs one of: ${ctx.need.join(', ')}`);
  if (pieces.some(p => p.type === 'Tie') && !pieces.some(p => p.type === 'Shirt')) v.push('a tie without a shirt');
  return v;
}

// ---------------------------------------------------------------- Ranking

export interface OutfitScores {
  total: number;
  colour: number;   // whole-outfit colour score, 0..1 (colour.ts)
  occasion: number; // share of pieces made for this occasion
  style: number;    // share of pieces that are staples of the look's style
  season: number;   // share of garments that suit your climate or the chosen season
  taste: number;    // pieces that match your profile answers
  feedback: number; // what your likes and dislikes added
}

export interface RankedOutfit extends GeneratedOutfit {
  key: string;      // the piece photos: the same look always has the same key (matches dbService.lookKey)
  gender?: Line;
  style: string;    // style label ('Classic')
  styleKey: Archetype;
  occasion: string; // occasion or category label
  season: string;   // 'Summer', 'Winter and Autumn', 'All year'
  palette: { name: string; hex: string }[];
  why: string[];    // why it works, from the scores
  scores: OutfitScores;
}

export interface RankOptions {
  n?: number;              // how many looks (default 24)
  seed?: number;           // same seed, same list
  avoid?: RankedOutfit[];  // looks already shown: never repeated, and the new list stays unlike them
  like?: RankedOutfit;     // "show similar": favour this look's colours, types and brands
}

const SLOT_ORDER: Category[] = ['Tops', 'Dresses', 'Bottoms', 'Outerwear', 'Footwear', 'Accessory'];
const sortPieces = (pieces: Piece[]) => [...pieces].sort((a, b) => SLOT_ORDER.indexOf(a.category) - SLOT_ORDER.indexOf(b.category));
const keyOf = (pieces: Piece[]) => sortPieces(pieces).map(p => p.image).join('|');

type Scored = { p: Piece; v: number };
interface Combo { pieces: Scored[]; total: number }

function outerChance(prep: Prep): number {
  const b = prep.body?.bodyType ? BODY[prep.body.bodyType] : undefined;
  return prep.signals.avoid.includes('Jacket') ? 0 : prep.signals.types.includes('Jacket') ? 0.9 : prep.ctx.outer + (b?.outer ?? 0);
}

/** Total score of a finished look. Dresses count almost double: they fill the top and bottom slots on their own. */
function comboTotal(pieces: Scored[], prep: Prep, dressBias: number): number {
  const ps = pieces.map(x => x.p);
  let total = pieces.reduce((a, x) => a + x.v * (x.p.category === 'Dresses' ? 1.8 : 1), 0) + 2 * outfitColourScore(ps.map(p => p.colour));
  const top = ps.find(p => p.category === 'Tops'), bottom = ps.find(p => p.category === 'Bottoms');
  if (top && bottom && top.colour === bottom.colour && !colourInfo(top.colour)?.neutral) total -= 0.8; // no matching brights
  if (ps.some(p => p.category === 'Dresses')) total += dressBias;
  if (prep.useWardrobe && prep.owned.length) total -= 0.6 * Math.max(0, ps.filter(p => !p.owned).length - 2);
  return total;
}

/** Candidate looks for one line, best first. Beam search: best pieces per slot, best pairs, then shoes and extras. */
function candidates(prep: Prep, s: ScoreInput, line: Line): Combo[] {
  const { ctx, owned, signals, weights, body, anchor } = prep;
  const pool = (cat: Category, k: number): Scored[] => {
    if (anchor?.category === cat) return allowed(anchor, s, line) ? [{ p: anchor, v: scorePiece(anchor, s) }] : [];
    const mine = owned.filter(p => p.category === cat && allowed(p, s, line));
    const src = mine.length || prep.wardrobeOnly ? mine : SHOP.filter(p => p.category === cat && allowed(p, s, line));
    return src.map(p => ({ p, v: scorePiece(p, s) })).sort((a, b) => b.v - a.v).slice(0, k);
  };
  const b = body?.bodyType ? BODY[body.bodyType] : undefined;
  const dressBias = 2 * (ctx.dress + (b?.dress ?? 0) + 0.25 * (weights.glam + weights.bohemian) - 0.25 * (weights.streetwear + weights.minimalist)
    + (signals.types.includes('Dress') ? 0.2 : 0) - 0.35);
  const anchored = (c: Category) => anchor?.category === c;
  // An anchored dress needs no top or bottom; an anchored top or bottom rules dresses out. Anchored extras are always added.
  const tops = anchored('Dresses') ? [] : pool('Tops', 16), bottoms = anchored('Dresses') ? [] : pool('Bottoms', 16);
  const dresses = anchored('Dresses') || (!anchored('Tops') && !anchored('Bottoms') && line === 'Women' && ctx.dress > 0) ? pool('Dresses', 16) : [];
  const shoes = pool('Footwear', 10);
  const accs = ctx === OCCASIONS['Cozy Day In'] && !anchored('Accessory') ? [] : pool('Accessory', 8);
  const outers = outerChance(prep) >= 0.5 || anchored('Outerwear') ? pool('Outerwear', 6) : [];
  if (!shoes.length) return [];

  const bases: Scored[][] = [...tops.flatMap(t => bottoms.map(bt => [t, bt])), ...dresses.map(d => [d])]; // every top with every bottom

  // Add the piece that suits what is already there best (its own score plus how the colours sit together).
  const best = (have: Scored[], from: Scored[], k: number) => from
    .map(x => ({ x, m: x.v + 2 * outfitColourScore([...have, x].map(y => y.p.colour)) }))
    .sort((a, c) => c.m - a.m).slice(0, k).map(y => y.x);
  const combos: Combo[] = [];
  for (const base of bases) {
    for (const shoe of best(base, shoes, 5)) {
      const withShoes = [...base, shoe];
      const accOptions: (Scored | undefined)[] = [...(accs.length ? best(withShoes, accs, 3) : []), undefined];
      // Extras are optional: the same few accessories and layers win for every base, so requiring one would cap the
      // list at (number of winners x MAX_USES.extra) looks.
      for (const acc of accOptions) for (const outer of outers.length ? [...best(acc ? [...withShoes, acc] : withShoes, outers, 2), undefined] : [undefined]) {
        let look = acc ? [...withShoes, acc] : withShoes;
        if (outer) look = [...look, outer];
        if (prep.useWardrobe && owned.length) { // at most two shop pieces in a wardrobe look: drop shop extras first
          for (const extra of [outer, acc]) if (extra && !extra.p.owned && look.filter(x => !x.p.owned).length > 2) look = look.filter(x => x !== extra);
        }
        if (ruleViolations(look.map(x => x.p), ctx).length) continue;
        if (prep.colour && !look.some(x => x.p.colour === prep.colour)) continue;
        if (anchor && !look.some(x => x.p === anchor)) continue;
        combos.push({ pieces: look, total: comboTotal(look, prep, dressBias) });
      }
    }
  }
  return combos.sort((a, c) => c.total - a.total);
}

const SLOT_WEIGHT: Record<Category, number> = { Tops: 2, Bottoms: 2, Dresses: 3, Outerwear: 1.5, Footwear: 1, Accessory: 0.5, Unknown: 0.5 };
// The colours of the top and bottom (or the dress): two looks with the same pair read as the same idea on a card.
const baseColours = (ps: Piece[]) => ps.filter(p => ['Tops', 'Bottoms', 'Dresses'].includes(p.category)).map(p => p.colour).join('|');

/** Weighted share of look a's pieces that also appear in look b (main garments count most), plus SAME_COLOURS. */
function overlap(a: Piece[], b: Piece[]): number {
  const ib = new Set(b.map(p => p.image));
  let shared = 0, all = 0;
  for (const p of a) { all += SLOT_WEIGHT[p.category]; if (ib.has(p.image)) shared += SLOT_WEIGHT[p.category]; }
  const colourOf = (ps: Piece[], c: Category) => ps.find(p => p.category === c)?.colour;
  const sameSlot = (['Tops', 'Bottoms'] as Category[]).filter(c => colourOf(a, c) && colourOf(a, c) === colourOf(b, c)).length;
  return Math.min(1, (all ? shared / all : 0) + (baseColours(a) === baseColours(b) ? SAME_COLOURS : 0) + SAME_SLOT_COLOUR * sameSlot);
}

/** Maximal marginal relevance: each pick trades score (70%) against likeness to the looks already picked (30%). */
export const MMR_LAMBDA = 0.7;
// Added to the likeness of two looks whose top and bottom (or dress) share the same colours.
const SAME_COLOURS = 0.4;
// Added for each of top and bottom that has the same colour as in a look already picked (eleven pairs of navy jeans read as one).
const SAME_SLOT_COLOUR = 0.25;
// A top, bottom or dress appears in at most 2 looks of one list; shoes, accessories and layers in at most 6.
const MAX_USES = { main: 2, extra: 6 };

function diversify(combos: Combo[], n: number, prior: Piece[][], anchor?: Piece): Combo[] {
  if (!combos.length) return [];
  const hi = combos[0].total, lo = combos[combos.length - 1].total;
  const norm = (t: number) => (hi === lo ? 1 : (t - lo) / (hi - lo));
  const uses = new Map<string, number>();
  const picked: Combo[] = [];
  const pool = combos;
  const sims = pool.map(c => Math.max(0, ...prior.map(p => overlap(c.pieces.map(x => x.p), p))));
  const taken = new Set<number>();
  while (picked.length < n) {
    let bi = -1, bv = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      if (taken.has(i)) continue;
      const over = pool[i].pieces.some(({ p }) => !p.owned && p !== anchor && (uses.get(p.image) ?? 0) >= (['Tops', 'Bottoms', 'Dresses'].includes(p.category) ? MAX_USES.main : MAX_USES.extra));
      if (over) continue;
      const v = MMR_LAMBDA * norm(pool[i].total) - (1 - MMR_LAMBDA) * sims[i];
      if (v > bv) { bv = v; bi = i; }
    }
    if (bi < 0) break;
    taken.add(bi);
    const c = pool[bi];
    picked.push(c);
    c.pieces.forEach(({ p }) => uses.set(p.image, (uses.get(p.image) ?? 0) + 1));
    const ps = c.pieces.map(x => x.p);
    pool.forEach((o, i) => { if (!taken.has(i)) sims[i] = Math.max(sims[i], overlap(o.pieces.map(x => x.p), ps)); });
  }
  return picked;
}

/**
 * A ranked, varied list of complete looks for a request (the Stylist list, Discover, "show similar", regenerate).
 *
 * 1. Read the request: occasion or category rules, mood words and style weights (sentence embeddings), Style DNA,
 *    profile answers, filters and feedback.
 * 2. Score every allowed piece (scorePiece) and keep the best per slot.
 * 3. Build candidate looks: each of the best 16 tops with each of the best 16 bottoms, plus the best 16 dresses,
 *    each with its 5 best shoes, its 3 best
 *    accessories and, when the occasion or weather calls for it, its 2 best layers (each extra may also be left out). Looks that break a rule are dropped.
 * 4. Score each look: its pieces, twice the colour-harmony score, small penalties.
 * 5. Pick the list with maximal marginal relevance so it isn't one top with different shoes.
 */
export async function rankOutfits(req: OutfitRequest, opts: RankOptions = {}): Promise<RankedOutfit[]> {
  const prep = await prepare(req);
  const seed = opts.seed ?? 1;
  const rng = seeded(seed);
  const like = opts.like;
  const boost = like ? { colours: like.pieces.map(p => p.colour), types: like.pieces.map(p => p.type), brands: like.pieces.map(p => p.brand ?? '').filter(Boolean) } : undefined;
  const s: ScoreInput = { prep, rng, jitter: 0.3, exclude: req.exclude ?? new Set(), boost };
  const avoidKeys = new Set((opts.avoid ?? []).map(o => o.key));
  const seen = new Set<string>(); // your own pieces have no line, so both lines can build the same look: keep it once
  const combos = prep.lines.flatMap(line => candidates(prep, s, line))
    .sort((a, b) => b.total - a.total)
    .filter(c => { const k = keyOf(c.pieces.map(x => x.p)); if (seen.has(k)) return false; seen.add(k); return !avoidKeys.has(k) && !prep.fb.hiddenLooks.has(k); });
  const picked = diversify(combos, opts.n ?? 24, (opts.avoid ?? []).map(o => o.pieces), prep.anchor);
  return picked.map((c, i) => finish(c.pieces.map(x => x.p), c.total, prep, seeded(seed * 7919 + i)));
}

/** Words for catalogue usages. */
const USAGE_WORD: Record<string, string> = { Casual: 'casual', Formal: 'formal', Ethnic: 'traditional', Sports: 'sportswear', Party: 'party', 'Smart Casual': 'smart-casual' };
const seasonName = (s: string) => (s === 'Fall' ? 'autumn' : s.toLowerCase());
const listWords = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** The look's style (archetype with the most staples and colours in it), its scores and why it works, in words. */
function explain(pieces: Piece[], total: number, prep: Prep): Pick<RankedOutfit, 'why' | 'scores' | 'style' | 'styleKey' | 'season'> {
  const { ctx, taste, fb, weights } = prep;
  const fit = (k: Archetype) => pieces.reduce((a, p) => a + (ARCHETYPES[k].types.includes(p.type) ? 0.6 : 0) + (ARCHETYPES[k].colours.includes(p.colour) ? 0.4 : 0), 0);
  const styleKey = [...ARCHETYPE_KEYS].sort((a, b) => fit(b) * (1 + weights[b]) - fit(a) * (1 + weights[a]))[0];
  const A = ARCHETYPES[styleKey];
  const staples = pieces.filter(p => A.types.includes(p.type));
  const colours = [...new Set(pieces.map(p => p.colour))];
  const colourScore = outfitColourScore(pieces.map(p => p.colour));
  const forIt = pieces.filter(p => p.owned || ctx.usages.includes(p.usage));
  const clothes = pieces.filter(isGarment);
  const seasons = ['Spring', 'Summer', 'Fall', 'Winter'].filter(x => clothes.some(p => p.season === x));
  const wanted = ctx.seasons ?? taste.seasons ?? [];
  const inSeason = clothes.filter(p => p.season && wanted.includes(p.season));
  const myColours = colours.filter(c => taste.colours?.includes(c));
  const myBrand = pieces.map(p => brandMatch(p, taste.brands)).find(Boolean);
  const fbTotal = pieces.reduce((a, p) => a + feedbackScore(p, fb), 0);

  const why: string[] = [];
  const top = pieces.find(p => p.category === 'Tops'), bottom = pieces.find(p => p.category === 'Bottoms');
  const dress = pieces.find(p => p.category === 'Dresses');
  if (top && bottom) why.push(`The ${label(top)} and ${label(bottom)} ${harmony(top.colour, bottom.colour)}${colourScore >= 0.95 ? ', and every other colour here goes with both' : ''}.`);
  else if (dress) why.push(colourScore >= 0.95 ? `Every piece goes with the ${label(dress)}, so it stays the focus.` : `The ${label(dress)} sets the colours; the rest stays close to it.`);
  const usages = [...new Set(forIt.filter(p => !p.owned).map(p => USAGE_WORD[p.usage] ?? p.usage.toLowerCase()))];
  if (forIt.length === pieces.length && usages.length) why.push(`Every piece is ${listWords(usages)} wear, right for ${ctx.phrase}.`);
  else if (forIt.length && usages.length) why.push(`${forIt.length} of ${pieces.length} pieces are ${listWords(usages)} wear, right for ${ctx.phrase}.`);
  if (staples.length >= 2) why.push(`${STYLE_LABEL[styleKey]} at heart: the ${listWords(staples.map(p => p.type.toLowerCase()))} are ${STYLE_LABEL[styleKey].toLowerCase()} staples.`);
  if (ctx.seasons && clothes.length) why.push(`Every garment is made for ${listWords(seasons.map(seasonName))}.`);
  else if (inSeason.length && inSeason.length === clothes.filter(p => p.season).length) why.push('Made for the weather where you live.');
  if (myColours.length) why.push(`In your colours: ${listWords(myColours.map(c => c.toLowerCase()))}.`);
  if (myBrand) why.push(`From ${myBrand}, a brand you like.`);
  const reason = feedbackReason(pieces, fb);
  if (reason && fbTotal > 0) why.push(reason);

  const seasonLabel = seasons.length === 0 || seasons.length > 2 ? 'All year' : cap(listWords(seasons.map(seasonName)));
  return {
    why, styleKey, style: STYLE_LABEL[styleKey], season: seasonLabel,
    scores: { total: Math.round(total * 100) / 100, colour: Math.round(colourScore * 100) / 100, occasion: forIt.length / pieces.length,
      style: staples.length / pieces.length, season: clothes.length ? inSeason.length / clothes.length : 0,
      taste: pieces.filter(p => tasteScore(p, taste) > 0).length, feedback: Math.round(fbTotal * 100) / 100 },
  };
}

function finish(pieces: Piece[], total: number, prep: Prep, rng: Rng): RankedOutfit {
  const sorted = sortPieces(pieces);
  const written = writeOutfit(sorted, { mood: prep.mood, ctx: prep.ctx, signals: prep.signals, weights: prep.weights, palette: prep.palette,
    styleDNA: prep.styleDNA, bodyProfile: prep.body, gender: prep.gender, useWardrobe: prep.useWardrobe, owned: prep.owned.length, rng, taste: prep.taste });
  // A name that tells looks in one list apart: their main colours and the occasion ("Maroon & Navy Blue Workday Look").
  const main = sorted.filter(p => ['Tops', 'Dresses', 'Bottoms'].includes(p.category)).map(p => p.colour);
  const colours = [...new Set(main)];
  const name = `${colours.length > 1 ? `${colours[0]} & ${colours[1]}` : `${colours[0] ?? ''} ${sorted.find(p => p.category === 'Dresses')?.type ?? 'Tonal'}`} ${pick(prep.ctx.noun, rng)}`.trim();
  return {
    ...written, name, key: keyOf(sorted), gender: sorted.find(p => p.gender)?.gender, occasion: prep.occasionLabel,
    palette: [...new Set(sorted.map(p => p.colour))].map(name => ({ name, hex: hexOf(name) })),
    ...explain(sorted, total, prep),
  };
}

// ---------------------------------------------------------------- Variations

/**
 * Pieces that could replace piece `index` and still make a valid look with the rest, best first.
 * mode 'swap': any piece for the same slot. mode 'colour': the same garment type in other colours, the same design
 * first ("Nike Men Blue T-shirt" -> "Nike Men Red T-shirt"), one per colour.
 */
export async function alternatives(outfit: RankedOutfit, index: number, req: OutfitRequest, mode: 'swap' | 'colour' = 'swap', n = 6): Promise<Piece[]> {
  const prep = await prepare(req);
  const s: ScoreInput = { prep, rng: seeded(1), jitter: 0, exclude: req.exclude ?? new Set() };
  const target = outfit.pieces[index];
  const rest = outfit.pieces.filter((_, i) => i !== index);
  const line = outfit.gender ?? (prep.lines.length === 1 ? prep.lines[0] : 'Women');
  const inLook = new Set(outfit.pieces.map(p => p.image));
  const design = (p: Piece) => p.name.toLowerCase().replace(p.colour.toLowerCase(), '').replace(/\s+/g, ' ').trim();
  let pool = [...(prep.useWardrobe ? prep.owned : []), ...SHOP]
    .filter(p => p.category === target.category && !inLook.has(p.image) && allowed(p, s, line));
  if (mode === 'colour') pool = pool.filter(p => p.type === target.type && p.colour !== target.colour);
  const scored = pool
    .filter(p => !ruleViolations([...rest, p], prep.ctx).length)
    .map(p => ({ p, v: scorePiece(p, s) + 2 * outfitColourScore([...rest, p].map(x => x.colour)) + (mode === 'colour' && design(p) === design(target) ? 3 : 0) }))
    .sort((a, b) => b.v - a.v);
  const out: Piece[] = [];
  for (const { p } of scored) {
    if (mode === 'colour' && out.some(o => o.colour === p.colour)) continue;
    out.push(p);
    if (out.length === n) break;
  }
  return out;
}

/** The look with piece `index` replaced, re-scored and re-explained. The name follows the new colours, the noun stays. */
export async function swapPiece(outfit: RankedOutfit, index: number, piece: Piece, req: OutfitRequest): Promise<RankedOutfit> {
  const pieces = outfit.pieces.map((p, i) => (i === index ? piece : p));
  const look = await describeLook(pieces, req);
  const nouns = [...Object.values(OCCASIONS), ...DISCOVER_CATEGORIES.map(c => c.ctx)].flatMap(c => c.noun);
  const nounOf = (name: string) => nouns.find(x => name.endsWith(x));
  const was = nounOf(outfit.name), now = nounOf(look.name);
  return was && now ? { ...look, name: look.name.slice(0, -now.length) + was } : look;
}

/** Scores, explains and writes up any set of pieces (a swapped look, a saved look). */
export async function describeLook(pieces: Piece[], req: OutfitRequest, keep: { name?: string } = {}): Promise<RankedOutfit> {
  const prep = await prepare(req);
  const s: ScoreInput = { prep, rng: seeded(1), jitter: 0, exclude: new Set() };
  const scored = pieces.map(p => ({ p, v: scorePiece(p, s) }));
  const b = prep.body?.bodyType ? BODY[prep.body.bodyType] : undefined;
  const bias = 2 * (prep.ctx.dress + (b?.dress ?? 0) - 0.35);
  const look = finish(pieces, comboTotal(scored, prep, bias), prep, seeded(pieces.length));
  return keep.name ? { ...look, name: keep.name } : look;
}

const BY_IMAGE = new Map(CATALOG.map(i => [i.image, i]));
/** The catalogue item a piece photo belongs to ('/catalog/123.jpg' or the full URL), if it is one. */
export const catalogItemOf = (image = '') => (image.startsWith('data:') ? undefined : BY_IMAGE.get(image.slice(image.indexOf('catalog/'))));
// A no-photo wardrobe piece is drawn with its id inside (dbService.swatchImage), so it is found again after an edit.
const swatchIdOf = (img: string) => (img.startsWith('data:image/svg+xml') ? /ff-wardrobe-item:(.*?)-->/.exec(decodeURIComponent(img))?.[1] : undefined);

/** The pieces of a stored look (catalogue photos and your own photos), or null if one can't be found any more. */
export function piecesFromItems(items: ClothingItem[], wardrobe: WardrobeItem[] = []): Piece[] | null {
  const out: Piece[] = [];
  for (const it of items) {
    const img = it.image ?? '';
    const c = catalogItemOf(img);
    const sid = c ? undefined : swatchIdOf(img);
    const w = c ? undefined : wardrobe.find(x => x.imageUrl === img || (sid !== undefined && x.id === sid));
    if (c) out.push(pieceFromCatalog(c));
    else if (w) out.push(pieceFromWardrobe(w));
    else return null;
  }
  return out;
}

// ---------------------------------------------------------------- One look (the API the app used before)

export interface GeneratedOutfit extends Outfit { pieces: Piece[] }

/**
 * One outfit (3-5 pieces) for a mood and occasion, with the same fields as before (name, description, items with
 * name/description/purchaseUrl, imagePrompt) plus the pieces, whose photos make the moodboard.
 * It ranks a short list with rankOutfits and picks one of the best four, so asking again gives another good look.
 */
export async function generateOutfitsForMood(
  mood: string, occasion: string, gender: UserProfile['gender'], useWardrobe: boolean, wardrobe: WardrobeItem[],
  styleDNA?: StyleDNA, bodyProfile?: BodyProfile, rng: Rng = Math.random, exclude: ReadonlySet<string> = new Set(), taste: Taste = {},
  feedback?: FeedbackModel,
): Promise<RankedOutfit> {
  // The catalogue has a men's and a women's line; one outfit never mixes them. Without a gender, pick one per look.
  if (gender !== 'Male' && gender !== 'Female') gender = rng() < 0.5 ? 'Male' : 'Female';
  const list = await rankOutfits({ mood, occasion, gender, useWardrobe, wardrobe, styleDNA, bodyProfile, taste, exclude, feedback },
    { n: 4, seed: Math.floor(rng() * 2 ** 31) });
  if (!list.length) throw new Error("We couldn't put a look together for that. Try a different occasion.");
  return list[Math.floor(rng() * list.length)];
}

function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const label = (p: Piece) => `${p.colour.toLowerCase()} ${p.type === 'Accessory' ? 'accessory' : p.type.toLowerCase()}`;
const ROLE: Record<Category, string[]> = {
  Tops: ['sets the tone for the whole look', 'is the anchor piece up top', 'brings the colour story together'],
  Bottoms: ['gives the outfit a solid base', 'balances the top', 'keeps the shape clean'],
  Dresses: ['does the work on its own', 'is the star of the look', 'makes it a one-piece outfit'],
  Outerwear: ['is the layer to add when it cools down', 'adds structure over everything', 'finishes the silhouette'],
  Footwear: ['grounds the outfit', 'finishes the look from the ground up', 'keeps the whole thing wearable'],
  Accessory: ['is the finishing touch', 'adds a little personality', 'pulls the look together'],
  Unknown: ['rounds out the look'],
};

export function shopUrl(p: Piece | { colour: string; type: string; gender?: 'Men' | 'Women' }, gender?: UserProfile['gender']): string {
  const who = p.gender ?? (gender === 'Male' ? 'Men' : gender === 'Female' ? 'Women' : undefined);
  const q = [who?.toLowerCase(), p.colour.toLowerCase(), p.type.toLowerCase()].filter(Boolean).join(' ');
  return `https://www.myntra.com/${q.replace(/[^a-z0-9]+/g, '-')}?rawQuery=${encodeURIComponent(q)}`;
}

interface WriteInput {
  mood: string; ctx: Context; signals: MoodSignals; weights: Record<Archetype, number>; palette: string[];
  styleDNA?: StyleDNA; bodyProfile?: BodyProfile; gender: UserProfile['gender']; useWardrobe: boolean; owned: number; rng: Rng; taste: Taste;
}

function writeOutfit(pieces: Piece[], w: WriteInput): GeneratedOutfit {
  const order: Category[] = ['Tops', 'Dresses', 'Bottoms', 'Outerwear', 'Footwear', 'Accessory'];
  pieces = [...pieces].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  const ranked = [...ARCHETYPE_KEYS].sort((a, b) => w.weights[b] - w.weights[a]);
  const [a1, a2] = ranked;
  const adjective = w.signals.adjective ?? pick(ARCHETYPES[a1].adjectives, w.rng);
  const name = `${adjective} ${pick(w.ctx.noun, w.rng)}`;

  const said = new Set<string>(); // each reason once per look, so five pieces don't repeat the same line
  const items: ClothingItem[] = pieces.map(p => {
    const why = p.owned ? 'Already in your wardrobe.'
      : w.signals.colours.includes(p.colour) && !w.taste.colours?.includes(p.colour) ? `In the ${p.colour.toLowerCase()} you asked for.`
      : w.taste.colours?.includes(p.colour) ? `${p.colour} is one of your colours.`
      : brandMatch(p, w.taste.brands) ? `From ${brandMatch(p, w.taste.brands)}, a brand you like.`
      : w.palette.includes(p.colour) && w.styleDNA ? `Matches your ${w.styleDNA.colorPalette.name} palette.`
      : ARCHETYPES[a1].colours.includes(p.colour) ? `${cap(an(ARCHETYPES[a1].modifier))} ${ARCHETYPES[a1].modifier.toLowerCase()} favourite colour.`
      : colourInfo(p.colour)?.neutral ? 'An easy neutral that goes with everything here.' : `A pop of ${p.colour.toLowerCase()}.`;
    const fresh = p.owned || !said.has(why);
    said.add(why);
    return { name: p.name, description: `${sentence(p, pick(ROLE[p.category], w.rng))}${fresh ? ` ${why}` : ''}`, purchaseUrl: shopUrl(p, w.gender), image: p.image };
  });

  const top = pieces.find(p => p.category === 'Tops'), bottom = pieces.find(p => p.category === 'Bottoms');
  const dress = pieces.find(p => p.category === 'Dresses'), shoes = pieces.find(p => p.category === 'Footwear');
  const acc = pieces.find(p => p.category === 'Accessory'), outer = pieces.find(p => p.category === 'Outerwear');
  const m = w.mood.trim();
  const moodBit = m && m.length <= 60 && !m.endsWith('?') ? `, built around "${m}"` : ''; // a question reads badly in quotes
  const style = a2 && w.weights[a2] > 0.2 ? `${ARCHETYPES[a1].modifier.toLowerCase()}, ${ARCHETYPES[a2].modifier.toLowerCase()}` : ARCHETYPES[a1].modifier.toLowerCase();
  const parts = [`${cap(an(style))} ${style} take on ${w.ctx.phrase}${moodBit}.`];
  if (top && bottom) parts.push(`The ${label(top)} and ${label(bottom)} ${harmony(top.colour, bottom.colour)}.`);
  else if (dress) parts.push(`The ${label(dress)} does the heavy lifting, so everything else stays simple.`);
  if (shoes) parts.push(`${cap(label(shoes))} ${w.ctx.shoes}.`); // every footwear type is a plural noun
  if (acc || outer) parts.push(`${acc ? `Add the ${label(acc)}` : ''}${acc && outer ? ', and l' : outer ? 'L' : ''}${outer ? `ayer the ${label(outer)} if it gets cooler` : ''} to finish it.`);
  if (w.bodyProfile?.bodyType) parts.push(BODY[w.bodyProfile.bodyType].tip);
  if (w.useWardrobe) {
    const n = pieces.filter(p => p.owned).length;
    parts.push(w.owned === 0 ? 'No pieces in your wardrobe are ready to wear, so these come from the shop. Add your clothes to style what you own.'
      : n === pieces.length ? 'Every piece is already in your wardrobe.'
      : `${n} of these ${pieces.length} pieces are already in your wardrobe.`);
  }
  const imagePrompt = `Moodboard of ${pieces.map(label).join(', ')}, on a white background.`;
  return { name, description: parts.join(' '), items, imagePrompt, pieces };
}

/** "This black shirt sets the tone." / "These black trousers set the tone." */
function sentence(p: Piece, role: string): string {
  if (!/s$/.test(p.type) || p.type === 'Dress') return `This ${label(p)} ${role}.`;
  const [verb, ...rest] = role.split(' ');
  const plural = verb === 'is' ? 'are' : verb === 'does' ? 'do' : verb.replace(/(sh|ch|ss|x)es$/, '$1').replace(/([^s])s$/, '$1');
  return `These ${label(p)} ${[plural, ...rest].join(' ')}.`;
}

function harmony(a: string, b: string): string {
  const A = colourInfo(a), B = colourInfo(b);
  if (!A || !B) return 'work together';
  if (A.neutral && B.neutral) return 'keep the base clean and easy to wear';
  if (A.neutral || B.neutral) return `let the ${(A.neutral ? B : A).name.toLowerCase()} stand out against a neutral`;
  if (A.family === B.family) return 'stay in one colour family for a smooth, tonal look';
  return pairScore(a, b) >= 0.75 ? 'use neighbouring shades that blend naturally' : 'play opposite colours off each other for contrast';
}
