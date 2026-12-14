import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MyntraLink, ProductCard } from '../components/ProductCard';
import { LookCard, LookCardSkeleton } from '../components/OutfitCard';
import { LookDetail } from '../components/LookDetail';
import { useToast } from '../components/Toast';
import { Button, EmptyState, ErrorNote, ProductImage, ShopNote } from '../components/ui';
import { ArrowLeftIcon, BagIcon, HeartIcon } from '../components/Icons';
import { useProfile } from '../contexts/ProfileContext';
import { useFeedback } from '../contexts/useFeedback';
import { useLive } from '../contexts/useLive';
import { addToWishlist, db, removeFromWishlist } from '../services/dbService';
import { hexOf } from '../services/colour';
import { plural } from '../services/feedback';
import { tasteFromPreferences } from '../services/personalise';
import { CATALOG, pieceFromCatalog, type OutfitRequest, type RankedOutfit } from '../services/outfits';
import { describeItem, similarItems, styleThisPiece, SEASON_WORD, USAGE_WORD } from '../services/shop';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const BY_ID = new Map(CATALOG.map(i => [i.id, i]));

/** Adds or removes a catalogue piece from your wishlist. */
export const WishlistButton: React.FC<{ itemId: number; name: string }> = ({ itemId, name }) => {
  const { uid } = useProfile();
  const toast = useToast();
  const on = useLive(() => db.wishlist.where({ uid, itemId }).count(), [uid, itemId]);
  const toggle = async () => {
    try {
      if (on) { await removeFromWishlist(uid, itemId); toast('Removed from your wishlist'); }
      else { await addToWishlist(uid, itemId); toast('Added to your wishlist'); }
    } catch (e) { console.error(e); toast("Couldn't update your wishlist. Try again.", 'error'); }
  };
  return (
    <Button variant="secondary" onClick={toggle} disabled={on === undefined} aria-pressed={!!on} aria-label={on ? `Remove ${name} from your wishlist` : `Add ${name} to your wishlist`}>
      <HeartIcon className={`w-5 h-5 ${on ? 'fill-current text-selvedge' : ''}`} />{on ? 'In your wishlist' : 'Add to wishlist'}
    </Button>
  );
};

/** One catalogue piece: its listing details, a plain description, looks built around it, and similar pieces. */
export const Product: React.FC = () => {
  const { pathname, key: locKey } = useLocation();
  const navigate = useNavigate();
  const item = BY_ID.get(Number(pathname.split('/').pop()));
  const { styleDNA, bodyProfile, preferences } = useProfile();
  const fb = useFeedback();
  const [styled, setStyled] = useState<{ label: string; looks: RankedOutfit[]; req: OutfitRequest } | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<RankedOutfit | null>(null);
  const looksRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!item || !fb.ready) return;
    let live = true;
    setStyled(null);
    setError(false);
    setOpen(null);
    styleThisPiece(item, { styleDNA: styleDNA ?? undefined, bodyProfile, taste: tasteFromPreferences(preferences), feedback: fb.model })
      .then(r => { if (live) setStyled(r); })
      .catch(e => { console.error(e); if (live) setError(true); });
    return () => { live = false; };
  }, [item?.id, fb.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => (locKey !== 'default' ? navigate(-1) : navigate('/shop'));
  const toLooks = () => requestAnimationFrame(() => looksRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));

  if (!item) {
    return (
      <EmptyState icon={<BagIcon className="w-6 h-6" />} title="We can't find that piece" action={<Button onClick={() => navigate('/shop')}>Go to the shop</Button>}>
        It may have been removed from the catalogue.
      </EmptyState>
    );
  }

  const details: [string, React.ReactNode][] = [
    ['Category', item.category === 'Accessory' ? 'Accessories' : item.category],
    ['Type', item.type],
    ['Colour', <span className="inline-flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded-full border border-line" style={{ background: hexOf(item.colour) }} aria-hidden="true" />{item.colour}</span>],
    ['Line', item.gender === 'Men' ? "Men's" : "Women's"],
    ['Made for', cap(USAGE_WORD[item.usage] ?? item.usage)],
    ['Season', cap(SEASON_WORD[item.season] ?? item.season)],
  ];
  const similar = similarItems(item, 8);

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={back} className="-ml-3 mb-4"><ArrowLeftIcon className="w-4 h-4" />Back</Button>
      <article className="grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-6 md:gap-10 items-start">
        <ProductImage src={pieceFromCatalog(item).image} alt={item.name} eager className="aspect-[3/4] rounded-card border border-line md:sticky md:top-6" />
        <div>
          <p className="text-sm font-semibold text-ink-2">{item.brand}</p>
          <h1 className="display text-2xl md:text-3xl mt-1">{item.name}</h1>
          <p className="text-ink-2 mt-4 leading-relaxed">{describeItem(item)}</p>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-6">
            {details.map(([k, v]) => (
              <div key={k} className="rounded-ctl bg-sunk px-3 py-2.5"><dt className="text-xs text-ink-3">{k}</dt><dd className="text-sm font-semibold mt-0.5">{v}</dd></div>
            ))}
          </dl>
          <div className="flex flex-wrap items-center gap-3 mt-6">
            <WishlistButton itemId={item.id} name={item.name} />
            <Button variant="secondary" onClick={toLooks}>Style this piece</Button>
            <MyntraLink item={item} className="text-sm px-2" />
          </div>
          <ShopNote className="mt-4" />
        </div>
      </article>

      <section ref={looksRef} aria-labelledby="style-h" className="mt-14 scroll-mt-6">
        <h2 id="style-h" className="text-xl font-semibold">Style this piece</h2>
        {!open && <p className="text-sm text-ink-3 mt-1 mb-5">{styled?.looks.length ? `${styled.label} looks built around it, best match first.` : 'Complete looks built around it.'}</p>}
        {error ? (
          <ErrorNote>We couldn't build looks around this piece just now.</ErrorNote>
        ) : open && styled ? (
          <div className="mt-5">
            <LookDetail look={open} req={styled.req} backLabel="All looks with this piece" onBack={() => { setOpen(null); toLooks(); }}
              onHidden={() => { setOpen(null); toLooks(); }}
              onChange={l => { setStyled(s => s && { ...s, looks: s.looks.map(o => (o.key === open.key ? l : o)) }); setOpen(l); }} />
          </div>
        ) : !styled ? (
          <ul className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">{[0, 1, 2].map(i => <li key={i}><LookCardSkeleton /></li>)}</ul>
        ) : styled.looks.length ? (
          <ul className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {styled.looks.map(o => <li key={o.key}><LookCard look={o} onOpen={() => { setOpen(o); toLooks(); }} /></li>)}
          </ul>
        ) : (
          <p className="text-sm text-ink-2">None of our occasions has room for this piece with the rest of the catalogue, so there are no looks for it.</p>
        )}
      </section>

      {similar.length > 0 && (
        <section aria-labelledby="similar-h" className="mt-14">
          <h2 id="similar-h" className="text-xl font-semibold">Similar pieces</h2>
          <p className="text-sm text-ink-3 mt-1 mb-5">Other {item.gender === 'Men' ? "men's" : "women's"} {plural(item.type)}, closest colour, brand and use first.</p>
          <ul className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
            {similar.map(i => <li key={i.id}><ProductCard item={i} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
};
