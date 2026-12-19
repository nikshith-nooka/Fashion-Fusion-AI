// FusionBot: answers style questions on the device, grounded in the app's own data.
//   1. Outfit requests ("what should I wear to ...") -> the stylist ranks looks, from your wardrobe if you have one.
//   2. "What goes with these trousers?" -> looks built around that piece (yours if you own one, else a catalogue one).
//   3. "Five combinations from my wardrobe" -> ranked looks made only of your ready-to-wear pieces.
//   4. "A minimal wardrobe" -> the pieces that keep coming back in the engine's Minimalist looks.
//   5. Questions about your wardrobe or Style DNA -> answered from your profile.
//   6. "What is <style>?" -> the Fashion Library entry.
//   7. Anything else -> the closest written style note (data/knowledge.ts), found with sentence embeddings.
// When the optional local chat model is installed (npm run fetch-chat-model), step 7 is phrased by that model
// from the closest notes; without it the note is used as written.
// With a server account and cloud AI configured on the server, Gemini phrases step 7 and describes the look in step 1, from
// exactly what the engine found (services/cloudAI.ts); if it is missing or fails, the answer comes from the device as above.
import { NOTES } from '../data/knowledge';
import { cosine, embed } from './textModel';
import { CATALOG, findStyle, pieceFromCatalog, pieceFromWardrobe, rankOutfits, readMood, type OutfitRequest, type Piece, type RankedOutfit } from './styleEngine';
import { OCCASION_CHOICES, tasteFromPreferences } from './personalise';
import { cloudChat, cloudDescribe } from './cloudAI';
import type { ChatMessage, UserProfile, WardrobeItem } from '../types';

export interface ChatSession { history: ChatMessage[]; profile: UserProfile }

export function startChat(profile: UserProfile): ChatSession {
  return { history: [], profile };
}

const OPENERS = ['Okay, style check:', 'Honest answer?', "Here's the deal:", 'Love this question.', 'Fashion verdict:', 'Real talk:'];
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
export const NOTE_THRESHOLD = 0.45; // below this cosine similarity the bot says it doesn't know

export type Intent = 'outfit' | 'match' | 'combos' | 'capsule' | 'wardrobe' | 'dna' | 'style' | 'greeting' | 'note';

// Garment words people type, mapped to catalogue types. Longer phrases first so "t-shirt" wins over "shirt".
const TYPE_WORDS: [RegExp, string][] = [
  [/\bt-?shirts?\b|\btees?\b/, 'T-Shirt'], [/\bsweatshirts?\b|\bhoodies?\b/, 'Sweatshirt'], [/\bshirts?\b/, 'Shirt'],
  [/\btrousers?\b|\bpants\b|\bchinos?\b|\bslacks\b/, 'Trousers'], [/\bjeans\b|\bdenims?\b/, 'Jeans'], [/\bshorts\b/, 'Shorts'],
  [/\bskirts?\b/, 'Skirt'], [/\bdress(es)?\b/, 'Dress'], [/\bkurtas?\b/, 'Kurta'], [/\bsarees?\b|\bsaris?\b/, 'Saree'],
  [/\bblazers?\b/, 'Blazer'], [/\bjackets?\b/, 'Jacket'], [/\bsweaters?\b|\bjumpers?\b/, 'Sweater'], [/\btops?\b/, 'Top'],
  [/\bheels\b/, 'Heels'], [/\bsneakers\b|\btrainers\b/, 'Casual Shoes'], [/\bleggings\b/, 'Leggings'],
];
const COUNT_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** The garment type a message talks about, if any. */
export function garmentIn(message: string): string | undefined {
  const m = message.toLowerCase();
  return TYPE_WORDS.find(([re]) => re.test(m))?.[1];
}

