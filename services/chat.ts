// FusionBot: answers style questions on the device, grounded in the app's own data.
//   1. Outfit requests ("what should I wear to ...") -> the stylist builds a look, from your wardrobe if you have one.
//   2. Questions about your wardrobe or Style DNA -> answered from your profile.
//   3. "What is <style>?" -> the Fashion Library entry.
//   4. Anything else -> the closest written style note (data/knowledge.ts), found with sentence embeddings.
// When the optional local chat model is installed (npm run fetch-chat-model), step 4 is phrased by that model
// from the closest notes; without it the note is used as written.
// With a server account and cloud AI configured on the server, Gemini phrases step 4 and describes the look in step 1, from
// exactly what the engine found (services/cloudAI.ts); if it is missing or fails, the answer comes from the device as above.
import { NOTES } from '../data/knowledge';
import { cosine, embed } from './textModel';
import { findStyle, generateOutfitsForMood } from './styleEngine';
import { tasteFromPreferences } from './personalise';
import { cloudChat, cloudDescribe } from './cloudAI';
import type { ChatMessage, UserProfile } from '../types';

export interface ChatSession { history: ChatMessage[]; profile: UserProfile }

export function startChat(profile: UserProfile): ChatSession {
  return { history: [], profile };
}

const OPENERS = ['Okay, style check:', 'Honest answer?', "Here's the deal:", 'Love this question.', 'Fashion verdict:', 'Real talk:'];
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
export const NOTE_THRESHOLD = 0.45; // below this cosine similarity the bot says it doesn't know

export type Intent = 'outfit' | 'wardrobe' | 'dna' | 'style' | 'greeting' | 'note';

export function intentOf(message: string): Intent {
  const m = message.toLowerCase();
  if (/^\s*(hi|hey|hello|yo|hola|namaste|sup)\b/.test(m) && m.length < 25) return 'greeting';
  if (/\b(my|in my) (wardrobe|closet)\b|what (do|clothes do) i (own|have)/.test(m) && !/\bwear\b/.test(m)) return 'wardrobe';
  if (/\b(my )?style dna\b|\bmy style\b|\bwhat('s| is) my (style|aesthetic)\b/.test(m)) return 'dna';
  if (/\b(what (should|can|do) i wear|what to wear|outfit (for|idea)|style me|dress me|suggest (an )?outfit|put together|what goes with my)\b/.test(m)) return 'outfit';
  if (/\b(what is|what's|whats|tell me about|explain|define)\b.*\b(style|aesthetic|core|fashion|look)\b|\b(what is|what's) (a |an )?[a-z-]+core\b/.test(m)) return 'style';
  return 'note';
}

/** The best-matching notes for a question, with similarity scores. */
export async function retrieve(question: string, k = 3): Promise<{ note: (typeof NOTES)[number]; score: number }[]> {
  const [q, ...docs] = await embed([question, ...NOTES.map(n => n.q)]);
  return docs.map((d, i) => ({ note: NOTES[i], score: cosine(q, d) })).sort((a, b) => b.score - a.score).slice(0, k);
}

async function answer(session: ChatSession, message: string): Promise<string | AsyncIterable<string>> {
  const p = session.profile;
  switch (intentOf(message)) {
    case 'greeting':
      return `Hey ${p.username}! Ask me what to wear somewhere, whether two colours work, or how something should fit.`;
    case 'wardrobe': {
      if (!p.wardrobe.length) return 'Your wardrobe is empty right now. Add a few pieces in Wardrobe and I can style what you own.';
      const counts = new Map<string, number>();
      p.wardrobe.forEach(i => counts.set(i.category, (counts.get(i.category) ?? 0) + 1));
      const list = [...counts].map(([c, n]) => `${n} ${c.toLowerCase()}`).join(', ');
      return `You have ${p.wardrobe.length} item${p.wardrobe.length > 1 ? 's' : ''}: ${list}. Ask me for an outfit and I'll build it from these first.`;
    }
    case 'dna':
      return p.styleDNA
        ? `Your Style DNA is ${p.styleDNA.title}. ${p.styleDNA.summary} Your key traits: ${p.styleDNA.traits.join(', ').toLowerCase()}.`
        : "You haven't taken the Style DNA quiz yet. It's five quick questions, and after that I can tailor everything to you.";
    case 'outfit': {
      const o = await generateOutfitsForMood(message, '', p.gender, p.wardrobe.length > 0, p.wardrobe, p.styleDNA ?? undefined, p.bodyProfile,
        undefined, undefined, p.preferences ? tasteFromPreferences(p.preferences) : {});
      const list = o.items.map(i => `• ${i.name}`).join('\n');
      const description = await cloudDescribe({ name: o.name, items: o.items.map(i => ({ name: i.name, description: i.description.slice(0, 1000) })) }, message) ?? o.description;
      return `${pick(OPENERS)} try the "${o.name}".\n${list}\n${description}`;
    }
    case 'style': {
      const { style, exact } = await findStyle(message.replace(/\b(what is|what's|whats|tell me about|explain|define|the|style|aesthetic|fashion|look)\b|\?/gi, ' '));
      if (exact) {
        const intro = style.description.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
        return `${intro} Key pieces: ${style.keyElements.slice(0, 4).join(', ').toLowerCase()}. Search "${style.styleName}" in the Fashion Library for a full look.`;
      }
      break;
    }
  }
  const hits = await retrieve(message);
  if (hits[0].score < NOTE_THRESHOLD) {
    return "I'm not sure about that one. I'm best at outfits, colour pairings, dress codes, fit and caring for clothes. Try something like \"What goes with olive trousers?\"";
  }
  const { chatModelAvailable, generate } = await import('./localChatModel');
  const plain = `${pick(OPENERS)} ${hits[0].note.a}`;
  const notes = hits.filter(h => h.score >= NOTE_THRESHOLD).map(h => h.note.a);
  const cloud = await cloudChat(message, { answer: plain, notes }, { username: p.username, ...(p.styleDNA ? { styleDNA: p.styleDNA.title } : {}) });
  if (cloud) return cloud;
  if (await chatModelAvailable()) return withFallback(generate(session, message, hits.filter(h => h.score >= NOTE_THRESHOLD).map(h => h.note.a)), plain);
  return plain;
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

/** Streams the reply as { text } chunks, like the chat stream the screen already reads. */
export async function* sendMessageStream(session: ChatSession, message: string): AsyncGenerator<{ text: string }> {
  const reply = await answer(session, message);
  let full = '';
  if (typeof reply === 'string') {
    full = reply;
    for (const word of reply.split(/(?<=\s)/)) yield { text: word }; // word by word, so it reads like a reply
  } else {
    for await (const t of reply) { full += t; yield { text: t }; }
  }
  session.history.push({ id: `${Date.now()}u`, role: 'user', content: message }, { id: `${Date.now()}m`, role: 'model', content: full });
}
