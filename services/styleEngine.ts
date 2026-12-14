// Style DNA quiz, Fashion Library and Trend Pulse, computed on the device from the app's own data.
// Outfits live in outfits.ts; they are re-exported here so every screen keeps importing from one place.
// Every function returns the same shape the app's screens already use. The rules are documented in README.md.
import stylesData from '../data/styles.json';
import trendsData from '../data/trends.json';
import { ARCHETYPES, ARCHETYPE_KEYS, type Archetype } from '../data/archetypes';
import { QUIZ_BANK } from '../data/quiz';
import { cosine, embed } from './textModel';
import { CATALOG, pieceFromCatalog, shopUrl, type Rng } from './outfits';
import type { FashionStyleInfo, QuizQuestion, StyleDNA, TrendResult, UserProfile } from '../types';

export {
  alternatives, archetypesOfDNA, CATALOG, contextOf, DEFAULT_CONTEXT, describeLook, DISCOVER_CATEGORIES, generateOutfitsForMood, moodArchetypes,
  OCCASIONS, pieceFromCatalog, pieceFromWardrobe, piecesFromItems, rankOutfits, readMood, ruleViolations, seeded, shopUrl, STYLE_LABEL,
  swapPiece, tasteScore, TASTE_WEIGHTS,
} from './outfits';
export type {
  CatalogItem, Context, GeneratedOutfit, Line, MoodSignals, OutfitFilters, OutfitRequest, OutfitScores, Piece, RankedOutfit, RankOptions, Rng, Taste,
} from './outfits';

export interface StyleEntry {
  styleName: string; aliases: string[]; archetype: Archetype; keyElements: string[]; types: string[];
  colours: string[]; trend: boolean; description: string; source: { title: string; uri: string; revid: number } | null;
}

export const STYLES = (stylesData as { styles: StyleEntry[] }).styles;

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
