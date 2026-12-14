import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import type { OutfitWithImage, ClothingItem } from '../types';
import { Button, ProductImage, ShopNote } from './ui';
import { BookmarkIcon, ExternalIcon } from './Icons';
import { useToast } from './Toast';
import { useProfile } from '../contexts/ProfileContext';
import { useLive } from '../contexts/useLive';
import { db, lookKey, saveLook, unsaveLook } from '../services/dbService';
import { catalogItemOf, type RankedOutfit } from '../services/outfits';

/** Every piece is your own: a look from your wardrobe. */
export const allOwned = (items: ClothingItem[]) => items.length > 0 && items.every(i => i.image?.startsWith('data:'));

const OwnTag: React.FC = () => <span className="inline-flex items-center rounded-full bg-accent-soft text-ink text-[0.6875rem] font-semibold px-2 py-0.5">Your wardrobe</span>;

/** A look as a strip of its piece photos. Same height for every look; the pieces share it, so a short look has no empty cells. */
export const LookStrip: React.FC<{ items: ClothingItem[]; className?: string }> = ({ items, className = 'aspect-[3/1]' }) => {
  const shown = items.filter(i => i.image).slice(0, 4);
  return (
    <div className={`grid gap-px bg-line ${className}`} style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
      {shown.map((i, n) => <ProductImage key={n} src={i.image!} alt={i.name} contain={!i.image!.startsWith('data:')} className="h-full" />)}
    </div>
  );
};

/** Save or unsave a look with one tap. `getLook` may build the moodboard first (home looks don't have one yet). */
export const SaveLookButton: React.FC<{ items: ClothingItem[]; getLook: () => OutfitWithImage | Promise<OutfitWithImage>; size?: 'sm' | 'md' }> = ({ items, getLook, size = 'sm' }) => {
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
    <Button variant="secondary" size={size} onClick={toggle} disabled={busy || saved === undefined} aria-pressed={!!saved}>
      <BookmarkIcon className={`w-4 h-4 ${saved ? 'fill-current text-accent' : ''}`} />{saved ? 'Saved' : 'Save'}
    </Button>
  );
};

