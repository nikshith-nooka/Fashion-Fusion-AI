import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { MyntraLink, ProductCard } from '../components/ProductCard';
import { LookCard, LookCardSkeleton, LookCollage } from '../components/OutfitCard';
import { dur, ease, springs } from '../components/motion';
import { LookDetail } from '../components/LookDetail';
import { useToast } from '../components/Toast';
import { Button, EmptyState, ErrorNote, PriceNote, ProductImage, SectionHead, ShopNote } from '../components/ui';
import { ArrowLeftIcon, BagIcon, HeartIcon } from '../components/Icons';
import { useProfile } from '../contexts/ProfileContext';
import { useFeedback } from '../contexts/useFeedback';
import { useLive } from '../contexts/useLive';
import { addToWishlist, db, removeFromWishlist } from '../services/dbService';
import { hexOf } from '../services/colour';
import { plural } from '../services/feedback';
import { tasteFromPreferences } from '../services/personalise';
import { CATALOG, pieceFromCatalog, type OutfitRequest, type RankedOutfit } from '../services/outfits';
import { colourVariants, describeItem, pieceFirst, similarItems, styleThisPiece, SEASON_WORD, USAGE_WORD } from '../services/shop';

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
      <motion.span key={on ? 'on' : 'off'} initial={{ scale: on ? 0.6 : 1 }} animate={{ scale: 1 }} transition={springs.pop} className="inline-flex">
        <HeartIcon className={`w-5 h-5 ${on ? 'fill-current text-selvedge' : ''}`} />
      </motion.span>{on ? 'In your wishlist' : 'Add to wishlist'}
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

  const [shown, setShown] = useState(0); // gallery: 0 is the photo, 1..3 the first matching looks, each led by this piece
  useEffect(() => setShown(0), [item?.id]);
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
    ['Line', item.gender === 'Men' ? "Men's" : "Women's"],
    ['Made for', cap(USAGE_WORD[item.usage] ?? item.usage)],
    ['Season', cap(SEASON_WORD[item.season] ?? item.season)],
  ];
  const similar = similarItems(item, 8);
  const variants = colourVariants(item);
  const gallery = styled?.looks.slice(0, 3) ?? [];
  const photo = pieceFromCatalog(item).image;

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={back} className="-ml-3 mb-4"><ArrowLeftIcon className="w-4 h-4" />Back</Button>
      <article className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-8 md:gap-14 items-start">
        <div className="md:sticky md:top-24">
          <div className="relative aspect-[4/5] md:aspect-auto md:h-[min(calc(100dvh-14rem),44rem)] overflow-hidden rounded-card bg-tile">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div key={shown} className="absolute inset-0" initial={{ opacity: 0, filter: 'blur(4px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} exit={{ opacity: 0 }} transition={{ duration: dur.slow, ease: ease.out }}>
                {shown === 0 || !gallery[shown - 1]
                  ? <ProductImage src={photo} alt={item.name} eager className="w-full h-full" />
                  : <LookCollage items={pieceFirst(gallery[shown - 1].items, photo)} className="w-full h-full" />}
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="mt-3 flex gap-2" role="group" aria-label="Gallery">
            <button onClick={() => setShown(0)} aria-pressed={shown === 0} className={`w-16 sm:w-20 aspect-[3/4] rounded-ctl overflow-hidden bg-tile ring-offset-2 ring-offset-bg ${shown === 0 ? 'ring-2 ring-ink' : 'ring-1 ring-line'}`}>
              <ProductImage src={photo} alt="" className="w-full h-full" /><span className="sr-only">The piece</span>
            </button>
            {gallery.map((l, i) => (
              <button key={l.key} onClick={() => setShown(i + 1)} aria-pressed={shown === i + 1} className={`w-16 sm:w-20 aspect-[3/4] rounded-ctl overflow-hidden bg-tile ring-offset-2 ring-offset-bg ${shown === i + 1 ? 'ring-2 ring-ink' : 'ring-1 ring-line'}`}>
                <LookCollage items={pieceFirst(l.items, photo)} className="w-full h-full" /><span className="sr-only">Worn in the look {l.name}</span>
              </button>
            ))}
            {!styled && !error && [0, 1, 2].map(i => <span key={i} className="skeleton w-16 sm:w-20 aspect-[3/4] rounded-ctl" aria-hidden="true" />)}
          </div>
          {shown > 0 && gallery[shown - 1] && (
            <p className="mt-3 text-sm text-ink-2">Worn in <button className="link-quiet display text-base text-ink" onClick={() => { setOpen(gallery[shown - 1]); toLooks(); }}>{gallery[shown - 1].name}</button></p>
          )}
        </div>
        <div>
          <p className="text-sm text-ink-2">{item.brand}</p>
          <h1 className="display text-3xl md:text-5xl mt-2">{item.name}</h1>
          <p className="text-ink-2 mt-5 leading-relaxed max-w-prose">{describeItem(item)}</p>

          <div className="mt-8">
            <p className="text-sm"><span className="text-ink-3">Colour</span> <span className="ml-2">{item.colour}</span></p>
            <ul className="mt-3 flex flex-wrap gap-3" aria-label="Colours of this piece in the catalogue">
              <li><span aria-current="true" title={item.colour} className="block w-11 h-11 rounded-full ring-2 ring-ink ring-offset-2 ring-offset-bg" style={{ background: hexOf(item.colour) }}><span className="sr-only">{item.colour}, shown</span></span></li>
              {variants.map(v => (
                <li key={v.id}>
                  <Link to={`/shop/${v.id}`} title={v.colour} className="block w-11 h-11 rounded-full ring-1 ring-ink/15 ring-offset-2 ring-offset-bg transition-transform can-hover:hover:scale-105" style={{ background: hexOf(v.colour) }}>
                    <span className="sr-only">See it in {v.colour}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {!variants.length && <p className="text-xs text-ink-3 mt-2">The sample catalogue has this piece in one colour only.</p>}
          </div>

          <dl className="mt-8 border-t border-line">
            {details.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[8rem_1fr] gap-4 py-3 border-b border-line text-sm"><dt className="text-ink-3">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          <div className="flex flex-wrap items-center gap-3 mt-8">
            <WishlistButton itemId={item.id} name={item.name} />
            <Button variant="secondary" onClick={toLooks}>Style this piece</Button>
            <MyntraLink item={item} className="text-sm px-2" />
          </div>
          <PriceNote what="Prices, sizes and stock" className="mt-8" />
          <ShopNote className="mt-3" />
        </div>
      </article>

      <section ref={looksRef} aria-labelledby="style-h" className="mt-20 md:mt-28 scroll-mt-24">
        <SectionHead id="style-h" title="Matching outfits" note={!open ? (styled?.looks.length ? `${styled.label} looks built around it, best match first.` : 'Complete looks built around it.') : undefined} />
        {error ? (
          <ErrorNote>We couldn't build looks around this piece just now.</ErrorNote>
        ) : open && styled ? (
          <LookDetail look={open} req={styled.req} backLabel="All looks with this piece" onBack={() => { setOpen(null); toLooks(); }} reference={styled.looks}
            onHidden={() => { setOpen(null); toLooks(); }}
            onChange={l => { setStyled(s => s && { ...s, looks: s.looks.map(o => (o.key === open.key ? l : o)) }); setOpen(l); }} />
        ) : !styled ? (
          <ul className="grid gap-8 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">{[0, 1, 2].map(i => <li key={i}><LookCardSkeleton /></li>)}</ul>
        ) : styled.looks.length ? (
          <ul className="grid gap-x-6 gap-y-12 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {styled.looks.map(o => <li key={o.key}><LookCard look={o} onOpen={() => { setOpen(o); toLooks(); }} /></li>)}
          </ul>
        ) : (
          <p className="text-sm text-ink-2">None of our occasions has room for this piece with the rest of the catalogue, so there are no looks for it.</p>
        )}
      </section>

      {similar.length > 0 && (
        <section aria-labelledby="similar-h" className="mt-20 md:mt-28">
          <SectionHead id="similar-h" title="Similar pieces" note={`Other ${item.gender === 'Men' ? "men's" : "women's"} ${plural(item.type)}, closest colour, brand and use first.`} />
          <ul className="grid gap-x-4 gap-y-8 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
            {similar.map(i => <li key={i.id}><ProductCard item={i} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
};
