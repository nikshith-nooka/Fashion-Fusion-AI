// Onboarding choices and the bridge from a profile's answers to the style engine.
// Answers reach the engine two ways: as mood text and an occasion (what a person could type in the Stylist),
// and as a Taste: small score nudges for favourite colours, styles, brands, climate seasons and fit.
import { ARCHETYPES, ARCHETYPE_KEYS, type Archetype } from '../data/archetypes';
import { CATALOG, generateOutfitsForMood, pieceFromCatalog, type CatalogItem, type GeneratedOutfit, type Rng, type Taste } from './styleEngine';
import { hexOf } from './colour';
import type { BodyProfile, FashionCategory, Preferences, StyleDNA, UserProfile, WardrobeItem } from '../types';

export const STYLE_CHOICES: { id: Archetype; label: string; blurb: string }[] = [
  { id: 'minimalist', label: 'Minimal', blurb: 'Clean lines, few colours' },
  { id: 'classic', label: 'Classic', blurb: 'Tailored and timeless' },
  { id: 'streetwear', label: 'Streetwear', blurb: 'Sneakers, hoodies, city' },
  { id: 'bohemian', label: 'Boho', blurb: 'Earthy, flowing, relaxed' },
  { id: 'glam', label: 'Glam', blurb: 'Evening shine, bold pieces' },
  { id: 'vintage', label: 'Vintage', blurb: 'Retro shapes, warm tones' },
  { id: 'eclectic', label: 'Eclectic', blurb: 'Bright, mixed, playful' },
];

export const COLOUR_CHOICES = ['Black', 'White', 'Grey', 'Navy Blue', 'Blue', 'Beige', 'Cream', 'Brown', 'Olive', 'Green', 'Teal',
  'Mustard', 'Rust', 'Red', 'Maroon', 'Pink', 'Lavender', 'Purple'].map(name => ({ name, hex: hexOf(name) }));

/** Occasion ids map onto the Stylist's occasions; `mood` adds words the engine reads (festive -> ethnic wear). */
export const OCCASION_CHOICES: { id: string; label: string; occasion: string; mood?: string }[] = [
  { id: 'casual', label: 'Everyday and weekends', occasion: 'Casual Hangout' },
  { id: 'work', label: 'Work', occasion: 'Office / Professional' },
  { id: 'date', label: 'Dates and dinners', occasion: 'Date Night' },
  { id: 'formal', label: 'Formal events', occasion: 'Formal Event' },
  { id: 'festive', label: 'Festivals and weddings', occasion: 'Formal Event', mood: 'festive' },
  { id: 'creative', label: 'Gallery and creative days', occasion: 'Creative / Artsy' },
  { id: 'gym', label: 'Gym and sport', occasion: 'Workout / Fitness' },
  { id: 'home', label: 'Days at home', occasion: 'Cozy Day In' },
];

/** `seasons` are the catalogue seasons that suit the climate; rain has no season of its own, its mood word does the work. */
export const CLIMATE_CHOICES: { id: string; label: string; mood: string; seasons: string[] }[] = [
  { id: 'hot', label: 'Hot and humid', mood: 'summer', seasons: ['Summer'] },
  { id: 'mild', label: 'Mild most of the year', mood: '', seasons: ['Spring', 'Fall'] },
  { id: 'rainy', label: 'Long rainy season', mood: 'rainy', seasons: [] },
  { id: 'cold', label: 'Cold winters', mood: 'winter', seasons: ['Winter', 'Fall'] },
];

export const AGE_RANGES = ['Under 18', '18–24', '25–34', '35–44', '45–54', '55–64', '65+'];
export const REGIONS = ['India', 'United States', 'United Kingdom', 'Canada', 'Australia', 'United Arab Emirates', 'Singapore',
  'Germany', 'France', 'Netherlands', 'Ireland', 'South Africa', 'Nigeria', 'Kenya', 'Brazil', 'Mexico', 'Japan', 'South Korea',
  'Malaysia', 'Indonesia', 'Philippines', 'Sri Lanka', 'Bangladesh', 'Pakistan', 'Nepal', 'New Zealand', 'Somewhere else'];
export const TOP_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
export const BOTTOM_SIZES = ['24', '26', '28', '30', '32', '34', '36', '38', '40', '42', '44'];
export const SHOE_SIZES = ['UK 3', 'UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11', 'UK 12'];
export const FITS: Preferences['fit'][] = ['Slim', 'Regular', 'Relaxed'];
export const BUDGETS = ['Budget-friendly', 'Mid-range', 'Premium', 'Luxury'];

// Brand names as they start the catalogue's product names (several are more than one word).
const BRAND_NAMES = ['Nike', 'Fabindia', 'Puma', 'ADIDAS', 'Scullers', 'French Connection', 'Jealous 21', 'Indigo Nation', 'Arrow',
  'Reid & Taylor', 'Van Heusen', 'Clarks', 'Wrangler', 'Peter England', 'Carlton London', 'Franco Leone', 'Mother Earth', 'Catwalk',
  'Rocia', 'Avirate', 'Locomotive', 'Lee', 'Speedo', 'Allen Solly', 'Femella', 'Royal Diadem', 'Hush Puppies', 'Forever New',
  'John Players', 'Park Avenue', 'Converse', 'Timberland', 'Fila', 'Titan'];

