// The Outfit Studio stage: one ranked look, opened. The pieces large (separately, or together as a moodboard), the
// compatibility score and what it means, colours, why it works, and everything you can do: save, like, dislike,
// compare, explore similar looks, regenerate, and per piece replace it, try another colour, remove it, or hide it.
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { PieceRow, SaveLookButton, Swatches, LookCollage } from './OutfitCard';
import { Button, PriceNote, ProductImage, ShopNote } from './ui';
import { ArrowLeftIcon, CheckIcon, ColumnsIcon, CompassIcon, EyeOffIcon, GridIcon, LayersIcon, MinusIcon, PaletteIcon, PlusIcon, RefreshIcon, SwapIcon, ThumbDownIcon, ThumbUpIcon } from './Icons';
import { useToast } from './Toast';
import { useProfile } from '../contexts/ProfileContext';
import { useFeedback } from '../contexts/useFeedback';
import { addRecent } from '../services/dbService';
import { generateImageForOutfit } from '../services/collage';
import { alternatives, swapPiece, type OutfitRequest, type Piece, type RankedOutfit } from '../services/outfits';
import { accessoryOptions, addPiece, compatibility, removePiece } from '../services/studio';
import type { OutfitWithImage } from '../types';
import { dur, ease } from './motion';

type Panel = { index: number; mode: 'swap' | 'colour' | 'add'; options: Piece[] | null };
const slotWord = (p: Piece) => (p.category === 'Accessory' ? 'accessory' : p.category === 'Footwear' ? 'shoes' : p.category === 'Outerwear' ? 'layer' : p.type.toLowerCase());

