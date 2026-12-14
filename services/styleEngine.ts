// Outfits, Style DNA quiz, Fashion Library and Trend Pulse, computed on the device from the app's own data.
// Every function returns the same shape the app's screens already use. The rules are documented in README.md.
import catalogData from '../data/catalog.json';
import stylesData from '../data/styles.json';
import trendsData from '../data/trends.json';
import { ARCHETYPES, ARCHETYPE_KEYS, type Archetype } from '../data/archetypes';
import { QUIZ_BANK } from '../data/quiz';
import { colourInfo, nearestColour, outfitColourScore, pairScore, toLab } from './colour';
import { cosine, embed } from './textModel';
import type {
  BodyProfile, ClothingItem, FashionStyleInfo, Outfit, QuizQuestion, StyleDNA, TrendResult, UserProfile, WardrobeItem,
} from '../types';

type Category = WardrobeItem['category'];
export type Rng = () => number;

export interface CatalogItem {
  id: number; name: string; type: string; category: Category; colour: string;
  gender: 'Men' | 'Women'; usage: string; season: string; image: string;
}
export interface StyleEntry {
  styleName: string; aliases: string[]; archetype: Archetype; keyElements: string[]; types: string[];
  colours: string[]; trend: boolean; description: string; source: { title: string; uri: string; revid: number } | null;
}
/** One garment in a generated outfit, with what the collage needs. */
export interface Piece {
  name: string; type: string; category: Category; colour: string; image: string; owned: boolean;
  usage: string; gender?: 'Men' | 'Women'; season?: string;
}

export const CATALOG = catalogData as CatalogItem[];
export const STYLES = (stylesData as { styles: StyleEntry[] }).styles;

const pick = <T,>(xs: T[], rng: Rng) => xs[Math.floor(rng() * xs.length)];
function shuffle<T>(xs: T[], rng: Rng): T[] {
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; }
  return xs;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const an = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a');

// ---------------------------------------------------------------- Style DNA quiz

/** 5 questions from the bank, 4 answers each, in random order. Same shape as before: id, question, answers[]. */
export async function generateStyleQuiz(rng: Rng = Math.random): Promise<QuizQuestion[]> {
  return shuffle([...QUIZ_BANK], rng).slice(0, 5).map((q, i) => ({
    id: i + 1,
    question: q.question,
    answers: shuffle([...ARCHETYPE_KEYS], rng).slice(0, 4).map(k => ({ text: q.answers[k], value: k })),
  }));
}

/** Counts the archetypes picked. Ties go to the archetype picked first. */
export function rankArchetypes(values: string[]): Archetype[] {
  const valid = values.filter((v): v is Archetype => v in ARCHETYPES);
  const count = new Map<Archetype, number>();
  valid.forEach(v => count.set(v, (count.get(v) ?? 0) + 1));
  return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || valid.indexOf(a) - valid.indexOf(b));
}