/** One piece of a look: photo, name (a catalogue piece opens its product page), why it is there, and a Myntra search (or a note that you own it). */
export const PieceRow: React.FC<{ item: ClothingItem; children?: React.ReactNode }> = ({ item, children }) => {
  const owned = item.image?.startsWith('data:');
  const product = owned ? undefined : catalogItemOf(item.image);
  const photo = item.image && <ProductImage src={item.image} alt="" contain={!owned} className="w-16 h-20 sm:w-20 sm:h-[6.5rem] rounded-ctl shrink-0" />;
  return (
    <li className="flex gap-4 py-4 first:pt-0 last:pb-0">
      {product ? <Link to={`/shop/${product.id}`} tabIndex={-1} aria-hidden="true" className="shrink-0">{photo}</Link> : photo}
      <div className="min-w-0 flex-1">
        {product ? (
          <Link to={`/shop/${product.id}`} className="font-semibold text-sm leading-snug hover:text-accent hover:underline">{item.name}<span className="sr-only">, see the piece</span></Link>
        ) : <p className="font-semibold text-sm leading-snug">{item.name}</p>}
        <p className="text-ink-2 text-sm mt-1">{item.description}</p>
        {owned ? (
          <p className="mt-2 text-xs font-semibold text-ok">In your wardrobe</p>
        ) : (
          <a href={item.purchaseUrl} target="_blank" rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
            Search on Myntra <ExternalIcon className="w-3.5 h-3.5" /><span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
        {children}
      </div>
    </li>
  );
};

export const OutfitCard: React.FC<{ outfit: OutfitWithImage; actions?: React.ReactNode }> = ({ outfit, actions }) => (
  <article className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 md:gap-10 items-start">
    <div className="rounded-card overflow-hidden bg-tile border border-line md:sticky md:top-6">
      <img src={outfit.imageUrl} alt={`Moodboard of the ${outfit.name}`} className="w-full aspect-square object-cover" />
    </div>
    <div>
      <h2 className="display text-2xl md:text-3xl">{outfit.name}</h2>
      <p className="text-ink-2 mt-3 leading-relaxed">{outfit.description}</p>
      {actions && <div className="flex flex-wrap gap-2 mt-5">{actions}</div>}
      <h3 className="text-sm font-semibold mt-8 mb-4">The pieces</h3>
      <ul className="divide-y divide-line">
        {outfit.items.map((item, i) => <PieceRow key={i} item={item} />)}
      </ul>
      <ShopNote className="mt-6" />
    </div>
  </article>
);

export const OutfitSkeleton: React.FC = () => (
  <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 md:gap-10" aria-hidden="true">
    <div className="skeleton rounded-card aspect-square" />
    <div className="space-y-3">
      <div className="skeleton rounded-ctl h-8 w-2/3" />
      <div className="skeleton rounded-ctl h-4 w-full" />
      <div className="skeleton rounded-ctl h-4 w-5/6" />
      {[0, 1, 2].map(i => <div key={i} className="flex gap-4 pt-5"><div className="skeleton rounded-ctl w-20 h-[6.5rem]" /><div className="flex-1 space-y-2"><div className="skeleton rounded-ctl h-4 w-1/2" /><div className="skeleton rounded-ctl h-4 w-full" /></div></div>)}
    </div>
  </div>
);

/** A small card for a stored look: photo strip and name open it; `children` adds a footer (date, remove). */
export const LookThumb: React.FC<{ look: OutfitWithImage; onOpen: () => void; children?: React.ReactNode; className?: string }> = ({ look, onOpen, children, className = '' }) => (
  <article className={`relative rounded-card bg-surface border border-line overflow-hidden flex flex-col ${className}`}>
    <button onClick={onOpen} className="text-left group">
      <LookStrip items={look.items} className="aspect-[2/1]" />
      <span className="block px-4 pt-3 pb-1 font-semibold text-sm leading-snug line-clamp-1 group-hover:text-accent transition-colors">
        {look.name}<span className="sr-only">, open in the Stylist</span>
      </span>
      {allOwned(look.items) && <span className="block px-4 pb-1"><OwnTag /></span>}
    </button>
    {children && <div className="px-4 pb-3 mt-auto">{children}</div>}
  </article>
);

/** The look's colours as small swatches, with the names for screen readers (and on hover). */
export const Swatches: React.FC<{ palette: { name: string; hex: string }[]; showNames?: boolean; className?: string }> = ({ palette, showNames, className = '' }) => (
  <ul className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 ${className}`} aria-label="Colours">
    {palette.map(c => (
      <li key={c.name} className="flex items-center gap-1.5 text-xs text-ink-2" title={c.name}>
        <span className="w-4 h-4 rounded-full border border-line shrink-0" style={{ background: c.hex }} aria-hidden="true" />
        <span className={showNames ? '' : 'sr-only'}>{c.name}</span>
      </li>
    ))}
  </ul>
);

/** Up to four piece photos in a 2x2 grid. */
const LookGrid: React.FC<{ items: ClothingItem[] }> = ({ items }) => {
  const shown = items.filter(i => i.image).slice(0, 4);
  return (
    <div className="grid grid-cols-2 gap-px bg-line aspect-square">
      {shown.map((i, n) => <ProductImage key={n} src={i.image!} alt="" contain={!i.image!.startsWith('data:')} className={`h-full ${shown.length === 3 && n === 0 ? 'row-span-2' : ''}`} />)}
    </div>
  );
};

/** A look in a ranked list: photos, name, style, occasion, season, colours and the first reason it works. */
export const LookCard: React.FC<{ look: RankedOutfit; onOpen: () => void }> = ({ look, onOpen }) => (
  <article className="rounded-card bg-surface border border-line overflow-hidden h-full">
    <button onClick={onOpen} className="text-left group w-full h-full flex flex-col">
      <LookGrid items={look.items} />
      <div className="p-4 flex-1 flex flex-col gap-2">
        <h3 className="font-semibold leading-snug line-clamp-1 group-hover:text-accent transition-colors">{look.name}<span className="sr-only">, open this look</span></h3>
        <p className="text-xs text-ink-3">{look.style} · {look.occasion} · {look.season}</p>
        {look.pieces.every(p => p.owned) && <span><OwnTag /></span>}
        <Swatches palette={look.palette} />
        {look.why[0] && <p className="text-sm text-ink-2 line-clamp-2">{look.why[0]}</p>}
      </div>
    </button>
  </article>
);

export const LookCardSkeleton: React.FC = () => (
  <div className="rounded-card border border-line overflow-hidden" aria-hidden="true">
    <div className="skeleton aspect-square" />
    <div className="p-4 space-y-2"><div className="skeleton rounded-ctl h-4 w-2/3" /><div className="skeleton rounded-ctl h-3 w-1/2" /><div className="skeleton rounded-ctl h-3 w-full" /></div>
  </div>
);
