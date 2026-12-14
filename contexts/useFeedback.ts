import { useMemo } from 'react';
import { useProfile } from './ProfileContext';
import { useLive } from './useLive';
import { listFeedback, listSaved, setFeedback } from '../services/dbService';
import { buildFeedback, type FeedbackKind, type FeedbackPiece } from '../services/feedback';
import { piecesFromItems, type Piece, type RankedOutfit } from '../services/outfits';

const toFb = (p: Piece): FeedbackPiece => ({ image: p.image, colour: p.colour, type: p.type, ...(p.brand ? { brand: p.brand } : {}) });

/** Your feedback as a ranking model (saved looks count as likes), and the actions that add to it. */
export function useFeedback() {
  const { uid, wardrobe } = useProfile();
  const events = useLive(() => listFeedback(uid), [uid]);
  const saved = useLive(() => listSaved(uid), [uid]);
  const model = useMemo(() => {
    const likes = (saved ?? []).flatMap(s => {
      const ps = piecesFromItems(s.look.items, wardrobe);
      return ps ? [{ kind: 'like' as const, target: 'look' as const, key: s.key, pieces: ps.map(toFb), at: s.at }] : [];
    });
    return buildFeedback([...(events ?? []), ...likes]);
  }, [events, saved, wardrobe]);
  /** The like or dislike you gave this look, if any. */
  const ratingOf = (key: string): FeedbackKind | undefined => events?.filter(e => e.key === key && e.kind !== 'hide').at(-1)?.kind;
  return {
    model,
    ready: events !== undefined && saved !== undefined,
    ratingOf,
    rate: (look: RankedOutfit, kind: FeedbackKind | null) =>
      setFeedback(uid, { kind, target: 'look', key: look.key, pieces: look.pieces.map(toFb), style: look.styleKey }),
    hidePiece: (p: Piece) => setFeedback(uid, { kind: 'hide', target: 'piece', key: p.image, pieces: [toFb(p)] }),
  };
}