/** Style DNA from quiz answers: the top archetype sets the profile, the runner-up adds a modifier. */
export async function analyzeQuizResults(answers: Record<number, string>): Promise<StyleDNA> {
  const ranked = rankArchetypes(Object.keys(answers).sort((a, b) => +a - +b).map(k => answers[+k]));
  const p = ranked[0] ?? 'classic';
  const s = ranked[1] ?? p;
  const P = ARCHETYPES[p], S = ARCHETYPES[s];
  const mixed = s !== p;
  const extra = S.palette.hexCodes.find(h => !P.palette.hexCodes.includes(h));
  return {
    title: `${S.modifier} ${P.noun}`,
    summary: mixed ? `${P.summary} ${cap(an(S.modifier))} ${S.modifier.toLowerCase()} streak ${S.influence}.` : P.summary,
    traits: [...new Set(mixed ? [...P.traits.slice(0, 3), ...S.traits.slice(0, 2)] : P.traits)],
    colorPalette: {
      name: P.palette.name,
      hexCodes: mixed && extra ? [...P.palette.hexCodes.slice(0, 4), extra] : [...P.palette.hexCodes],
    },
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

// ---------------------------------------------------------------- Outfits

interface Context {
  usages: string[];
  noun: string[];
  phrase: string;
  ban: string[];
  only?: string[];
  outer: number;  // chance of adding outerwear
  dress: number;  // chance of a dress-based look (women / unspecified)
  shoes: string;
}
const OCCASIONS: Record<string, Context> = {
  'Casual Hangout': { usages: ['Casual'], noun: ['Weekend Edit', 'Hangout Look', 'Easy Day Look'], phrase: 'a casual hangout',
    ban: ['Tie', 'Saree', 'Blazer', 'Formal Shoes', 'Heels'], outer: 0.3, dress: 0.3, shoes: 'keep it easy for a day on your feet' },
  'Date Night': { usages: ['Party', 'Casual', 'Smart Casual'], noun: ['Date Night Look', 'Dinner Date Look'], phrase: 'date night',
    ban: ['Track Pants', 'Flip Flops', 'Sports Shoes', 'Backpack', 'Cap', 'Sweatshirt', 'Tie', 'Leggings'], outer: 0.3, dress: 0.6, shoes: 'add polish without trying too hard' },
  'Office / Professional': { usages: ['Formal', 'Smart Casual'], noun: ['Office Edit', 'Workday Look', 'Boardroom Look'], phrase: 'the office',
    ban: ['T-Shirt', 'Sweatshirt', 'Track Pants', 'Shorts', 'Leggings', 'Flip Flops', 'Sports Shoes', 'Cap', 'Backpack', 'Jumpsuit', 'Sunglasses', 'Earrings'], outer: 0.5, dress: 0.25, shoes: 'keep it sharp from desk to meeting' },
  'Formal Event': { usages: ['Formal', 'Party', 'Ethnic'], noun: ['Evening Look', 'Occasion Edit'], phrase: 'a formal event',
    ban: ['T-Shirt', 'Sweatshirt', 'Track Pants', 'Shorts', 'Leggings', 'Flip Flops', 'Sports Shoes', 'Casual Shoes', 'Cap', 'Backpack', 'Jeans', 'Sandals'], outer: 0.5, dress: 0.6, shoes: 'finish the line properly' },
  'Creative / Artsy': { usages: ['Casual', 'Smart Casual'], noun: ['Studio Look', 'Gallery Day Look'], phrase: 'a creative day out',
    ban: ['Tie', 'Formal Shoes', 'Track Pants'], outer: 0.35, dress: 0.4, shoes: 'keep you comfortable while you explore' },
  'Workout / Fitness': { usages: ['Sports'], noun: ['Training Kit', 'Gym Fit'], phrase: 'a workout',
    only: ['T-Shirt', 'Sweatshirt', 'Track Pants', 'Shorts', 'Leggings', 'Sports Shoes', 'Cap', 'Watch', 'Backpack'], ban: [], outer: 0, dress: 0, shoes: 'give you grip and support' },
  'Cozy Day In': { usages: ['Casual'], noun: ['Lounge Set', 'Slow Sunday Look'], phrase: 'a cosy day in',
    only: ['T-Shirt', 'Sweatshirt', 'Sweater', 'Top', 'Track Pants', 'Leggings', 'Shorts', 'Flip Flops', 'Sandals', 'Casual Shoes'], ban: [], outer: 0, dress: 0, shoes: 'are the easiest thing to slip on' },
};
const DEFAULT_CONTEXT: Context = { usages: ['Casual', 'Smart Casual'], noun: ['Look', 'Edit'], phrase: 'your day',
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
  const type = TYPES.find(t => n.includes(t.toLowerCase())) ?? DEFAULT_TYPE[item.category];
  const colour = colourInfo(item.color)?.name ?? item.color;
  return { name: item.name, type, category: item.category, colour, image: item.imageUrl, owned: true, usage: TYPE_USAGE[type] ?? 'Casual' };
}
export const pieceFromCatalog = (i: CatalogItem): Piece => ({ name: i.name, type: i.type, category: i.category, colour: i.colour,
  image: `${import.meta.env?.BASE_URL ?? '/'}${i.image}`, owned: false, usage: i.usage, gender: i.gender, season: i.season });

type Slot = { category: Category; optional?: boolean };

function plan(ctx: Context, signals: MoodSignals, gender: UserProfile['gender'], weights: Record<Archetype, number>,
              body: BodyProfile | undefined, rng: Rng): Slot[] {
  const b = body?.bodyType ? BODY[body.bodyType] : undefined;
  const canDress = gender !== 'Male' && !ctx.only;
  const dressChance = ctx.dress + (b?.dress ?? 0) + 0.25 * (weights.glam + weights.bohemian) - 0.25 * (weights.streetwear + weights.minimalist)
    + (signals.types.includes('Dress') ? 0.2 : 0);
  const outerChance = signals.avoid.includes('Jacket') ? 0 : signals.types.includes('Jacket') ? 0.9 : ctx.outer + (b?.outer ?? 0);
  const base: Slot[] = canDress && rng() < dressChance
    ? [{ category: 'Dresses' }, { category: 'Footwear' }]
    : [{ category: 'Tops' }, { category: 'Bottoms' }, { category: 'Footwear' }];
  if (ctx !== OCCASIONS['Cozy Day In']) base.push({ category: 'Accessory', optional: true });
  if (rng() < outerChance) base.push({ category: 'Outerwear', optional: true });
  return base;
}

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
const brandMatch = (p: Piece, brands: string[] = []) => brands.find(b => p.name.toLowerCase().startsWith(`${b.toLowerCase()} `));

export function tasteScore(p: Piece, t: Taste = {}): number {
  let v = 0;
  if (t.colours?.includes(p.colour)) v += TASTE_WEIGHTS.colour;
  if (!p.owned && brandMatch(p, t.brands)) v += TASTE_WEIGHTS.brand;
  if (p.season && t.seasons?.includes(p.season)) v += TASTE_WEIGHTS.season;
  if (t.fit && FIT_TYPES[t.fit]?.includes(p.type)) v += TASTE_WEIGHTS.fit;
  return v;
}

interface ScoreInput {
  ctx: Context; signals: MoodSignals; weights: Record<Archetype, number>; palette: string[]; body?: BodyProfile; rng: Rng; taste?: Taste;
}
function scorePiece(p: Piece, s: ScoreInput): number {
  let v = 0;
  const ui = s.ctx.usages.indexOf(p.usage);
  v += ui === 0 ? 1 : ui > 0 ? 0.6 : 0;
  if (s.signals.usage && p.usage === s.signals.usage) v += 1.2;
  for (const k of ARCHETYPE_KEYS) {
    if (ARCHETYPES[k].colours.includes(p.colour)) v += 0.8 * s.weights[k];
    if (ARCHETYPES[k].types.includes(p.type)) v += 0.6 * s.weights[k];
  }
  if (s.signals.colours.includes(p.colour)) v += 1.2;
  if (s.palette.includes(p.colour)) v += 0.5;
  if (s.signals.types.includes(p.type)) v += 0.8;
  if (s.signals.avoid.includes(p.type)) v -= 3;
  if (s.body?.bodyType) v += BODY[s.body.bodyType].adjust(p);
  if (p.owned) v += 1.5;
  v += tasteScore(p, s.taste);
  return v + s.rng() * 0.6;
}

function allowed(p: Piece, ctx: Context, gender: UserProfile['gender']): boolean {
  if (ctx.only && !ctx.only.includes(p.type)) return false;
  if (ctx.ban.includes(p.type)) return false;
  if (p.gender && gender === 'Male' && p.gender !== 'Men') return false;
  if (p.gender && gender === 'Female' && p.gender !== 'Women') return false;
  return p.category !== 'Unknown';
}

export interface GeneratedOutfit extends Outfit { pieces: Piece[] }

/**
 * Builds one outfit (3-5 pieces) for a mood and occasion. Same fields as before (name, description, items with
 * name/description/purchaseUrl, imagePrompt) plus the pieces, whose photos make the moodboard.
 *
 * 1. Read the mood: archetype weights (sentence embeddings) + keyword rules (weather, colours, occasion words).
 * 2. Plan the slots: top + bottom or a dress, shoes, usually an accessory, sometimes outerwear.
 * 3. Score every allowed garment: occasion fit, archetype colours and types, colours you asked for, your Style DNA
 *    palette, body-type rules, your profile answers (Taste), a bonus for your own wardrobe, and a little randomness.
 * 4. Try the top 5 per slot in every combination and keep the best total, where the colour-pairing rule counts double.
 */
export async function generateOutfitsForMood(
  mood: string, occasion: string, gender: UserProfile['gender'], useWardrobe: boolean, wardrobe: WardrobeItem[],
  styleDNA?: StyleDNA, bodyProfile?: BodyProfile, rng: Rng = Math.random, exclude: ReadonlySet<string> = new Set(), taste: Taste = {},
): Promise<GeneratedOutfit> {
  const signals = readMood(mood);
  const occ = occasion || signals.occasion || '';
  const ctx = OCCASIONS[occ] ?? DEFAULT_CONTEXT;
  const weights = await moodArchetypes(mood);
  const dnaKeys = archetypesOfDNA(styleDNA);
  dnaKeys.forEach((k, i) => { weights[k] += i === 0 ? 0.35 : 0.15; }); // your Style DNA nudges the look
  const liked = (taste.styles ?? []).filter((k): k is Archetype => k in ARCHETYPES);
  liked.forEach(k => { weights[k] += TASTE_WEIGHTS.styles / liked.length; }); // and so do the styles you picked
  const palette = (styleDNA?.colorPalette.hexCodes ?? []).map(h => nearestColour(hexRgb(h)).name);
  const s: ScoreInput = { ctx, signals, weights, palette, body: bodyProfile, rng, taste };
  // The catalogue has a men's and a women's line; one outfit never mixes them. Without a gender, pick one per look.
  if (gender !== 'Male' && gender !== 'Female') gender = rng() < 0.5 ? 'Male' : 'Female';

  // `exclude` holds piece photos already used elsewhere (e.g. the other home look), so they are never picked again.
  const owned = useWardrobe ? wardrobe.map(pieceFromWardrobe).filter(p => p.category !== 'Unknown' && !exclude.has(p.image)) : [];
  const shop = CATALOG.map(pieceFromCatalog).filter(p => !exclude.has(p.image));
  const slots = plan(ctx, signals, gender, weights, bodyProfile, rng);

  const candidates = slots.map(slot => {
    const mine = owned.filter(p => p.category === slot.category && (allowed(p, ctx, gender) || slot.category === 'Accessory'));
    const pool = mine.length ? mine : shop.filter(p => p.category === slot.category && allowed(p, ctx, gender));
    return pool.map(p => ({ p, v: scorePiece(p, s) })).sort((a, b) => b.v - a.v).slice(0, 5);
  });
  const usable = slots.map((slot, i) => ({ slot, c: candidates[i] })).filter(x => x.c.length || !x.slot.optional);
  if (usable.some(x => !x.c.length)) throw new Error("We couldn't put a look together for that. Try a different occasion.");

  // Exhaustive search over the top candidates (at most 5^5 = 3,125 combinations).
  let best: { pieces: Piece[]; total: number } = { pieces: [], total: -Infinity };
  const walk = (i: number, chosen: { p: Piece; v: number }[]) => {
    if (i === usable.length) {
      const pieces = chosen.map(c => c.p);
      let total = chosen.reduce((a, c) => a + c.v, 0) + 2 * outfitColourScore(pieces.map(p => p.colour));
      const top = pieces.find(p => p.category === 'Tops'), bottom = pieces.find(p => p.category === 'Bottoms');
      if (top && bottom && top.colour === bottom.colour && !colourInfo(top.colour)?.neutral) total -= 0.8; // no matching brights
      if (pieces.some(p => p.type === 'Tie') && !pieces.some(p => p.type === 'Shirt')) total -= 3;
      if (useWardrobe && owned.length) total -= 0.6 * Math.max(0, pieces.filter(p => !p.owned).length - 2);
      if (total > best.total) best = { pieces, total };
      return;
    }
    for (const c of usable[i].c) walk(i + 1, [...chosen, c]);
  };
  walk(0, []);
  let pieces = best.pieces;
  if (useWardrobe && owned.length) { // at most two shop pieces in a wardrobe outfit: drop optional shop extras
    const extras = pieces.filter(p => !p.owned && ['Accessory', 'Outerwear'].includes(p.category));
    while (pieces.filter(p => !p.owned).length > 2 && extras.length) { const x = extras.pop(); pieces = pieces.filter(p => p !== x); }
  }
  return writeOutfit(pieces, { mood, occ, ctx, signals, weights, palette, styleDNA, bodyProfile, gender, useWardrobe, owned: owned.length, rng, taste });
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
  mood: string; occ: string; ctx: Context; signals: MoodSignals; weights: Record<Archetype, number>; palette: string[];
  styleDNA?: StyleDNA; bodyProfile?: BodyProfile; gender: UserProfile['gender']; useWardrobe: boolean; owned: number; rng: Rng; taste: Taste;
}

function writeOutfit(pieces: Piece[], w: WriteInput): GeneratedOutfit {
  const order: Category[] = ['Tops', 'Dresses', 'Bottoms', 'Outerwear', 'Footwear', 'Accessory'];
  pieces = [...pieces].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  const ranked = [...ARCHETYPE_KEYS].sort((a, b) => w.weights[b] - w.weights[a]);
  const [a1, a2] = ranked;
  const adjective = w.signals.adjective ?? pick(ARCHETYPES[a1].adjectives, w.rng);
  const name = `${adjective} ${pick(w.ctx.noun, w.rng)}`;

  const items: ClothingItem[] = pieces.map(p => {
    const why = p.owned ? 'Already in your wardrobe.'
      : w.signals.colours.includes(p.colour) && !w.taste.colours?.includes(p.colour) ? `In the ${p.colour.toLowerCase()} you asked for.`
      : w.taste.colours?.includes(p.colour) ? `${p.colour} is one of your colours.`
      : brandMatch(p, w.taste.brands) ? `From ${brandMatch(p, w.taste.brands)}, a brand you like.`
      : w.palette.includes(p.colour) && w.styleDNA ? `Matches your ${w.styleDNA.colorPalette.name} palette.`
      : ARCHETYPES[a1].colours.includes(p.colour) ? `${cap(an(ARCHETYPES[a1].modifier))} ${ARCHETYPES[a1].modifier.toLowerCase()} favourite colour.`
      : colourInfo(p.colour)?.neutral ? 'An easy neutral that goes with everything here.' : `A pop of ${p.colour.toLowerCase()}.`;
    return { name: p.name, description: `This ${label(p)} ${pick(ROLE[p.category], w.rng)}. ${why}`, purchaseUrl: shopUrl(p, w.gender), image: p.image };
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
    parts.push(w.owned === 0 ? 'Your wardrobe is empty, so these pieces come from the shop. Add your clothes to style what you own.'
      : n === pieces.length ? 'Every piece is already in your wardrobe.'
      : `${n} of these ${pieces.length} pieces are already in your wardrobe.`);
  }
  const imagePrompt = `Moodboard of ${pieces.map(label).join(', ')}, on a white background.`;
  return { name, description: parts.join(' '), items, imagePrompt, pieces };
}

function harmony(a: string, b: string): string {
  const A = colourInfo(a), B = colourInfo(b);
  if (!A || !B) return 'work together';
  if (A.neutral && B.neutral) return 'keep the base clean and easy to wear';
  if (A.neutral || B.neutral) return `let the ${(A.neutral ? B : A).name.toLowerCase()} stand out against a neutral`;
  if (A.family === B.family) return 'stay in one colour family for a smooth, tonal look';
  return pairScore(a, b) >= 0.75 ? 'use neighbouring shades that blend naturally' : 'play opposite colours off each other for contrast';
}

// ---------------------------------------------------------------- Fashion Library

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The style closest to a search: exact name or alias first, otherwise sentence-embedding similarity. */
export async function findStyle(query: string): Promise<{ style: StyleEntry; exact: boolean; score: number }> {
  const q = norm(query);
  const exact = STYLES.find(s => norm(s.styleName) === q || s.aliases.some(a => norm(a) === q));
  if (exact) return { style: exact, exact: true, score: 1 };
  const docs = STYLES.map(s => `${s.styleName}. ${s.aliases.join(', ')}. ${s.keyElements.join(', ')}. ${s.description.split(/(?<=[.!?])\s+/)[0]}`);
  const [qv, ...dv] = await embed([query, ...docs]);
  const sims = dv.map(d => cosine(qv, d));
  const i = sims.indexOf(Math.max(...sims));
  // Treat a name contained in the query ("y2k outfits", "boho dress") as a direct hit.
  const contains = STYLES.findIndex(s => [s.styleName, ...s.aliases].some(a => norm(a).length > 2 && ` ${q} `.includes(` ${norm(a)} `)));
  if (contains >= 0) return { style: STYLES[contains], exact: true, score: sims[contains] };
  return { style: STYLES[i], exact: false, score: sims[i] };
}

/** Same fields as before; `closestTo` is set when the search didn't name a style in the library. */
export async function getFashionStyleInfo(query: string, gender: UserProfile['gender'] = '', rng: Rng = Math.random):
  Promise<FashionStyleInfo & { closestTo?: string }> {
  const { style, exact } = await findStyle(query);
  // One look uses one catalogue line. Without a gender, take the line that has more of the style's pieces.
  const covers = (g: 'Men' | 'Women') => style.types.filter(t => CATALOG.some(i => i.type === t && i.gender === g)).length;
  const who = gender === 'Male' ? 'Men' : gender === 'Female' ? 'Women'
    : covers('Men') === covers('Women') ? (rng() < 0.5 ? 'Men' : 'Women') : covers('Men') > covers('Women') ? 'Men' : 'Women';
  const used = new Set<number>();
  const items = style.types.map(type => {
    const pool = CATALOG.filter(i => i.type === type && i.gender === who && !used.has(i.id));
    if (!pool.length) return null;
    const scored = pool.map(i => ({ i, v: (style.colours.includes(i.colour) ? 2 : 0) + (ARCHETYPES[style.archetype].colours.includes(i.colour) ? 0.5 : 0) + rng() }))
      .sort((a, b) => b.v - a.v);
    const it = scored[0].i;
    used.add(it.id);
    const signature = style.colours.includes(it.colour) ? ` in one of the style's signature colours, ${it.colour.toLowerCase()}` : '';
    return { name: it.name, description: `A ${it.type.toLowerCase()}${signature}.`, purchaseUrl: shopUrl(it), image: pieceFromCatalog(it).image };
  }).filter((x): x is NonNullable<typeof x> => !!x);
  return {
    styleName: style.styleName,
    description: style.description,
    keyElements: style.keyElements,
    shoppableLook: { lookName: `${style.styleName} Starter`, items },
    sources: style.source ? [{ uri: style.source.uri, title: `Wikipedia: ${style.source.title}` }] : [],
    ...(exact ? {} : { closestTo: query.trim() }),
  };
}

// ---------------------------------------------------------------- Trend Pulse

interface TrendRow { styleName: string; article: string; recentMonthly: number; earlierMonthly: number; momentum: number }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (ym: string) => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;

/** The 5 trend styles whose Wikipedia readership held up best, weighted by how many people read about them. */
export function rankTrends(rows: TrendRow[]): TrendRow[] {
  return [...rows].sort((a, b) => b.momentum * Math.log10(b.recentMonthly) - a.momentum * Math.log10(a.recentMonthly)).slice(0, 5);
}

export interface TrendCard {
  rank: number; styleName: string; intro: string; keyPieces: string[]; monthlyReaders: number; change: number;
  source: { uri: string; title: string }; image?: string;
}

/** The same ranking as getFashionTrends, as fields for cards, with a catalogue photo of one of the style's key pieces. */
export function getTrendCards(): { cards: TrendCard[]; from: string; to: string; allViews: string } {
  const data = trendsData as { meta: { from: string; to: string }; trends: TrendRow[] };
  const top = rankTrends(data.trends);
  const cards = top.map((t, i) => {
    const s = STYLES.find(x => x.styleName === t.styleName)!;
    const item = s.types.map(ty => CATALOG.find(c => c.type === ty && s.colours.includes(c.colour)) ?? CATALOG.find(c => c.type === ty)).find(Boolean);
    return { rank: i + 1, styleName: s.styleName, intro: s.description.split(/(?<=[.!?])\s+/).slice(0, 2).join(' '),
      keyPieces: s.keyElements.slice(0, 4), monthlyReaders: t.recentMonthly, change: Math.round((t.momentum - 1) * 100),
      source: { uri: s.source!.uri, title: `Wikipedia: ${s.source!.title}` }, image: item ? pieceFromCatalog(item).image : undefined };
  });
  const allViews = `https://pageviews.wmcloud.org/?project=en.wikipedia.org&platform=all-access&agent=user&range=latest-90&pages=${top.map(t => encodeURIComponent(t.article.replace(/ /g, '_'))).join('|')}`;
  return { cards, from: monthName(data.meta.from), to: monthName(data.meta.to), allViews };
}

export async function getFashionTrends(): Promise<TrendResult> {
  const data = trendsData as { meta: { from: string; to: string }; trends: TrendRow[] };
  const top = rankTrends(data.trends);
  const blocks = top.map((t, i) => {
    const s = STYLES.find(x => x.styleName === t.styleName)!;
    const intro = s.description.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
    const change = Math.round((t.momentum - 1) * 100);
    const trend = change >= 0 ? `up ${change}%` : `down ${-change}%`;
    return `**${i + 1}. ${s.styleName}**\n${intro}\nKey pieces: ${s.keyElements.slice(0, 4).join(', ').toLowerCase()}.\n`
      + `About ${t.recentMonthly.toLocaleString('en-IN')} people a month read about it lately (${trend} on earlier in the year).`;
  });
  const text = `Here are the styles holding people's attention right now, ranked from public Wikipedia reading data `
    + `(${monthName(data.meta.from)} to ${monthName(data.meta.to)}).\n\n${blocks.join('\n\n')}`;
  const sources = top.map(t => {
    const s = STYLES.find(x => x.styleName === t.styleName)!;
    return { uri: s.source!.uri, title: `Wikipedia: ${s.source!.title}` };
  });
  sources.push({ uri: `https://pageviews.wmcloud.org/?project=en.wikipedia.org&platform=all-access&agent=user&range=latest-90&pages=${top.map(t => encodeURIComponent(t.article.replace(/ /g, '_'))).join('|')}`,
    title: 'Wikimedia page views for these styles' });
  return { text, sources };
}