const brandOf = (i: CatalogItem) => BRAND_NAMES.find(b => i.name.toLowerCase().startsWith(`${b.toLowerCase()} `));
const lineOf = (c: FashionCategory) => (c === 'menswear' ? 'Men' : c === 'womenswear' ? 'Women' : undefined);
const label = (b: string) => (b === 'ADIDAS' ? 'Adidas' : b);

/** Brands that have pieces in the catalogue for this collection, most pieces first. */
export function brandsInCatalog(category: FashionCategory = ''): { name: string; count: number }[] {
  const line = lineOf(category);
  return BRAND_NAMES.map(b => ({ name: label(b), count: CATALOG.filter(i => brandOf(i) === b && (!line || i.gender === line)).length }))
    .filter(b => b.count > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Catalogue pieces from the brands you picked, in your collection. */
export function brandPicks(prefs: Preferences, n = 6): CatalogItem[] {
  const line = lineOf(prefs.category);
  const want = new Set(prefs.brands.map(b => b.toLowerCase()));
  return CATALOG.filter(i => { const b = brandOf(i); return b && want.has(label(b).toLowerCase()) && (!line || i.gender === line); }).slice(0, n);
}

/** A catalogue photo that shows each style, from your collection when one is chosen. */
export function styleImage(style: Archetype, category: FashionCategory = ''): string {
  const a = ARCHETYPES[style];
  const line = lineOf(category);
  const pool = CATALOG.filter(i => !line || i.gender === line);
  const hit = a.types.flatMap(t => pool.filter(i => i.type === t && a.colours.includes(i.colour)))[0]
    ?? pool.find(i => a.types.includes(i.type)) ?? pool[0];
  return pieceFromCatalog(hit).image;
}

/** The mood text the engine reads for these answers: styles (matched to archetypes), colours and climate words. */
export function moodFromPreferences(p: Preferences): string {
  const styles = p.styles.filter((s): s is Archetype => (ARCHETYPE_KEYS as string[]).includes(s)).slice(0, 2);
  const colours = p.colours.slice(0, 2).map(c => c.toLowerCase());
  const climate = p.climate.length === 1 ? CLIMATE_CHOICES.find(c => c.id === p.climate[0])?.mood : '';
  return [styles.length ? `${styles.join(' and ')} style` : '', colours.length ? `in ${colours.join(' and ')}` : '',
    climate ? `for ${climate}` : ''].filter(Boolean).join(' ');
}

/**
 * The answers the engine scores on every look. Age range, region, sizes, height and budget are not here:
 * the catalogue has no prices, sizes or lengths, and region is kept for when a real shop is connected.
 */
export function tasteFromPreferences(p: Preferences): Taste {
  return { colours: p.colours, styles: p.styles, brands: p.brands, fit: p.fit,
    seasons: [...new Set(p.climate.flatMap(id => CLIMATE_CHOICES.find(c => c.id === id)?.seasons ?? []))] };
}

/** Two requests for the home screen: your first two occasions, or everyday plus a dressier one. */
export function homeRequests(p: Preferences): { mood: string; occasion: string; label: string }[] {
  const base = moodFromPreferences(p);
  const chosen = p.occasions.map(id => OCCASION_CHOICES.find(o => o.id === id)).filter((o): o is (typeof OCCASION_CHOICES)[number] => !!o);
  const picks = [...chosen, ...OCCASION_CHOICES.filter(o => o.id === 'casual' || o.id === 'date')]
    .filter((o, i, a) => a.findIndex(x => x.id === o.id) === i).slice(0, 2);
  return picks.map(o => ({ mood: [o.mood, base].filter(Boolean).join(' '), occasion: o.occasion, label: o.label }));
}

/**
 * The home screen's looks, built one after another: each look excludes every piece the earlier looks used,
 * so no two home looks share a garment.
 */
export async function buildHomeLooks(
  p: Preferences, gender: UserProfile['gender'], wardrobe: WardrobeItem[], styleDNA?: StyleDNA, bodyProfile?: BodyProfile, rng?: Rng,
): Promise<(GeneratedOutfit & { label: string; occasion: string; mood: string })[]> {
  const used = new Set<string>();
  const looks = [];
  for (const r of homeRequests(p)) {
    const look = await generateOutfitsForMood(r.mood, r.occasion, gender, wardrobe.length > 0, wardrobe, styleDNA, bodyProfile, rng, used,
      tasteFromPreferences(p));
    look.pieces.forEach(x => used.add(x.image));
    looks.push({ ...withoutMoodQuote(look, r.mood), label: r.label, occasion: r.occasion, mood: r.mood });
  }
  return looks;
}

/** How many onboarding answers are filled in, for the "finish your profile" prompt. */
export function answeredCount(p: Preferences): { done: number; total: number } {
  const checks = [p.category, p.ageRange || p.region, p.styles.length, p.colours.length, p.sizes.top || p.sizes.bottom || p.sizes.shoe || p.fit,
    p.budget || p.brands.length, p.occasions.length || p.climate.length];
  return { done: checks.filter(Boolean).length, total: checks.length };
}

/** Looks built from profile answers shouldn't quote the generated mood text back ("built around ..."). */
export function withoutMoodQuote<T extends { description: string }>(look: T, mood: string): T {
  return mood ? { ...look, description: look.description.replace(`, built around "${mood.trim()}"`, '') } : look;
}