export function intentOf(message: string): Intent {
  const m = message.toLowerCase();
  if (/^\s*(hi|hey|hello|yo|hola|namaste|sup)\b/.test(m) && m.length < 25) return 'greeting';
  if (/\b(combinations?|combos?|outfits|looks)\b.*\b(from|with|using|out of) (my|what i)\b|\bfrom my (wardrobe|closet|clothes)\b/.test(m)) return 'combos';
  if (/\b(minimal(ist)?|capsule|basic|essential)\b.*\bwardrobe\b|\bwardrobe (essentials|basics|staples)\b/.test(m)) return 'capsule';
  if (/\b(my|in my) (wardrobe|closet)\b|what (do|clothes do) i (own|have)/.test(m) && !/\bwear\b/.test(m)) return 'wardrobe';
  if (/\b(my )?style dna\b|\bmy style\b|\bwhat('s| is) my (style|aesthetic)\b/.test(m)) return 'dna';
  if (/\b(match|pair|goes? with|go with|wear with|style|team)\b/.test(m) && garmentIn(m) && !/\bwhat is\b/.test(m)) return 'match';
  if (/\b(what (should|can|do) i wear|what to wear|outfit (for|idea)|style me|dress me|suggest (an )?outfit|put together|what goes with my|wear today|wear to)\b/.test(m)) return 'outfit';
  if (/\b(what is|what's|whats|tell me about|explain|define)\b.*\b(style|aesthetic|core|fashion|look)\b|\b(what is|what's) (a |an )?[a-z-]+core\b/.test(m)) return 'style';
  return 'note';
}

/** The best-matching notes for a question, with similarity scores. */
export async function retrieve(question: string, k = 3): Promise<{ note: (typeof NOTES)[number]; score: number }[]> {
  const [q, ...docs] = await embed([question, ...NOTES.map(n => n.q)]);
  return docs.map((d, i) => ({ note: NOTES[i], score: cosine(q, d) })).sort((a, b) => b.score - a.score).slice(0, k);
}

/** The request every answer starts from: your collection, wardrobe, Style DNA, body shape and profile answers. */
export function baseRequest(p: UserProfile): OutfitRequest {
  return { gender: p.gender, wardrobe: p.wardrobe, useWardrobe: p.wardrobe.some(w => w.available !== false), styleDNA: p.styleDNA ?? undefined,
    bodyProfile: p.bodyProfile, taste: p.preferences ? tasteFromPreferences(p.preferences) : {} };
}

/** The occasion a chat message implies. College and campus days read as casual; otherwise the mood words decide. */
function occasionOf(message: string, p: UserProfile): string {
  const m = message.toLowerCase();
  if (/\b(college|campus|class|uni|university|school)\b/.test(m)) return /\b(fest|event|party|farewell|function)\b/.test(m) ? 'Date Night' : 'Casual Hangout';
  if (/\b(travel|flight|airport|trip|road trip)\b/.test(m)) return 'Casual Hangout';
  if (/\btoday\b/.test(m) && !readMood(m).occasion) return OCCASION_CHOICES.find(o => o.id === p.preferences?.occasions[0])?.occasion ?? '';
  return '';
}

const bullets = (look: RankedOutfit) => look.items.map(i => `• ${i.name}`).join('\n');
const lineOf = (p: UserProfile) => (p.gender === 'Male' ? 'Men' : p.gender === 'Female' ? 'Women' : undefined);

/** The piece a "what goes with ..." message is about: one you own first, else the closest catalogue piece. */
export function pieceForMatch(message: string, p: UserProfile): { piece: Piece; owned: boolean } | null {
  const type = garmentIn(message);
  if (!type) return null;
  const colour = readMood(message).colours[0];
  const mine = p.wardrobe.filter(w => w.available !== false).map(w => ({ w, piece: pieceFromWardrobe(w) }))
    .filter(x => x.piece.type === type && (!colour || x.piece.colour === colour));
  if (mine.length) return { piece: mine[0].piece, owned: true };
  const line = lineOf(p);
  const shop = CATALOG.filter(i => i.type === type && (!line || i.gender === line));
  const item = shop.find(i => !colour || i.colour === colour) ?? shop[0];
  return item ? { piece: pieceFromCatalog(item), owned: false } : null;
}

/** Where an answer came from, shown under it (FusionBot) and explained on /about. */
export type AnswerSource = 'rules' | 'library' | 'notes' | 'notes-model' | 'notes-cloud' | 'rules-cloud' | 'classifier';
export const SOURCE_LABEL: Record<AnswerSource, string> = {
  rules: 'Written rules over the catalogue and your profile',
  library: 'Style library (Wikipedia)',
  notes: 'Written style notes, found by a sentence model',
  'notes-model': 'Written style notes, phrased by an on-device language model',
  'notes-cloud': 'Written style notes, phrased by cloud AI (Gemini)',
  'rules-cloud': 'Written rules; the description is by cloud AI (Gemini)',
  classifier: 'Photo read by the classifier trained here; looks from written rules',
};

/** `source` defaults to 'rules': the intent rules and the stylist engine answer everything that names no other source. */
export interface Reply { text: string | AsyncIterable<string>; looks?: RankedOutfit[]; source?: AnswerSource }

async function answer(session: ChatSession, message: string): Promise<Reply> {
  const p = session.profile;
  const req = baseRequest(p);
  switch (intentOf(message)) {
    case 'greeting':
      return { text: `Hey ${p.username}! Ask me what to wear somewhere, what goes with a piece you own, or for a few combinations from your wardrobe.` };
    case 'wardrobe': {
      if (!p.wardrobe.length) return { text: 'Your wardrobe is empty right now. Add a few pieces in Wardrobe and I can style what you own.' };
      const counts = new Map<string, number>();
      p.wardrobe.forEach(i => counts.set(i.category, (counts.get(i.category) ?? 0) + 1));
      const list = [...counts].map(([c, n]) => `${n} ${c.toLowerCase()}`).join(', ');
      return { text: `You have ${p.wardrobe.length} item${p.wardrobe.length > 1 ? 's' : ''}: ${list}. Ask me for an outfit and I'll build it from these first.` };
    }
    case 'dna':
      return { text: p.styleDNA
        ? `Your Style DNA is ${p.styleDNA.title}. ${p.styleDNA.summary} Your key traits: ${p.styleDNA.traits.join(', ').toLowerCase()}.`
        : "You haven't taken the Style DNA quiz yet. It's five quick questions, and after that I can tailor everything to you." };
    case 'combos': {
      const ready = p.wardrobe.filter(w => w.available !== false);
      if (!ready.length) return { text: p.wardrobe.length ? 'None of your pieces is marked ready to wear right now, so I have nothing of yours to combine. Mark a few as ready in Wardrobe.' : 'Your wardrobe is empty, so there is nothing of yours to combine yet. Add a few pieces in Wardrobe, at least a top, a bottom and a pair of shoes.' };
      const m = message.toLowerCase();
      const n = Math.min(8, Number(/\b(\d+)\b/.exec(m)?.[1]) || COUNT_WORDS[Object.keys(COUNT_WORDS).find(w => new RegExp(`\\b${w}\\b`).test(m)) ?? ''] || 5);
      const looks = await rankOutfits({ ...req, mood: message, occasion: occasionOf(message, p), useWardrobe: true, wardrobeOnly: true }, { n, seed: 1 });
      if (!looks.length) return { text: "I couldn't make a complete outfit from only your ready-to-wear pieces. A look needs a top and a bottom (or a dress) plus shoes. What's missing in Wardrobe shows which piece would help most." };
      return { text: `${looks.length === n ? `${n}` : `Only ${looks.length}`} combination${looks.length === 1 ? '' : 's'} from your own pieces, best first:\n${looks.map((l, i) => `${i + 1}. ${l.name}: ${l.items.map(x => x.name).join(', ')}`).join('\n')}`, looks };
    }
    case 'capsule': {
      const looks = await rankOutfits({ ...req, useWardrobe: false, category: 'minimalist' }, { n: 12, seed: 1 });
      const count = new Map<string, number>();
      looks.forEach(l => l.pieces.forEach(x => { const k = `${x.colour} ${x.type.toLowerCase()}`; count.set(k, (count.get(k) ?? 0) + 1); }));
      const core = [...count].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `• ${k} (in ${n} of ${looks.length} looks)`);
      return { text: `A minimal wardrobe is a few neutral pieces that all work together. These keep coming back in the ${looks.length} Minimalist looks I built from the catalogue:\n${core.join('\n')}\nHere are three of those looks.`, looks: looks.slice(0, 3) };
    }
    case 'match': {
      const found = pieceForMatch(message, p);
      if (found) {
        const looks = await rankOutfits({ ...req, mood: message, anchor: found.piece, useWardrobe: found.owned || req.useWardrobe }, { n: 3, seed: 1 });
        if (looks.length) return { text: `${found.owned ? `Your ${found.piece.name.toLowerCase()}` : `A ${found.piece.colour.toLowerCase()} ${found.piece.type.toLowerCase()} like this one`} works in these looks:\n${bullets(looks[0])}\n${looks[0].why[0] ?? ''}`.trim(), looks };
        return { text: `I couldn't build a complete look around a ${found.piece.type.toLowerCase()} with the rules I follow. Try naming the occasion too.` };
      }
      break;
    }
    case 'outfit': {
      const looks = await rankOutfits({ ...req, mood: message, occasion: occasionOf(message, p) }, { n: 3, seed: Date.now() % 1000 });
      if (!looks.length) return { text: "I couldn't put a look together for that. Try naming the occasion, like office, date night or a wedding." };
      const cloud = await cloudDescribe({ name: looks[0].name, items: looks[0].items.map(i => ({ name: i.name, description: i.description.slice(0, 1000) })) }, message);
      return { text: `${pick(OPENERS)} try the "${looks[0].name}".\n${bullets(looks[0])}\n${cloud ?? looks[0].description}`, looks, source: cloud ? 'rules-cloud' : 'rules' };
    }
    case 'style': {
      const { style, exact } = await findStyle(message.replace(/\b(what is|what's|whats|tell me about|explain|define|the|style|aesthetic|fashion|look)\b|\?/gi, ' '));
      if (exact) {
        const intro = style.description.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
        return { text: `${intro} Key pieces: ${style.keyElements.slice(0, 4).join(', ').toLowerCase()}. Search "${style.styleName}" in the Fashion Library for a full look.`, source: 'library' };
      }
      break;
    }
  }
  const hits = await retrieve(message);
  if (hits[0].score < NOTE_THRESHOLD) {
    return { text: "I'm not sure about that one. I'm best at outfits, colour pairings, dress codes, fit and caring for clothes. Try something like \"What goes with olive trousers?\"" };
  }
  const { chatModelAvailable, generate } = await import('./localChatModel');
  const plain = `${pick(OPENERS)} ${hits[0].note.a}`;
  const notes = hits.filter(h => h.score >= NOTE_THRESHOLD).map(h => h.note.a);
  const cloud = await cloudChat(message, { answer: plain, notes }, { username: p.username, ...(p.styleDNA ? { styleDNA: p.styleDNA.title } : {}) });
  if (cloud) return { text: cloud, source: 'notes-cloud' };
  if (await chatModelAvailable()) return { text: withFallback(generate(session, message, notes), plain), source: 'notes-model' };
  return { text: plain, source: 'notes' };
}

/** Looks built around a piece read from a photo (the wardrobe reader), before or after it is added to the wardrobe. */
export async function looksForPhoto(session: ChatSession, item: WardrobeItem): Promise<{ text: string; looks: RankedOutfit[]; source: AnswerSource }> {
  const piece = { ...pieceFromWardrobe(item), owned: true };
  const looks = await rankOutfits({ ...baseRequest(session.profile), anchor: piece, useWardrobe: true }, { n: 3, seed: 1 });
  const what = `${item.color.toLowerCase()} ${(item.type ?? item.category).toLowerCase()}`;
  return looks.length
    ? { text: `That looks like a ${what}. Here is how I'd wear it.`, looks, source: 'classifier' }
    : { text: `That looks like a ${what}, but I couldn't build a complete look around it. If I read it wrong, add it in Wardrobe and correct the type.`, looks, source: 'classifier' };
}

/** If the chat model fails before its first word (e.g. it cannot load on this device), answer with the note itself. */
async function* withFallback(gen: AsyncGenerator<string>, fallback: string): AsyncGenerator<string> {
  let started = false;
  try {
    for await (const t of gen) { started = true; yield t; }
  } catch (e) {
    if (started) throw e;
    yield fallback;
  }
}

/** Streams the reply as { text } chunks; the first chunk also carries the answer's source and its looks, when there are any. */
export async function* sendMessageStream(session: ChatSession, message: string): AsyncGenerator<{ text: string; looks?: RankedOutfit[]; source?: AnswerSource }> {
  const reply = await answer(session, message);
  let full = '';
  let first = true;
  const extra = () => (first ? { source: reply.source ?? 'rules', ...(reply.looks ? { looks: reply.looks } : {}) } : {});
  if (typeof reply.text === 'string') {
    full = reply.text;
    for (const word of reply.text.split(/(?<=\s)/)) { yield { text: word, ...extra() }; first = false; } // word by word, so it reads like a reply
  } else {
    for await (const t of reply.text) { full += t; yield { text: t, ...extra() }; first = false; }
  }
  session.history.push({ id: `${Date.now()}u`, role: 'user', content: message }, { id: `${Date.now()}m`, role: 'model', content: full });
}
