import React from 'react';
import type { OutfitWithImage, ClothingItem } from '../types';
import { ProductImage, ShopNote } from './ui';
import { ExternalIcon } from './Icons';

/** One piece of a look: photo, name, why it is there, and a Myntra search (or a note that you own it). */
export const PieceRow: React.FC<{ item: ClothingItem }> = ({ item }) => {
  const owned = item.image?.startsWith('data:');
  return (
    <li className="flex gap-4 py-4 first:pt-0 last:pb-0">
      {item.image && <ProductImage src={item.image} alt="" contain={!owned} className="w-16 h-20 sm:w-20 sm:h-[6.5rem] rounded-ctl shrink-0" />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-sm leading-snug">{item.name}</p>
        <p className="text-ink-2 text-sm mt-1">{item.description}</p>
        {owned ? (
          <p className="mt-2 text-xs font-semibold text-ok">In your wardrobe</p>
        ) : (
          <a href={item.purchaseUrl} target="_blank" rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
            Search on Myntra <ExternalIcon className="w-3.5 h-3.5" /><span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
      </div>
    </li>
  );
};

export const OutfitCard: React.FC<{ outfit: OutfitWithImage; actions?: React.ReactNode }> = ({ outfit, actions }) => (
  <article className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 md:gap-10 items-start">
    <div className="rounded-card overflow-hidden bg-white border border-line md:sticky md:top-6">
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
