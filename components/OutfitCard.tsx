// Looks as cards: the asymmetric piece collage, the stored-look thumbnail, swatches, the save button and the piece row.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import type { OutfitWithImage, ClothingItem } from '../types';
import { Button, ProductImage, ShopNote } from './ui';
import { BookmarkIcon, CheckIcon, ColumnsIcon, ExternalIcon } from './Icons';
import { useToast } from './Toast';
import { useProfile } from '../contexts/ProfileContext';
import { useLive } from '../contexts/useLive';
import { db, lookKey, saveLook, unsaveLook } from '../services/dbService';
import { catalogItemOf, type RankedOutfit } from '../services/outfits';
import { springs } from './motion';

/** Every piece is your own: a look from your wardrobe. */
export const allOwned = (items: ClothingItem[]) => items.length > 0 && items.every(i => i.image?.startsWith('data:'));

const OwnTag: React.FC = () => <span className="inline-flex items-center border border-ink/20 text-ink-2 text-[0.6875rem] px-2 py-0.5 rounded-full">Your wardrobe</span>;

/**
 * A look as an asymmetric collage of its real piece photos: the main garment large on the left, the rest stacked on
 * the right. Pieces keep their own photo so a swap changes one frame, not the whole card.
 */
export const LookCollage: React.FC<{ items: ClothingItem[]; className?: string; animate?: boolean }> = ({ items, className = 'aspect-[4/5]', animate }) => {
  const shown = items.filter(i => i.image).slice(0, 4);
  const [main, ...rest] = shown;
  if (!main) return <div className={`bg-tile ${className}`} />;
  const frame = (i: ClothingItem, cls: string) => (
    <div className={`relative overflow-hidden bg-tile ${cls}`}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.div key={i.image} className="absolute inset-0" initial={animate ? { opacity: 0, filter: 'blur(6px)' } : false}
          animate={{ opacity: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, filter: 'blur(6px)' }} transition={{ duration: 0.24 }}>
          <ProductImage src={i.image!} alt={i.name} contain={!i.image!.startsWith('data:')} className="w-full h-full" />
        </motion.div>
      </AnimatePresence>
    </div>
  );
  return (
    <div className={`grid gap-px bg-line ${rest.length ? 'grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]' : ''} ${className}`}>
      {frame(main, 'h-full')}
      {rest.length > 0 && <div className="grid gap-px" style={{ gridTemplateRows: `repeat(${rest.length}, minmax(0, 1fr))` }}>{rest.map(i => <React.Fragment key={i.image}>{frame(i, 'h-full')}</React.Fragment>)}</div>}
    </div>
  );
};

/** A look as a strip of its piece photos (used in compact places: rails, saved looks, chat). */
export const LookStrip: React.FC<{ items: ClothingItem[]; className?: string }> = ({ items, className = 'aspect-[3/1]' }) => {
  const shown = items.filter(i => i.image).slice(0, 4);
  return (
    <div className={`grid gap-px bg-line ${className}`} style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
      {shown.map((i, n) => <ProductImage key={n} src={i.image!} alt={i.name} contain={!i.image!.startsWith('data:')} className="h-full" />)}
    </div>
  );
};

/** Save or unsave a look with one tap. `getLook` may build the moodboard first (home looks don't have one yet). */
export const SaveLookButton: React.FC<{ items: ClothingItem[]; getLook: () => OutfitWithImage | Promise<OutfitWithImage>; size?: 'sm' | 'md'; variant?: 'secondary' | 'primary' }> = ({ items, getLook, size = 'sm', variant = 'secondary' }) => {
  const { uid } = useProfile();
  const toast = useToast();
  const key = lookKey({ items });
  const saved = useLive(() => db.saved.where({ uid, key }).count(), [uid, key]);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try {
      if (saved) { await unsaveLook(uid, key); toast('Removed from saved'); }
      else { await saveLook(uid, await getLook()); toast('Look saved'); }
    } catch (e) { console.error(e); toast("Couldn't save that look. Try again.", 'error'); }
    finally { setBusy(false); }
  };
  return (
    <Button variant={variant} size={size} onClick={toggle} disabled={busy || saved === undefined} aria-pressed={!!saved}>
      <motion.span key={saved ? 'on' : 'off'} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={springs.pop} className="inline-flex">
        <BookmarkIcon className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
      </motion.span>
      {saved ? 'Saved' : 'Save look'}
    </Button>
  );
};

