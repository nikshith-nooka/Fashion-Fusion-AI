// The editorial landing at /, shown until setup is done or skipped. There are no accounts: everything a visitor does is kept
// in their browser's one guest space.
// Everything on the landing is real: looks come from the ranking engine, stories and styles from data/styles.json and
// data/trends.json (Wikipedia text and page views, with their sources), photos are bundled with their licences.
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CATALOG, DISCOVER_CATEGORIES, getTrendCards, pieceFromCatalog, rankOutfits, STYLES, type RankedOutfit } from '../services/styleEngine';
import { seasonalCategory } from '../services/studio';
import { ThemeToggle, Wordmark } from '../components/Sidebar';
import { LookCollage, Swatches } from '../components/OutfitCard';
import { Button, EditorialImage, LookPlaceholder, ProductImage, SHOTS, WebLinkNote, buttonClass } from '../components/ui';
import { ExternalIcon } from '../components/Icons';
import { dur, ease } from '../components/motion';

/** Image credits for the bundled editorial photos (also in README.md and DATASET.md). */
export const CREDITS = [
  { shot: 'Street, leather and denim', author: 'Billie Grace Ward', licence: 'CC BY 2.0', url: 'https://commons.wikimedia.org/wiki/File:Leather_Pants_(25832516650).jpg' },
  { shot: 'Red saree portrait', author: 'Biswarup Ganguly', licence: 'CC BY 3.0', url: 'https://commons.wikimedia.org/wiki/File:Ishita_-_Kolkata_2014-08-25_7517.JPG' },
  { shot: 'City at night (opening photo)', author: 'kishjar? from Moscow, Russia (Flickr username)', licence: 'CC BY 2.0', url: 'https://commons.wikimedia.org/wiki/File:Moscow_girl_(53171626181).jpg' },
  { shot: 'Studio rail and dress form', author: 'UNIFORM Studio', licence: 'CC BY 2.0', url: 'https://commons.wikimedia.org/wiki/File:Clothes_rack.jpg' },
  { shot: 'Crochet panel, Sybil Connolly jacket', author: "Hunt Museum and Eamonn O'Mahony", licence: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:Gold_Short_Jacket_by_Sybil_Connolly_-_Panel_Detail.jpg' },
  { shot: 'Gold short jacket by Sybil Connolly', author: "Hunt Museum and Eamonn O'Mahony", licence: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:Gold_Short_Jacket_by_Sybil_Connolly.jpg' },
];

const { cards: TRENDS, from: TREND_FROM, to: TREND_TO, allViews } = getTrendCards();
const POPULAR = STYLES.filter(s => s.trend && s.source).slice(0, 10);
const COLLECTIONS = [
  { id: 'traditional', shot: SHOTS.saree, alt: 'A woman in a red saree with gold jewellery against marigold garlands' },
  { id: 'smart-casual', shot: SHOTS.rail, pos: 'object-[62%_20%]', alt: 'A studio rail of shirts and jackets beside a dress form' },
  { id: 'streetwear', shot: null, alt: '' }, // a live look from the engine, not a photo
  { id: 'formal', shot: SHOTS.atelier, alt: 'A gold crocheted short jacket over a red skirt on a dress form' },
].map(c => ({ ...c, cat: DISCOVER_CATEGORIES.find(d => d.id === c.id)! }));
const OCCASION_CATS = ['casual', 'business-casual', 'date-night', 'partywear', 'wedding', 'sportswear', 'minimalist'].map(id => DISCOVER_CATEGORIES.find(d => d.id === id)!);
const PROMPTS = ['What should I wear today?', 'What should I wear to a college event?', 'What goes with black trousers?', 'Five combinations from my wardrobe', 'How do I build a minimal wardrobe?'];
const sample = (type: string, colour?: string) => CATALOG.find(i => i.type === type && (!colour || i.colour === colour)) ?? CATALOG.find(i => i.type === type)!;
const OCCASION_PHOTO: Record<string, string> = Object.fromEntries([
  ['casual', sample('T-Shirt', 'White')], ['business-casual', sample('Blazer', 'Navy Blue')], ['date-night', sample('Dress', 'Black')],
  ['partywear', sample('Heels', 'Gold')], ['wedding', sample('Kurta', 'Maroon')], ['sportswear', sample('Sports Shoes')], ['minimalist', sample('Shirt', 'White')],
].map(([id, item]) => [id as string, pieceFromCatalog(item as (typeof CATALOG)[number]).image]));

export const Masthead: React.FC = () => (
  <header className="mx-auto w-full max-w-page px-5 sm:px-8 h-16 lg:h-20 flex items-center gap-4">
    <Link to="/" aria-label="Fashion Fusion, home"><Wordmark className="text-[1.3rem] sm:text-[1.55rem]" /></Link>
    <nav aria-label="Site" className="ml-auto flex items-center gap-0 sm:gap-3">
      <Link to="/about" className="h-11 px-2 sm:px-3 hidden sm:inline-flex items-center text-sm whitespace-nowrap link-quiet">About</Link>
      <Link to="/your-data" className="h-11 px-2 sm:px-3 hidden sm:inline-flex items-center text-sm whitespace-nowrap link-quiet">Your data</Link>
      <Link to="/onboarding" className={`${buttonClass('primary', 'sm')} whitespace-nowrap px-3 sm:px-4`}>Get started</Link>
      <ThemeToggle />
    </nav>
  </header>
);

/** Real engine output for the landing: a few looks from a category, built in the browser. */
function useLooks(category: string, n: number, seed = 1) {
  const [looks, setLooks] = useState<RankedOutfit[] | null>(null);
  useEffect(() => {
    let live = true;
    rankOutfits({ category }, { n, seed }).then(l => { if (live) setLooks(l); }).catch(e => { console.error(e); if (live) setLooks([]); });
    return () => { live = false; };
  }, [category, n, seed]);
  return looks;
}

export const Landing: React.FC = () => {
  const explore = useNavigate();
  const trending = useLooks('smart-casual', 4, 7);
  const street = useLooks('streetwear', 1, 2);
  const season = seasonalCategory();
  const seasonal = useLooks(season, 3, 3);
  const seasonCat = DISCOVER_CATEGORIES.find(c => c.id === season)!;

  return (
    <div className="min-h-dvh">
      <Masthead />
      <main id="main">
        {/* Hero */}
        <section className="mx-auto max-w-page px-5 sm:px-8 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-8 lg:gap-12 items-end pt-4 lg:pt-6">
          <div className="order-2 lg:order-1 pb-2 lg:pb-16">
            <motion.h1 className="display text-5xl sm:text-6xl xl:text-[6rem] display-tight" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.reveal, ease: ease.out }}>
              Style isn't found. It's created.
            </motion.h1>
            <p className="mt-6 text-lg text-ink-2 max-w-md">A personal stylist that builds complete outfits from 1,904 real catalogue pieces and the clothes you already own, then lets you change them piece by piece.</p>
            <div className="mt-9 flex flex-col sm:flex-row gap-3">
              <Link to="/onboarding" className={buttonClass('primary', 'lg')}>Discover your style</Link>
              <Button variant="secondary" size="lg" onClick={() => explore('/discover')}>Explore collections</Button>
            </div>
            <p className="mt-4 text-xs text-ink-3">No account, no sign-up: everything stays in this browser.</p>
          </div>
          <div className="order-1 lg:order-2 -mx-5 sm:mx-0">
            <EditorialImage shot={SHOTS.night} eager reveal={false} alt="A woman in a denim jacket, shorts and boots on a city street at night"
              sizes="(min-width: 1024px) 55vw, 100vw" className="aspect-[4/5] sm:aspect-[16/11] lg:aspect-auto lg:h-[calc(100dvh-7rem)] lg:min-h-[34rem]" imgClassName="object-[50%_40%]" />
          </div>
        </section>

        {/* A cinematic strip: the street, from the knees down */}
        <div className="mt-20 lg:mt-28">
          <EditorialImage shot={SHOTS.hero} alt="Ripped jeans and slip-on sneakers beside black leather trousers and high-tops on a city pavement"
            sizes="100vw" className="aspect-[2/1] md:aspect-[3/1]" imgClassName="object-[50%_92%]" />
        </div>

        {/* Featured collections */}
        <section aria-labelledby="col-h" className="mx-auto max-w-page px-5 sm:px-8 mt-20 lg:mt-28">
          <div className="grid lg:grid-cols-12 gap-6 items-end mb-10">
            <h2 id="col-h" className="display text-4xl md:text-5xl lg:col-span-5 display-tight">Featured collections</h2>
            <p className="text-ink-2 lg:col-span-5 lg:col-start-8">Four of the thirteen Discover categories, each a set of written rules over the catalogue. Open one to see its ranked looks.</p>
          </div>
          <ul className="grid grid-cols-2 lg:grid-cols-12 gap-x-4 gap-y-10 lg:gap-x-6">
            {COLLECTIONS.map((c, i) => (
              <li key={c.id} className={['col-span-2 lg:col-span-5 lg:row-span-2', 'col-span-1 lg:col-span-4 lg:mt-24', 'col-span-1 lg:col-span-3', 'col-span-2 lg:col-span-4 lg:col-start-6 lg:-mt-10'][i]}>
                <button onClick={() => explore(`/discover?c=${c.id}`)} className="group text-left w-full">
                  {c.shot ? (
                    <EditorialImage shot={c.shot} alt={c.alt} sizes="(min-width: 1024px) 40vw, 50vw"
                      className={i === 0 ? 'aspect-[4/5]' : i === 3 ? 'aspect-[16/9]' : 'aspect-[3/4]'} imgClassName={`transition-transform duration-700 ease-out can-hover:group-hover:scale-[1.03] ${'pos' in c ? c.pos : ''}`} />
                  ) : street?.[0] ? <LookCollage items={street[0].items} className="aspect-[3/4]" /> : <LookPlaceholder className="aspect-[3/4]" />}
                  <span className="mt-4 flex items-baseline justify-between gap-4">
                    <span className="display text-2xl md:text-3xl">{c.cat.label}</span>
                    <span className="hidden sm:inline text-sm text-ink-3 link-quiet whitespace-nowrap">Explore</span>
                  </span>
                  <span className="block text-sm text-ink-2 mt-1">{c.cat.blurb}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Trending outfit combinations */}
        <section aria-labelledby="trend-h" className="mt-28 lg:mt-40 bg-surface border-y border-line py-20">
          <div className="mx-auto max-w-page px-5 sm:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <h2 id="trend-h" className="display text-4xl md:text-5xl display-tight">Trending combinations</h2>
                <p className="text-ink-2 mt-3 max-w-xl">Smart casual looks ranked by the styling engine in your browser just now, for colour harmony, occasion and style.</p>
              </div>
              <Button variant="secondary" onClick={() => explore('/discover?c=smart-casual')}>See all smart casual looks</Button>
            </div>
            <ul className="rail lg:grid lg:grid-cols-4 gap-6 -mx-5 px-5 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
              {(trending ?? Array.from({ length: 4 }, () => null)).map((l, i) => (
                <li key={l?.key ?? i} className={`w-[72vw] sm:w-[44vw] lg:w-auto ${i % 2 ? 'lg:mt-14' : ''}`}>
                  {l ? (
                    <>
                      <LookCollage items={l.items} className="aspect-[4/5]" />
                      <p className="display text-xl mt-4 leading-snug">{l.name}</p>
                      <p className="text-xs text-ink-3 mt-1">{l.style} style, {l.season.toLowerCase()}</p>
                      <Swatches palette={l.palette} className="mt-3" />
                    </>
                  ) : <LookPlaceholder />}
                </li>
              ))}
            </ul>
            {trending?.length === 0 && <p className="text-ink-2">The engine couldn't build looks in this browser.</p>}
          </div>
        </section>

        {/* Personal styling */}
        <section aria-labelledby="how-h" className="mx-auto max-w-page px-5 sm:px-8 mt-28 lg:mt-40 grid lg:grid-cols-12 gap-10 lg:gap-6 items-center">
          <figure className="lg:col-span-5 lg:col-start-2">
            {trending?.[1] ? <LookCollage items={trending[1].items} className="aspect-[4/5]" /> : <LookPlaceholder />}
            <figcaption className="text-xs text-ink-3 mt-3">{trending?.[1] ? `${trending[1].name}, built by the engine in this browser a moment ago.` : 'Building a look…'}</figcaption>
          </figure>
          <div className="lg:col-span-4 lg:col-start-9">
            <h2 id="how-h" className="display text-4xl md:text-5xl display-tight">Personal styling, from your answers</h2>
            <ol className="mt-8 space-y-6">
              {[['Tell us your taste', 'Your collection, styles, colours, fit and the occasions you dress for. Every question is optional.'],
                ['Get complete looks', 'Ranked outfits for a mood or an occasion, from real catalogue pieces, with the reasons they work.'],
                ['Make them yours', 'Replace a piece, change a colour, compare looks side by side, and style the clothes you already own.']].map(([t, d], i) => (
                <li key={t} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
                  <span className="text-xl text-ink-3 num">{i + 1}</span>
                  <span><span className="block font-medium">{t}</span><span className="block text-sm text-ink-2 mt-1">{d}</span></span>
                </li>
              ))}
            </ol>
            <Link to="/onboarding" className={`${buttonClass('primary')} mt-9`}>Start your style profile</Link>
          </div>
        </section>

        {/* Explore by occasion */}
        <section aria-labelledby="occ-h" className="mx-auto max-w-page px-5 sm:px-8 mt-28 lg:mt-40">
          <h2 id="occ-h" className="display text-4xl md:text-5xl display-tight mb-8">Explore by occasion</h2>
          <ul className="border-t border-line">
            {OCCASION_CATS.map(c => (
              <li key={c.id} className="border-b border-line">
                <button onClick={() => explore(`/discover?c=${c.id}`)} className="group w-full grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-6 py-5 text-left">
                  <span className="display text-3xl md:text-4xl transition-transform duration-300 ease-out can-hover:group-hover:translate-x-2">{c.label}</span>
                  <span className="hidden md:block text-ink-2">{c.blurb}</span>
                  <ProductImage src={OCCASION_PHOTO[c.id]} alt="" className="w-14 h-[4.5rem] md:w-16 md:h-20 can-hover:opacity-70 can-hover:group-hover:opacity-100 transition-opacity" />
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Seasonal inspiration */}
        <section aria-labelledby="season-h" className="mt-28 lg:mt-40 mx-auto max-w-page px-5 sm:px-8 grid lg:grid-cols-12 gap-8 lg:gap-6">
          <div className="lg:col-span-5">
            <EditorialImage shot={SHOTS.lace} alt="Close-up of a cream crocheted panel with raised flowers" sizes="(min-width: 1024px) 40vw, 100vw" className="aspect-[4/5] lg:aspect-[3/4]" />
          </div>
          <div className="lg:col-span-6 lg:col-start-7 flex flex-col justify-end">
            <h2 id="season-h" className="display text-4xl md:text-5xl display-tight">The {seasonCat.label.toLowerCase()} edit</h2>
            <p className="text-ink-2 mt-3 max-w-lg">{seasonCat.blurb}: three looks the engine ranks highest for the season right now, from garments the catalogue tags for it.</p>
            <ul className="grid grid-cols-3 gap-3 mt-8">
              {(seasonal ?? [null, null, null]).map((l, i) => <li key={l?.key ?? i}>{l ? <><LookCollage items={l.items} className="aspect-[3/4]" /><p className="text-sm mt-2 line-clamp-2">{l.name}</p></> : <LookPlaceholder />}</li>)}
            </ul>
            <Button variant="quiet" className="self-start mt-6 h-auto" onClick={() => explore(`/discover?c=${season}`)}>Browse the full {seasonCat.label.toLowerCase()} edit</Button>
          </div>
        </section>

        {/* Editorial stories, from real readership data */}
        <section aria-labelledby="stories-h" className="mt-28 lg:mt-40 mx-auto max-w-page px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-6 items-end mb-12">
            <h2 id="stories-h" className="display text-4xl md:text-5xl display-tight lg:col-span-6">What people are reading about</h2>
            <p className="text-ink-2 lg:col-span-5 lg:col-start-8">The styles whose Wikipedia articles held readers best from {TREND_FROM} to {TREND_TO}. It measures interest, not sales. <a href={allViews} target="_blank" rel="noopener noreferrer" className="underline">See the page views<WebLinkNote /></a>.</p>
          </div>
          <div className="space-y-16">
            {TRENDS.slice(0, 3).map((t, i) => (
              <article key={t.styleName} className={`grid md:grid-cols-12 gap-6 md:gap-10 items-center ${i % 2 ? 'md:[&>*:first-child]:order-2' : ''}`}>
                <div className={`md:col-span-4 ${i % 2 ? 'md:col-start-9' : ''}`}>{t.image && <ProductImage src={t.image} alt="" className="aspect-[3/4]" />}</div>
                <div className={`md:col-span-7 ${i % 2 ? 'md:col-start-1 md:row-start-1' : 'md:col-start-6'}`}>
                  <p className="text-sm text-ink-3 num">About {t.monthlyReaders.toLocaleString('en-IN')} readers a month, {t.change >= 0 ? `up ${t.change}%` : `down ${-t.change}%`}</p>
                  <h3 className="display text-4xl md:text-5xl mt-2">{t.styleName}</h3>
                  <p className="text-ink-2 mt-4 max-w-prose text-lg leading-relaxed">{t.intro}</p>
                  <p className="text-sm text-ink-2 mt-4">Key pieces: {t.keyPieces.join(', ').toLowerCase()}.</p>
                  <a href={t.source.uri} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-xs text-ink-3 link-quiet">{t.source.title} <ExternalIcon className="w-3 h-3" /><WebLinkNote /></a>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Popular styles */}
        <section aria-labelledby="styles-h" className="mt-28 lg:mt-40 mx-auto max-w-page px-5 sm:px-8 grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4">
            <h2 id="styles-h" className="display text-4xl md:text-5xl display-tight">Popular styles</h2>
            <p className="text-ink-2 mt-3">Ten of the 37 styles in the style library, with their Wikipedia introductions. Each one maps to a style the engine knows.</p>
          </div>
          <ul className="lg:col-span-7 lg:col-start-6 border-t border-line">
            {POPULAR.map(s => (
              <li key={s.styleName} className="border-b border-line">
                <details className="group">
                  <summary className="list-none cursor-pointer flex items-baseline justify-between gap-4 py-4 [&::-webkit-details-marker]:hidden">
                    <span className="display text-2xl">{s.styleName}</span>
                    <span className="text-xs text-ink-3 group-open:hidden">Read</span><span className="text-xs text-ink-3 hidden group-open:inline">Close</span>
                  </summary>
                  <div className="pb-5 text-sm text-ink-2 max-w-prose">
                    <p>{s.description.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ')}</p>
                    <p className="mt-2">Key pieces: {s.keyElements.slice(0, 4).join(', ').toLowerCase()}.</p>
                    <a href={s.source!.uri} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-ink-3 underline">Wikipedia: {s.source!.title} <ExternalIcon className="w-3 h-3" /><WebLinkNote /></a>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>

        {/* The stylist */}
        <section aria-labelledby="bot-h" className="mt-28 lg:mt-40 bg-ink text-bg">
          <div className="mx-auto max-w-page px-5 sm:px-8 py-20 lg:py-28 grid lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5">
              <h2 id="bot-h" className="display text-4xl md:text-5xl display-tight">A stylist to ask, any time</h2>
              <p className="text-bg/75 mt-4 max-w-md">Ask what to wear, what goes with a piece you own, or for combinations from your wardrobe. Answers come from the styling engine and written style notes on your device, with the looks to go with them.</p>
              <p className="text-bg/60 text-sm mt-6">Everything is answered on this device.</p>
              <Link to="/bot" className="mt-8 inline-flex items-center justify-center h-12 px-6 bg-bg text-ink font-medium">Ask the stylist</Link>
            </div>
            <ul className="lg:col-span-6 lg:col-start-7 space-y-3 self-end" aria-label="Things you can ask">
              {PROMPTS.map((p, i) => <li key={p} className={`display text-2xl md:text-3xl text-bg/90 ${i % 2 ? 'lg:pl-16' : ''}`}>“{p}”</li>)}
            </ul>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-page px-5 sm:px-8 py-16 grid md:grid-cols-12 gap-10 text-sm">
        <div className="md:col-span-4">
          <Wordmark className="text-3xl" />
          <p className="text-ink-3 mt-4 max-w-xs">No accounts. Your answers, wardrobe photos and saved looks are stored in this browser and never leave it.</p>
        </div>
        <nav aria-label="Footer" className="md:col-span-2">
          <ul className="space-y-2">
            <li><Link to="/onboarding" className="link-quiet">Set up your style</Link></li>
            <li><Link to="/discover" className="link-quiet">Explore collections</Link></li>
            <li><Link to="/shop" className="link-quiet">Browse the catalogue</Link></li>
            <li><Link to="/about" className="link-quiet">About</Link></li>
            <li><Link to="/your-data" className="link-quiet">Your data</Link></li>
          </ul>
        </nav>
        <div id="credits" className="md:col-span-6">
          <h2 className="font-medium">Photography</h2>
          <ul className="mt-2 space-y-1 text-ink-3 text-xs">
            {CREDITS.map(c => <li key={c.url}><a href={c.url} target="_blank" rel="noopener noreferrer" className="underline decoration-ink/20 hover:decoration-ink">{c.shot}</a>, {c.author}, {c.licence}. Resized.</li>)}
          </ul>
          <p className="mt-3 text-xs text-ink-3">Product photos come from a sample of Myntra listings (2011 to 2017). Style text and page views from Wikipedia.</p>
        </div>
      </footer>
    </div>
  );
};
