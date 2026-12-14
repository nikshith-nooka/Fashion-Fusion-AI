// A catalogue piece as a card (photo, brand, name, colour and type) that opens its product page, and the honest shop link.
import React from 'react';
import { Link } from 'react-router-dom';
import { ProductImage, WebLinkNote } from './ui';
import { ExternalIcon } from './Icons';
import { pieceFromCatalog, shopUrl, type CatalogItem } from '../services/outfits';

export const productPath = (id: number) => `/shop/${id}`;

export const ProductCard: React.FC<{ item: CatalogItem; footer?: React.ReactNode; note?: string }> = ({ item, footer, note }) => (
  <article className="h-full flex flex-col">
    <Link to={productPath(item.id)} className="group flex-1 flex flex-col">
      <span className="block overflow-hidden rounded-card bg-tile">
        <ProductImage src={pieceFromCatalog(item).image} alt="" className="aspect-[3/4] transition-transform duration-500 ease-out can-hover:group-hover:scale-[1.03]" />
      </span>
      <span className="block pt-3">
        <span className="block text-xs text-ink-3 truncate">{item.brand}</span>
        <span className="block text-sm leading-snug line-clamp-2 mt-0.5 group-hover:underline decoration-1 underline-offset-2">{item.name}</span>
        <span className="block text-xs text-ink-3 mt-1">{note ?? `${item.colour} ${item.type.toLowerCase()}`}</span>
      </span>
    </Link>
    {footer && <div className="pt-2">{footer}</div>}
  </article>
);

/**
 * "Search on Myntra": a search for similar items, never a product page (the sample's listings are from 2011 to 2017).
 * The one thing in the app that needs the internet, so offline it says so.
 */
export const MyntraLink: React.FC<{ item?: { colour: string; type: string; gender?: 'Men' | 'Women' }; href?: string; className?: string; small?: boolean }> = ({ item, href, className = '', small }) => (
  <a href={href ?? shopUrl(item!)} target="_blank" rel="noopener noreferrer" className={`inline-flex flex-wrap items-center gap-x-1.5 link-quiet ${className}`}>
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">Search on Myntra <ExternalIcon className={small ? 'w-3 h-3' : 'w-3.5 h-3.5'} /></span><WebLinkNote />
  </a>
);

export const ProductGridSkeleton: React.FC<{ n?: number }> = ({ n = 8 }) => (
  <ul className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" aria-hidden="true">
    {Array.from({ length: n }, (_, i) => (
      <li key={i}>
        <div className="skeleton aspect-[3/4]" />
        <div className="pt-3 space-y-2"><div className="skeleton h-3 w-1/3 rounded" /><div className="skeleton h-4 w-5/6 rounded" /></div>
      </li>
    ))}
  </ul>
);