/** One piece of a look: photo, name (a catalogue piece opens its product page), why it is there, and a Myntra search (or a note that you own it). */
export const PieceRow: React.FC<{ item: ClothingItem; children?: React.ReactNode }> = ({ item, children }) => {
  const owned = item.image?.startsWith('data:');
  const product = owned ? undefined : catalogItemOf(item.image);
  const photo = item.image && (
    <AnimatePresence initial={false} mode="popLayout">
      <motion.div key={item.image} initial={{ opacity: 0, filter: 'blur(6px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} exit={{ opacity: 0 }} transition={{ duration: 0.24 }}>
        <ProductImage src={item.image} alt="" contain={!owned} className="w-[4.5rem] h-24 sm:w-24 sm:h-32" />
      </motion.div>
    </AnimatePresence>
  );
  return (
    <li className="flex gap-4 sm:gap-5 py-5 first:pt-0 last:pb-0">
      {product ? <Link to={`/shop/${product.id}`} tabIndex={-1} aria-hidden="true" className="shrink-0">{photo}</Link> : <div className="shrink-0">{photo}</div>}
      <div className="min-w-0 flex-1">
        {product ? (
          <Link to={`/shop/${product.id}`} className="font-medium text-[0.9375rem] leading-snug hover:underline">{item.name}<span className="sr-only">, see the piece</span></Link>
        ) : <p className="font-medium text-[0.9375rem] leading-snug">{item.name}</p>}
        <p className="text-ink-2 text-sm mt-1">{item.description}</p>
        {owned ? (
          <p className="mt-2 text-xs text-ok">In your wardrobe</p>
        ) : (
          <a href={item.purchaseUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm text-ink link-quiet">
            Search on Myntra <ExternalIcon className="w-3.5 h-3.5" /><span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
        {children}
      </div>
    </li>
  );
};

/** A stored look that can no longer be re-scored (a piece was removed): shown as it was saved. */
export const OutfitCard: React.FC<{ outfit: OutfitWithImage; actions?: React.ReactNode }> = ({ outfit, actions }) => (
  <article className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-8 md:gap-14 items-start">
    <div className="bg-tile md:sticky md:top-24">
      <img src={outfit.imageUrl} alt={`Moodboard of the ${outfit.name}`} className="w-full aspect-square object-cover" />
    </div>
    <div>
      <h2 className="display text-3xl md:text-4xl">{outfit.name}</h2>
      <p className="text-ink-2 mt-3 leading-relaxed max-w-prose">{outfit.description}</p>
      {actions && <div className="flex flex-wrap gap-2 mt-6">{actions}</div>}
      <h3 className="text-sm font-medium mt-10 mb-5 pb-2 border-b border-line">The pieces</h3>
      <ul className="divide-y divide-line">{outfit.items.map((item, i) => <PieceRow key={i} item={item} />)}</ul>
      <ShopNote className="mt-6" />
    </div>
  </article>
);

export const OutfitSkeleton: React.FC = () => (
  <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-8 md:gap-14" aria-hidden="true">
    <div className="skeleton aspect-[4/5]" />
    <div className="space-y-3">
      <div className="skeleton h-10 w-2/3" />
      <div className="skeleton h-4 w-full" />
      <div className="skeleton h-4 w-5/6" />
      {[0, 1, 2].map(i => <div key={i} className="flex gap-4 pt-5"><div className="skeleton w-24 h-32" /><div className="flex-1 space-y-2"><div className="skeleton h-4 w-1/2" /><div className="skeleton h-4 w-full" /></div></div>)}
    </div>
  </div>
);

/** A small card for a stored look: photo strip and name open it; `children` adds a footer (date, remove). */
export const LookThumb: React.FC<{ look: OutfitWithImage; onOpen: () => void; children?: React.ReactNode; className?: string; tall?: boolean }> = ({ look, onOpen, children, className = '', tall }) => (
  <article className={`group relative flex flex-col ${className}`}>
    <button onClick={onOpen} className="text-left">
      {tall ? <LookCollage items={look.items} className="aspect-[4/5]" /> : <LookStrip items={look.items} className="aspect-[2/1]" />}
      <span className="block pt-3 display text-lg leading-snug line-clamp-1 group-hover:underline decoration-1 underline-offset-4">
        {look.name}<span className="sr-only">, open in the Studio</span>
      </span>
      {allOwned(look.items) && <span className="block pt-1"><OwnTag /></span>}
    </button>
    {children && <div className="pt-2 mt-auto">{children}</div>}
  </article>
);

/** The look's colours as small swatches, with the names for screen readers (and on hover). */
export const Swatches: React.FC<{ palette: { name: string; hex: string }[]; showNames?: boolean; className?: string; large?: boolean }> = ({ palette, showNames, className = '', large }) => (
  <ul className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${className}`} aria-label="Colours">
    {palette.map(c => (
      <li key={c.name} className="flex items-center gap-2 text-xs text-ink-2" title={c.name}>
        <span className={`${large ? 'w-7 h-7' : 'w-3.5 h-3.5'} rounded-full ring-1 ring-ink/15 shrink-0`} style={{ background: c.hex }} aria-hidden="true" />
        <span className={showNames ? '' : 'sr-only'}>{c.name}</span>
      </li>
    ))}
  </ul>
);

/** A look in a ranked list: the collage, its name, style and occasion, colours, and the first reason it works. */
export const LookCard: React.FC<{ look: RankedOutfit; onOpen: () => void; score?: number | null; compare?: { on: boolean; toggle: () => void; full: boolean } }> = ({ look, onOpen, score, compare }) => (
  <article className="group h-full flex flex-col">
    <button onClick={onOpen} className="text-left w-full flex-1 flex flex-col">
      <div className="relative">
        <LookCollage items={look.items} />
        {score != null && (
          <span className="absolute left-3 top-3 bg-surface/95 text-ink text-xs px-2.5 py-1 num" aria-label={`Compatibility ${score} out of 100`}>{score}</span>
        )}
      </div>
      <span className="flex items-baseline justify-between gap-3 pt-4">
        <span className="display text-xl leading-snug line-clamp-2 can-hover:group-hover:underline decoration-1 underline-offset-4">{look.name}<span className="sr-only">, open this look</span></span>
      </span>
      <span className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-ink-3"><span>{look.style}</span><span>{look.occasion}</span><span>{look.season}</span></span>
      {look.pieces.every(p => p.owned) && <span className="mt-2"><OwnTag /></span>}
      {look.why[0] && <span className="mt-2 text-sm text-ink-2 line-clamp-2">{look.why[0]}</span>}
    </button>
    <div className="mt-3 flex items-center justify-between gap-2">
      <Swatches palette={look.palette} />
      {compare && (
        <button onClick={compare.toggle} aria-pressed={compare.on} disabled={!compare.on && compare.full}
          className={`inline-flex items-center gap-1.5 h-9 coarse:h-11 px-3 text-xs rounded-full border transition-colors disabled:opacity-40 ${compare.on ? 'bg-ink text-bg border-ink' : 'border-ink/20 text-ink-2 hover:border-ink hover:text-ink'}`}>
          {compare.on ? <CheckIcon className="w-3.5 h-3.5" /> : <ColumnsIcon className="w-3.5 h-3.5" />}{compare.on ? 'Comparing' : 'Compare'}
          <span className="sr-only"> {look.name}</span>
        </button>
      )}
    </div>
  </article>
);

export const LookCardSkeleton: React.FC = () => (
  <div aria-hidden="true">
    <div className="skeleton aspect-[4/5]" />
    <div className="pt-4 space-y-2"><div className="skeleton h-5 w-2/3" /><div className="skeleton h-3 w-1/2" /><div className="skeleton h-3 w-full" /></div>
  </div>
);
