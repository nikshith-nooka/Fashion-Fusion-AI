// What your likes, dislikes, saves and "not interested" taps teach the outfit ranking. Pure functions; the events
// themselves are stored in the browser's IndexedDB (dbService.ts). The model is deliberately simple so every
// effect can be explained in one sentence:
//
//   affinity(x) = tanh( sum over events touching x of  sign * share * 0.5^(age in days / 30) )
//
// sign is +1 for like and save, -1 for dislike and not interested. A look spreads its signal over its pieces'
// colours, types and brands (share 1/number of pieces) and gives its style the whole signal; a single piece gives
// itself 1 and its colour, type and brand 0.5. tanh keeps every affinity between -1 and 1, so a hundred likes for
// black never drown out everything else. "Not interested" also hides the look or piece from every list.

export type FeedbackKind = 'like' | 'dislike' | 'hide';

export interface FeedbackPiece { image: string; colour: string; type: string; brand?: string }

export interface FeedbackEvent {
  id?: number;
  uid: string;
  kind: FeedbackKind;
  target: 'look' | 'piece';
  key: string;            // the look's key (its piece photos) or the piece's photo
  pieces: FeedbackPiece[];
  style?: string;         // archetype key of the look
  at: string;             // ISO time
}

export interface FeedbackModel {
  piece: Map<string, number>;
  colour: Map<string, number>;
  type: Map<string, number>;
  brand: Map<string, number>;
  style: Map<string, number>;
  hiddenPieces: Set<string>;
  hiddenLooks: Set<string>;
  events: number;
}

export const HALF_LIFE_DAYS = 30;
/** How much each affinity (each between -1 and 1) adds to a piece's score. Occasion fit is worth 1, for scale. */
export const FEEDBACK_WEIGHTS = { piece: 1.2, colour: 0.5, type: 0.4, brand: 0.5, style: 0.4 };
const SIGN: Record<FeedbackKind, number> = { like: 1, dislike: -1, hide: -1 };

export const NO_FEEDBACK: FeedbackModel = buildFeedback([]);

/** "Dress" -> dresses, "Watch" -> watches, "Jeans" -> jeans, "Top" -> tops. */
export const plural = (type: string) => type.toLowerCase().replace(/(ss|sh|ch)$/, '$1e').replace(/([^s])$/, '$1s');

const bump = (m: Map<string, number>, k: string | undefined, v: number) => { if (k) m.set(k, (m.get(k) ?? 0) + v); };

/** Saved looks count as likes, from the day they were saved. */
export function buildFeedback(events: Omit<FeedbackEvent, 'uid'>[], now = Date.now()): FeedbackModel {
  const m: FeedbackModel = { piece: new Map(), colour: new Map(), type: new Map(), brand: new Map(), style: new Map(),
    hiddenPieces: new Set(), hiddenLooks: new Set(), events: events.length };
  for (const e of events) {
    const age = Math.max(0, (now - Date.parse(e.at)) / 86_400_000);
    const w = SIGN[e.kind] * 0.5 ** (age / HALF_LIFE_DAYS);
    if (e.kind === 'hide') (e.target === 'look' ? m.hiddenLooks : m.hiddenPieces).add(e.key);
    if (e.target === 'piece') {
      for (const p of e.pieces) {
        bump(m.piece, p.image, w);
        bump(m.colour, p.colour, w / 2);
        bump(m.type, p.type, w / 2);
        bump(m.brand, p.brand, w / 2);
      }
    } else {
      const share = w / Math.max(1, e.pieces.length);
      for (const p of e.pieces) {
        bump(m.piece, p.image, w);
        bump(m.colour, p.colour, share);
        bump(m.type, p.type, share);
        bump(m.brand, p.brand, share);
      }
      bump(m.style, e.style, w);
    }
  }
  for (const map of [m.piece, m.colour, m.type, m.brand, m.style]) for (const [k, v] of map) map.set(k, Math.tanh(v));
  return m;
}

/** What feedback adds to one piece's score (negative for things you turned down). */
export function feedbackScore(p: FeedbackPiece, m: FeedbackModel): number {
  if (!m.events) return 0;
  const W = FEEDBACK_WEIGHTS;
  return W.piece * (m.piece.get(p.image) ?? 0) + W.colour * (m.colour.get(p.colour) ?? 0)
    + W.type * (m.type.get(p.type) ?? 0) + W.brand * (p.brand ? m.brand.get(p.brand) ?? 0 : 0);
}

/** The strongest liked thing a look has, in words, or null. */
export function feedbackReason(pieces: FeedbackPiece[], m: FeedbackModel): string | null {
  if (!m.events) return null;
  const options: [number, string][] = [];
  for (const p of pieces) {
    const own = m.piece.get(p.image) ?? 0;
    if (own > 0.3) options.push([own + 1, `It has a piece you liked before.`]);
    const c = m.colour.get(p.colour) ?? 0;
    if (c > 0.2) options.push([c, `You've liked ${p.colour.toLowerCase()} before.`]);
    const b = p.brand ? m.brand.get(p.brand) ?? 0 : 0;
    if (b > 0.2) options.push([b, `More from ${p.brand}, which you've liked.`]);
    const t = m.type.get(p.type) ?? 0;
    if (t > 0.2) options.push([t, `You've liked ${plural(p.type)} before.`]);
  }
  options.sort((a, b) => b[0] - a[0]);
  return options[0]?.[1] ?? null;
}