export const LookDetail: React.FC<{
  look: RankedOutfit; req: OutfitRequest; onChange: (look: RankedOutfit) => void; onBack?: () => void; backLabel?: string;
  onSimilar?: (look: RankedOutfit) => void; onHidden?: () => void; onRegenerate?: () => void;
  reference?: RankedOutfit[]; compare?: { on: boolean; toggle: () => void; full: boolean };
}> = ({ look, req, onChange, onBack, backLabel = 'All looks', onSimilar, onHidden, onRegenerate, reference = [], compare }) => {
  const { uid } = useProfile();
  const toast = useToast();
  const fb = useFeedback();
  const [image, setImage] = useState<string | null>(null);
  const [view, setView] = useState<'pieces' | 'together'>('pieces');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const rating = fb.ratingOf(look.key);
  const request = { ...req, feedback: fb.model };
  const comp = compatibility(look, reference);
  const hasAccessory = look.pieces.some(p => p.category === 'Accessory');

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
    const options = mode === 'add' ? accessoryOptions(look, request, 8) : await alternatives(look, index, request, mode, mode === 'swap' ? 8 : 6);
    setPanel(p => (p && p.index === index && p.mode === mode ? { ...p, options } : p));
  };
  const change = async (make: () => Promise<RankedOutfit>, done?: string) => {
    setBusy(true);
    try { onChange(await make()); setPanel(null); if (done) toast(done); }
    catch (e) { console.error(e); toast("Couldn't change that piece. Try another.", 'error'); }
    finally { setBusy(false); }
  };
  const swap = (index: number, piece: Piece) => change(() => swapPiece(look, index, piece, request));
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
      {onBack && <Button variant="ghost" size="sm" onClick={onBack} className="-ml-4 mb-6"><ArrowLeftIcon className="w-4 h-4" />{backLabel}</Button>}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-10 lg:gap-16 items-start">
        {/* The stage */}
        <div className="lg:sticky lg:top-28">
          <div className="relative">
            <AnimatePresence mode="wait" initial={false}>
              {view === 'pieces' ? (
                <motion.div key="pieces" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }}>
                  <LookCollage items={look.items} className="aspect-[4/5]" animate />
                </motion.div>
              ) : (
                <motion.div key="together" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }} className="bg-tile aspect-[4/5] flex items-center">
                  {image ? <img src={image} alt={`The ${look.name} together, as a moodboard`} className="w-full aspect-square object-cover" /> : <div className="skeleton w-full aspect-square" aria-hidden="true" />}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="flex items-center justify-between mt-3">
            <div role="group" aria-label="Show the look" className="inline-flex border border-ink/20 rounded-full p-0.5">
              {([['pieces', 'Piece by piece', GridIcon], ['together', 'Together', LayersIcon]] as const).map(([id, label, Icon]) => (
                <button key={id} aria-pressed={view === id} onClick={() => setView(id)}
                  className={`h-9 coarse:h-11 px-3.5 rounded-full text-xs inline-flex items-center gap-1.5 transition-colors ${view === id ? 'bg-ink text-bg' : 'text-ink-2 hover:text-ink'}`}>
                  <Icon className="w-3.5 h-3.5" />{label}
                </button>
              ))}
            </div>
            <Swatches palette={look.palette} />
          </div>
        </div>

        {/* The panel */}
        <div>
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-ink-3">
            {[['Style', look.style], ['Occasion', look.occasion], ['Season', look.season]].map(([k, v]) => (
              <div key={k} className="flex gap-1.5"><dt>{k}</dt><dd className="text-ink">{v}</dd></div>
            ))}
            {look.pieces.every(p => p.owned) && <div><dd className="text-ok">Every piece is yours</dd></div>}
          </dl>
          <h2 className="display text-4xl md:text-5xl display-tight mt-3">{look.name}</h2>

          <section aria-labelledby="score-h" className="mt-8 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-4 border-y border-line py-6">
            <div className="row-span-2">
              <h3 id="score-h" className="text-xs text-ink-3">Compatibility</h3>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.p key={comp.score ?? comp.total} className="display text-6xl leading-none mt-2 num"
                  initial={{ opacity: 0, transform: 'translateY(8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} exit={{ opacity: 0 }} transition={{ duration: dur.base, ease: ease.out }}>
                  {comp.score ?? comp.total.toFixed(1)}
                </motion.p>
              </AnimatePresence>
              <p className="text-xs text-ink-3 mt-1">{comp.score != null ? 'out of 100' : 'engine score'}</p>
            </div>
            <p className="text-sm text-ink-2">
              {comp.score != null
                ? `The engine's score for this look (${comp.total.toFixed(1)}) as a share of the best look it found for this request (${comp.best!.toFixed(1)}). 100 means it is the best match in the list.`
                : `The engine's raw score: piece scores plus twice the colour harmony. Open the look from a ranked list to see it out of 100.`}
            </p>
            <ul className="space-y-2.5">
              {comp.parts.map(p => (
                <li key={p.label} title={p.means}>
                  <div className="flex justify-between text-xs"><span className="text-ink-2">{p.label}</span><span className="num text-ink">{p.value}%</span></div>
                  <div className="h-px bg-line mt-1.5 relative" aria-hidden="true">
                    <motion.div className="absolute inset-y-[-0.5px] left-0 bg-ink origin-left w-full h-[2px]" initial={false} animate={{ transform: `scaleX(${p.value / 100})` }} transition={{ duration: dur.slow, ease: ease.out }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {look.why.length > 0 && (
            <section className="mt-8" aria-labelledby="why-h">
              <h3 id="why-h" className="text-sm font-medium mb-3">Why it works</h3>
              <ul className="space-y-2 text-ink-2 text-[0.9375rem] max-w-prose">
                {look.why.map(w => <li key={w} className="pl-4 relative before:absolute before:left-0 before:top-[0.7em] before:w-2 before:h-px before:bg-camel">{w}</li>)}
              </ul>
            </section>
          )}

          <div className="flex flex-wrap gap-2 mt-8">
            <SaveLookButton items={look.items} variant="primary" size="md" getLook={async () => withImage(look, image ?? await generateImageForOutfit(look.pieces))} />
            {compare && (
              <Button variant="secondary" aria-pressed={compare.on} disabled={!compare.on && compare.full} onClick={compare.toggle}>
                {compare.on ? <CheckIcon className="w-4 h-4" /> : <ColumnsIcon className="w-4 h-4" />}{compare.on ? 'In comparison' : 'Compare'}
              </Button>
            )}
            <Button variant="secondary" aria-pressed={rating === 'like'} onClick={() => rate('like')} aria-label={rating === 'like' ? 'Liked' : 'Like'}>
              <ThumbUpIcon className={`w-4 h-4 ${rating === 'like' ? 'fill-current' : ''}`} />
            </Button>
            <Button variant="secondary" aria-pressed={rating === 'dislike'} onClick={() => rate('dislike')} aria-label={rating === 'dislike' ? 'Disliked' : 'Dislike'}>
              <ThumbDownIcon className={`w-4 h-4 ${rating === 'dislike' ? 'fill-current' : ''}`} />
            </Button>
          </div>
          <div className="flex flex-wrap gap-x-1 mt-2 -ml-4">
            {onSimilar && <Button variant="ghost" size="sm" onClick={() => onSimilar(look)}><CompassIcon className="w-4 h-4" />Explore similar looks</Button>}
            {onRegenerate && <Button variant="ghost" size="sm" onClick={onRegenerate}><RefreshIcon className="w-4 h-4" />Regenerate the list</Button>}
            <Button variant="ghost" size="sm" onClick={notInterested}><EyeOffIcon className="w-4 h-4" />Not interested</Button>
          </div>

          <h3 className="text-sm font-medium mt-12 mb-5 pb-2 border-b border-line">The pieces</h3>
          <ul className="divide-y divide-line">
            {look.items.map((item, i) => {
              const p = look.pieces[i];
              return (
                <PieceRow key={`${i}-${p.category}`} item={item}>
                  <div className="flex flex-wrap gap-x-1 mt-2 -ml-4">
                    <Button variant="ghost" size="sm" aria-expanded={panel?.index === i && panel.mode === 'swap'} onClick={() => openPanel(i, 'swap')} disabled={busy}>
                      <SwapIcon className="w-4 h-4" />Replace {slotWord(p)}
                    </Button>
                    {!p.owned && (
                      <Button variant="ghost" size="sm" aria-expanded={panel?.index === i && panel.mode === 'colour'} onClick={() => openPanel(i, 'colour')} disabled={busy}>
                        <PaletteIcon className="w-4 h-4" />Change colour
                      </Button>
                    )}
                    {['Accessory', 'Outerwear'].includes(p.category) && (
                      <Button variant="ghost" size="sm" onClick={() => change(() => removePiece(look, i, request), `Removed the ${slotWord(p)}`)} disabled={busy}>
                        <MinusIcon className="w-4 h-4" />Remove
                      </Button>
                    )}
                    {!p.owned && <Button variant="ghost" size="sm" onClick={() => hidePiece(i)} disabled={busy}><EyeOffIcon className="w-4 h-4" />Not for me</Button>}
                  </div>
                  {panel?.index === i && panel.mode !== 'add' && <Options panel={panel} current={p} onPick={x => swap(i, x)} disabled={busy} />}
                </PieceRow>
              );
            })}
          </ul>
          {!hasAccessory && (
            <div className="mt-6 border-t border-line pt-5">
              <Button variant="secondary" size="sm" aria-expanded={panel?.mode === 'add'} onClick={() => openPanel(-1, 'add')} disabled={busy}><PlusIcon className="w-4 h-4" />Add an accessory</Button>
              {panel?.mode === 'add' && <Options panel={panel} onPick={x => change(() => addPiece(look, x, request), `Added the ${x.type.toLowerCase()}`)} disabled={busy} />}
            </div>
          )}
          <PriceNote className="mt-10" what="Prices and a look total" />
          <ShopNote className="mt-4" />
        </div>
      </div>
    </article>
  );
};

/** The ranked alternatives for one piece, or accessories to add. */
const Options: React.FC<{ panel: Panel; current?: Piece; onPick: (p: Piece) => void; disabled: boolean }> = ({ panel, current, onPick, disabled }) => {
  const title = panel.mode === 'add' ? 'Accessories that go with this look, best colour match first'
    : panel.mode === 'swap' ? `Other ${current!.category === 'Accessory' ? 'accessories' : current!.category === 'Footwear' ? 'shoes' : 'pieces'} that fit this look`
    : `This ${current!.type.toLowerCase()} in other colours`;
  if (!panel.options) return <p role="status" className="text-sm text-ink-3 mt-3">Finding options…</p>;
  if (!panel.options.length) return <p className="text-sm text-ink-3 mt-3">{panel.mode === 'colour' ? 'No other colours of this piece fit the look.' : 'Nothing else fits this look right now.'}</p>;
  return (
    <motion.div className="mt-4" initial={{ opacity: 0, transform: 'translateY(-4px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ duration: dur.base, ease: ease.out }}>
      <p className="text-xs text-ink-3 mb-2">{title}</p>
      <ul className="rail gap-2 -mr-5 pr-5">
        {panel.options.map(p => (
          <li key={p.image} className="w-24 sm:w-28">
            <button onClick={() => onPick(p)} disabled={disabled} className="w-full text-left group disabled:opacity-50">
              <ProductImage src={p.image} alt="" contain={!p.owned} className="aspect-[3/4] ring-1 ring-transparent group-hover:ring-ink transition-shadow" />
              <span className="block pt-1.5 text-xs leading-tight">
                <span className="block text-ink line-clamp-1">{p.colour}</span>
                <span className="block text-ink-3 line-clamp-1">{p.owned ? 'Your wardrobe' : p.brand ?? p.type}</span>
                <span className="sr-only">: {p.name}. Use this.</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </motion.div>
  );
};

/** A ranked look as the stored shape (saved, recent): the moodboard and the written-up pieces. */
export const withImage = (look: RankedOutfit, imageUrl: string): OutfitWithImage =>
  ({ name: look.name, description: look.description, items: look.items, imagePrompt: look.imagePrompt, imageUrl });
