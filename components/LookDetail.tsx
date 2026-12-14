// One ranked look, opened: moodboard, why it works, colours, and everything you can do with it:
// save, like, dislike, not interested, show similar, and for each piece swap it, try another colour or hide it.
import React, { useEffect, useState } from 'react';
import { PieceRow, SaveLookButton, Swatches } from './OutfitCard';
import { Button, ProductImage, ShopNote } from './ui';
import { ArrowLeftIcon, CompassIcon, EyeOffIcon, PaletteIcon, SwapIcon, ThumbDownIcon, ThumbUpIcon } from './Icons';
import { useToast } from './Toast';
import { useProfile } from '../contexts/ProfileContext';
import { useFeedback } from '../contexts/useFeedback';
import { addRecent } from '../services/dbService';
import { generateImageForOutfit } from '../services/collage';
import { alternatives, swapPiece, type OutfitRequest, type Piece, type RankedOutfit } from '../services/outfits';
import type { OutfitWithImage } from '../types';

type Panel = { index: number; mode: 'swap' | 'colour'; options: Piece[] | null };

export const LookDetail: React.FC<{
  look: RankedOutfit; req: OutfitRequest; onChange: (look: RankedOutfit) => void; onBack?: () => void; backLabel?: string;
  onSimilar?: (look: RankedOutfit) => void; onHidden?: () => void;
}> = ({ look, req, onChange, onBack, backLabel = 'All looks', onSimilar, onHidden }) => {
  const { uid } = useProfile();
  const toast = useToast();
  const fb = useFeedback();
  const [image, setImage] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const rating = fb.ratingOf(look.key);
  const request = { ...req, feedback: fb.model };

  // The moodboard is drawn from the piece photos; the look then goes to the top of "Recently viewed".
  useEffect(() => {
    let live = true;
    setImage(null);
    generateImageForOutfit(look.pieces).then(url => {
      if (!live) return;
      setImage(url);
      addRecent(uid, withImage(look, url)).catch(console.error);
    }).catch(console.error);
    return () => { live = false; };
  }, [look.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const openPanel = async (index: number, mode: Panel['mode']) => {
    if (panel?.index === index && panel.mode === mode) { setPanel(null); return; }
    setPanel({ index, mode, options: null });
    const options = await alternatives(look, index, request, mode, mode === 'swap' ? 8 : 6);
    setPanel(p => (p && p.index === index && p.mode === mode ? { ...p, options } : p));
  };
  const swap = async (index: number, piece: Piece) => {
    setBusy(true);
    try {
      onChange(await swapPiece(look, index, piece, request));
      setPanel(null);
    } finally { setBusy(false); }
  };
  const rate = async (kind: 'like' | 'dislike') => {
    await fb.rate(look, rating === kind ? null : kind);
    toast(rating === kind ? 'Taken back' : kind === 'like' ? "Liked. We'll show more like this." : "Got it. We'll show less like this.");
  };
  const notInterested = async () => {
    await fb.rate(look, 'hide');
    toast("Hidden. We won't show this look again.");
    onHidden?.();
  };
  const hidePiece = async (index: number) => {
    const p = look.pieces[index];
    await fb.hidePiece(p);
    const [next] = await alternatives(look, index, request, 'swap', 1);
    if (next) await swap(index, next);
    toast(next ? "Hidden. We swapped in another piece and won't suggest it again." : "Hidden. We won't suggest that piece again.");
  };

  return (
    <article>
      {onBack && <Button variant="ghost" size="sm" onClick={onBack} className="-ml-3 mb-4"><ArrowLeftIcon className="w-4 h-4" />{backLabel}</Button>}
      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 md:gap-10 items-start">
        <div className="rounded-card overflow-hidden bg-tile border border-line md:sticky md:top-6">
          {image ? <img src={image} alt={`Moodboard of the ${look.name}`} className="w-full aspect-square object-cover" /> : <div className="skeleton aspect-square" aria-hidden="true" />}
        </div>
        <div>
          <p className="text-sm text-ink-3">{look.style} · {look.occasion} · {look.season}{look.pieces.every(p => p.owned) && ' · Every piece is yours'}</p>
          <h2 className="display text-2xl md:text-3xl mt-1">{look.name}</h2>
          <Swatches palette={look.palette} showNames className="mt-4" />
          {look.why.length > 0 && (
            <section className="mt-6" aria-labelledby="why-h">
              <h3 id="why-h" className="text-sm font-semibold mb-2">Why it works</h3>
              <ul className="space-y-1.5 text-ink-2 text-[0.9375rem]">
                {look.why.map(w => <li key={w} className="flex gap-2"><span className="mt-2 w-1.5 h-1.5 rounded-full bg-accent shrink-0" aria-hidden="true" />{w}</li>)}
              </ul>
            </section>
          )}
          <div className="flex flex-wrap gap-2 mt-6">
            <SaveLookButton items={look.items} getLook={async () => withImage(look, image ?? await generateImageForOutfit(look.pieces))} />
            <Button variant="secondary" size="sm" aria-pressed={rating === 'like'} onClick={() => rate('like')}>
              <ThumbUpIcon className={`w-4 h-4 ${rating === 'like' ? 'text-accent' : ''}`} />{rating === 'like' ? 'Liked' : 'Like'}
            </Button>
            <Button variant="secondary" size="sm" aria-pressed={rating === 'dislike'} onClick={() => rate('dislike')}>
              <ThumbDownIcon className={`w-4 h-4 ${rating === 'dislike' ? 'text-accent' : ''}`} />{rating === 'dislike' ? 'Disliked' : 'Dislike'}
            </Button>
            {onSimilar && <Button variant="secondary" size="sm" onClick={() => onSimilar(look)}><CompassIcon className="w-4 h-4" />Show similar</Button>}
            <Button variant="ghost" size="sm" onClick={notInterested}><EyeOffIcon className="w-4 h-4" />Not interested</Button>
          </div>

          <h3 className="text-sm font-semibold mt-8 mb-4">The pieces</h3>
          <ul className="divide-y divide-line">
            {look.items.map((item, i) => (
              <PieceRow key={`${i}-${item.image}`} item={item}>
                <div className="flex flex-wrap gap-1 mt-2 -ml-2">
                  <Button variant="ghost" size="sm" aria-expanded={panel?.index === i && panel.mode === 'swap'} onClick={() => openPanel(i, 'swap')} disabled={busy}>
                    <SwapIcon className="w-4 h-4" />Swap
                  </Button>
                  {!look.pieces[i].owned && (
                    <Button variant="ghost" size="sm" aria-expanded={panel?.index === i && panel.mode === 'colour'} onClick={() => openPanel(i, 'colour')} disabled={busy}>
                      <PaletteIcon className="w-4 h-4" />Another colour
                    </Button>
                  )}
                  {!look.pieces[i].owned && (
                    <Button variant="ghost" size="sm" onClick={() => hidePiece(i)} disabled={busy}><EyeOffIcon className="w-4 h-4" />Not for me</Button>
                  )}
                </div>
                {panel?.index === i && (
                  <Options panel={panel} current={look.pieces[i]} onPick={p => swap(i, p)} disabled={busy} />
                )}
              </PieceRow>
            ))}
          </ul>
          <ShopNote className="mt-6" />
        </div>
      </div>
    </article>
  );
};

/** The ranked alternatives for one piece. */
const Options: React.FC<{ panel: Panel; current: Piece; onPick: (p: Piece) => void; disabled: boolean }> = ({ panel, current, onPick, disabled }) => {
  const title = panel.mode === 'swap' ? `Other ${current.category === 'Accessory' ? 'accessories' : current.category === 'Footwear' ? 'shoes' : 'pieces'} that fit this look` : `This ${current.type.toLowerCase()} in other colours`;
  if (!panel.options) return <p role="status" className="text-sm text-ink-3 mt-3">Finding options…</p>;
  if (!panel.options.length) return <p className="text-sm text-ink-3 mt-3">{panel.mode === 'colour' ? 'No other colours of this piece fit the look.' : 'Nothing else fits this look right now.'}</p>;
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold text-ink-2 mb-2">{title}</p>
      <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {panel.options.map(p => (
          <li key={p.image}>
            <button onClick={() => onPick(p)} disabled={disabled} className="w-full text-left rounded-ctl border border-line hover:border-ink-3 overflow-hidden transition-colors disabled:opacity-50">
              <ProductImage src={p.image} alt="" contain={!p.owned} className="aspect-[3/4]" />
              <span className="block px-2 py-1.5 text-xs leading-tight">
                <span className="block font-semibold line-clamp-1">{p.colour}</span>
                <span className="block text-ink-3 line-clamp-1">{p.owned ? 'Your wardrobe' : p.brand ?? p.type}</span>
                <span className="sr-only">: {p.name}. Use this instead.</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** A ranked look as the stored shape (saved, recent): the moodboard and the written-up pieces. */
export const withImage = (look: RankedOutfit, imageUrl: string): OutfitWithImage =>
  ({ name: look.name, description: look.description, items: look.items, imagePrompt: look.imagePrompt, imageUrl });
