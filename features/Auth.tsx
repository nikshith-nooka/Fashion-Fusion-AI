// Signed-out screens: the editorial landing at / (and any other address), sign up at /signup, log in at /login, and the
// server account's password reset (/forgot, /reset-password) and email confirmation (/verify-email).
// Everything on the landing is real: looks come from the ranking engine, stories and styles from data/styles.json and
// data/trends.json (Wikipedia text and page views, with their sources), photos are bundled with their licences.
import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { createUser, loginUser, continueAsGuest, AuthError, EMAIL_RE } from '../services/dbService';
import { ApiError, server, serverReachable } from '../services/api';
import { openServerAccount } from '../services/serverSync';
import { CATALOG, DISCOVER_CATEGORIES, getTrendCards, pieceFromCatalog, rankOutfits, STYLES, type RankedOutfit } from '../services/styleEngine';
import { seasonalCategory } from '../services/studio';
import { ThemeToggle, Wordmark } from '../components/Sidebar';
import { LookCollage, Swatches } from '../components/OutfitCard';
import { Button, EditorialImage, ErrorNote, Field, LookPlaceholder, ProductImage, SHOTS, WebLinkNote, fieldClass, buttonClass } from '../components/ui';
import { ArrowLeftIcon, ExternalIcon, EyeIcon, EyeOffIcon } from '../components/Icons';
import { dur, ease } from '../components/motion';
import { safeNext } from '../services/next';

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

/** Opens a guest session and goes to a public screen. Navigate first, so the session lands on the right page. */
function useExplore() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const explore = async (to = '/discover') => {
    setBusy(true);
    setError(null);
    navigate(to, { state: { exploring: true } });
    try { await continueAsGuest(); } catch (e) { console.error(e); navigate('/'); setError("Couldn't open a guest session. Check that this browser allows site storage, then try again."); setBusy(false); }
  };
  return { explore, busy, error };
}

/** Whether the account server answers: null while checking. Without it, accounts live on this device only. */
export function useServerReachable(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { let live = true; serverReachable().then(r => { if (live) setOk(r); }); return () => { live = false; }; }, []);
  return ok;
}

export const Masthead: React.FC = () => (
  <header className="mx-auto max-w-page px-5 sm:px-8 h-16 lg:h-20 flex items-center gap-4">
    <Link to="/" aria-label="Fashion Fusion, home"><Wordmark className="text-[1.3rem] sm:text-[1.55rem]" /></Link>
    <nav aria-label="Account" className="ml-auto flex items-center gap-0 sm:gap-3">
      <Link to="/login" className="h-11 px-2 sm:px-3 inline-flex items-center text-sm whitespace-nowrap link-quiet">Log in</Link>
      <Link to="/signup" className={`${buttonClass('primary', 'sm')} whitespace-nowrap px-3 sm:px-4`}><span className="sm:hidden">Sign up</span><span className="hidden sm:inline">Create account</span></Link>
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

const Landing: React.FC = () => {
  const { explore, busy, error } = useExplore();
  const trending = useLooks('smart-casual', 4, 7);
  const street = useLooks('streetwear', 1, 2);
  const season = seasonalCategory();
  const seasonal = useLooks(season, 3, 3);
  const seasonCat = DISCOVER_CATEGORIES.find(c => c.id === season)!;
  const online = useServerReachable();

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
              <Link to="/signup" className={buttonClass('primary', 'lg')}>Discover your style</Link>
              <Button variant="secondary" size="lg" onClick={() => explore('/discover')} disabled={busy}>{busy ? 'Opening…' : 'Explore collections'}</Button>
            </div>
            <p className="mt-4 text-xs text-ink-3">Exploring opens a guest session on this device; no account needed.</p>
            {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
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
                <button onClick={() => explore(`/discover?c=${c.id}`)} className="group text-left w-full" disabled={busy}>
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
              <Button variant="secondary" onClick={() => explore('/discover?c=smart-casual')} disabled={busy}>See all smart casual looks</Button>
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
                  <span className="display text-xl text-ink-3 num">{i + 1}</span>
                  <span><span className="block font-medium">{t}</span><span className="block text-sm text-ink-2 mt-1">{d}</span></span>
                </li>
              ))}
            </ol>
            <Link to="/signup" className={`${buttonClass('primary')} mt-9`}>Start your style profile</Link>
          </div>
        </section>

        {/* Explore by occasion */}
        <section aria-labelledby="occ-h" className="mx-auto max-w-page px-5 sm:px-8 mt-28 lg:mt-40">
          <h2 id="occ-h" className="display text-4xl md:text-5xl display-tight mb-8">Explore by occasion</h2>
          <ul className="border-t border-line">
            {OCCASION_CATS.map(c => (
              <li key={c.id} className="border-b border-line">
                <button onClick={() => explore(`/discover?c=${c.id}`)} disabled={busy} className="group w-full grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-6 py-5 text-left">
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
            <Button variant="quiet" className="self-start mt-6 h-auto" onClick={() => explore(`/discover?c=${season}`)} disabled={busy}>Browse the full {seasonCat.label.toLowerCase()} edit</Button>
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
              <p className="text-bg/60 text-sm mt-6">{online ? "With an account, cloud AI can phrase the answers when the server has it set up; without it, everything is answered on this device." : 'Everything is answered on this device.'}</p>
              <Link to="/signup" className="mt-8 inline-flex items-center justify-center h-12 px-6 bg-bg text-ink font-medium">Create an account to ask</Link>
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
          <p className="text-ink-3 mt-4 max-w-xs">{online ? 'Accounts are kept on our server and sync across your devices. As a guest, everything stays in this browser.' : 'This device only: accounts, answers and photos are stored in this browser.'}</p>
        </div>
        <nav aria-label="Footer" className="md:col-span-2">
          <ul className="space-y-2">
            <li><Link to="/signup" className="link-quiet">Create account</Link></li>
            <li><Link to="/login" className="link-quiet">Log in</Link></li>
            <li><button onClick={() => explore('/discover')} className="link-quiet">Explore as a guest</button></li>
            <li><button onClick={() => explore('/shop')} className="link-quiet">Browse the catalogue</button></li>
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

type Errors = Partial<Record<'name' | 'email' | 'password' | 'form', string>>;

/** The split account page: the form on the left, an editorial photo on the right (from 1024px). */
const Split: React.FC<{ shot?: (typeof SHOTS)[keyof typeof SHOTS]; back?: string; children: React.ReactNode }> = ({ shot = SHOTS.night, back = '/', children }) => (
  <div className="min-h-dvh grid lg:grid-cols-2">
    <div className="flex flex-col px-5 sm:px-10 lg:px-16 py-6">
      <div className="flex items-center justify-between"><Link to="/" aria-label="Fashion Fusion, home"><Wordmark /></Link><ThemeToggle /></div>
      <main id="main" className="flex-1 flex flex-col justify-center py-12 w-full max-w-md mx-auto lg:mx-0">
        <Link to={back} className="self-start -ml-3 mb-10 inline-flex items-center gap-1.5 h-10 px-3 text-sm text-ink-2 hover:text-ink">
          <ArrowLeftIcon className="w-4 h-4" />Back
        </Link>
        {children}
      </main>
    </div>
    <div className="hidden lg:block relative">
      <EditorialImage shot={shot} eager reveal={false} alt="" sizes="50vw" className="absolute inset-0" />
    </div>
  </div>
);

const DeviceOnlyNote: React.FC<{ online: boolean | null }> = ({ online }) => (
  <p className="mt-3 text-xs text-ink-3">{online
    ? 'Your account is kept on our server, so your looks, wardrobe and answers sync across your devices.'
    : online === false ? "This device only: the account server can't be reached, so this account is saved in this browser. There is no password recovery." : '\u00a0'}</p>
);

const AuthForm: React.FC<{ mode: 'signup' | 'login' }> = ({ mode }) => {
  const signup = mode === 'signup';
  const navigate = useNavigate();
  const { search } = useLocation();
  const next = safeNext(new URLSearchParams(search).get('next'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const online = useServerReachable();
  const minPassword = online ? 8 : 6; // server accounts ask for 8

  const check = (): Errors => {
    const e: Errors = {};
    if (signup && !/^[\w.\- ]{2,30}$/.test(name.trim())) e.name = name.trim() ? 'Use 2 to 30 letters, numbers, spaces, dots or dashes.' : 'Enter a display name.';
    if (signup && !EMAIL_RE.test(email.trim())) e.email = email.trim() ? 'Enter an email like name@example.com.' : 'Enter your email.';
    if (!signup && !email.trim()) e.email = 'Enter your email.';
    if (signup && password.length < minPassword) e.password = password ? `Use at least ${minPassword} characters.` : 'Choose a password.';
    if (!signup && !password) e.password = 'Enter your password.';
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = check();
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (online && signup) await openServerAccount((await server.signup(email.trim(), name.trim(), password)).user);
      else if (online) {
        try {
          await openServerAccount((await server.login(email.trim(), password)).user);
        } catch (err) {
          // Not a server account: it may be an account made on this device before, which still signs in here.
          if (!(err instanceof ApiError && err.code === 'invalid_credentials')) throw err;
          try { await loginUser(email, password); } catch { throw err; }
        }
      } else if (signup) await createUser(name, password, email);
      else await loginUser(email, password);
      // Back to the page asked for; a new account answers the setup questions on the way (App.tsx keeps the page).
      navigate(next ?? (signup ? '/onboarding' : '/'), { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = err.details as { path: string; message: string }[] | undefined;
        const field = err.code === 'email_taken' ? 'email' : err.code === 'validation_error' ? (['email', 'password', 'username'].find(f => fields?.some(d => d.path.includes(f))) ?? 'form') : 'form';
        setErrors({ [field === 'username' ? 'name' : field]: err.code === 'validation_error' ? fields?.[0]?.message ?? err.message : err.message });
      } else if (err instanceof AuthError) {
        const field = ({ 'invalid-username': 'name', 'username-taken': 'name', 'invalid-email': 'email', 'email-taken': 'email', 'weak-password': 'password', 'invalid-credential': 'form' } as const)[err.code];
        setErrors({ [field]: err.message });
      } else {
        console.error(err);
        setErrors({ form: "Couldn't save to this browser's storage. Make sure site storage is allowed, then try again." });
      }
      setBusy(false);
    }
  };

  return (
    <Split shot={signup ? SHOTS.saree : SHOTS.night}>
      <h1 className="display text-4xl sm:text-5xl display-tight">{signup ? 'Create your account' : 'Welcome back'}</h1>
      <p className="mt-3 text-ink-2">{signup ? 'It takes a minute. Next come a few optional questions so your looks fit you.' : 'Log in to your looks, wardrobe and answers.'}</p>
      <form onSubmit={submit} noValidate className="mt-10 space-y-6">
        {errors.form && <ErrorNote>{errors.form}</ErrorNote>}
        {signup && (
          <Field label="Display name" hint="What we call you in the app." error={errors.name}>
            {p => <input {...p} value={name} onChange={e => setName(e.target.value)} autoComplete="nickname" className={fieldClass} />}
          </Field>
        )}
        <Field label={signup ? 'Email' : 'Email or name'} error={errors.email} hint={signup ? 'You log in with this.' : 'Accounts made before email sign-in use their name.'}>
          {p => <input {...p} type={signup ? 'email' : 'text'} inputMode="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete={signup ? 'email' : 'username'} autoCapitalize="none" spellCheck={false} className={fieldClass} />}
        </Field>
        <Field label="Password" hint={signup ? `At least ${minPassword} characters.` : undefined} error={errors.password}>
          {p => (
            <div className="relative">
              <input {...p} type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} autoComplete={signup ? 'new-password' : 'current-password'} className={`${fieldClass} pr-12`} />
              <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}
                className="absolute right-1 top-1 w-10 h-10 flex items-center justify-center text-ink-3 hover:text-ink">
                {show ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
          )}
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={busy || online === null}>{busy ? (signup ? 'Creating account…' : 'Logging in…') : signup ? 'Create account' : 'Log in'}</Button>
      </form>
      <p className="mt-8 text-sm text-ink-2">
        {signup ? 'Already have an account?' : 'New here?'}{' '}
        <Link to={(signup ? '/login' : '/signup') + search} className="text-ink underline">{signup ? 'Log in' : 'Create an account'}</Link>
        {!signup && online && <>{' · '}<Link to="/forgot" className="text-ink underline">Forgot password?</Link></>}
      </p>
      <DeviceOnlyNote online={online} />
    </Split>
  );
};

/** Asks the server to email a reset link. Says plainly when the server has no email set up. */
const Forgot: React.FC = () => {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<boolean | null>(null); // true: sent (if the account exists); false: email isn't set up
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!EMAIL_RE.test(email.trim())) { setError('Enter an email like name@example.com.'); return; }
    setBusy(true);
    setError(null);
    try { setDone((await server.forgot(email.trim())).emailConfigured); }
    catch (e) { setError(e instanceof ApiError && e.status ? e.message : "Can't reach the account server. Password reset needs a connection."); }
    finally { setBusy(false); }
  };
  return (
    <Split back="/login">
      <h1 className="display text-4xl sm:text-5xl display-tight">Reset your password</h1>
      {done === true ? <p className="mt-4 text-ink-2" role="status">If there is an account for {email.trim()}, a reset link is on its way. It works once and expires in an hour.</p>
        : done === false ? <div className="mt-6" role="status"><ErrorNote>The reset email can't be sent: email isn't set up on this server. Ask whoever runs it to configure SMTP.</ErrorNote></div>
        : (
          <form onSubmit={submit} noValidate className="mt-10 space-y-6">
            <p className="text-ink-2">We'll email you a link to choose a new one. This works for server accounts; accounts kept only on this device can't be reset.</p>
            {error && <ErrorNote>{error}</ErrorNote>}
            <Field label="Email">
              {p => <input {...p} type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" spellCheck={false} className={fieldClass} />}
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</Button>
          </form>
        )}
    </Split>
  );
};

/** The page the emailed link opens: choose a new password. Every device is signed out afterwards. */
const ResetPassword: React.FC = () => {
  const token = new URLSearchParams(useLocation().search).get('token') ?? '';
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (password.length < 8) { setError('Use at least 8 characters.'); return; }
    setBusy(true);
    setError(null);
    try { await server.reset(token, password); setDone(true); }
    catch (e) { setError(e instanceof ApiError && e.status ? e.message : "Can't reach the account server. Try again when you're online."); }
    finally { setBusy(false); }
  };
  return (
    <Split back="/login">
      <h1 className="display text-4xl sm:text-5xl display-tight">Choose a new password</h1>
      {done ? (
        <div className="mt-4 space-y-6" role="status">
          <p className="text-ink-2">Your password is changed and every device was signed out. Log in with the new password.</p>
          <Link to="/login" className={buttonClass('primary', 'lg')}>Log in</Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-10 space-y-6">
          {error && <ErrorNote>{error}</ErrorNote>}
          <Field label="New password" hint="At least 8 characters.">
            {p => <input {...p} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" className={fieldClass} />}
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={busy || !token}>{busy ? 'Saving…' : 'Save new password'}</Button>
        </form>
      )}
    </Split>
  );
};

const VerifyEmail: React.FC = () => {
  const token = new URLSearchParams(useLocation().search).get('token') ?? '';
  const [state, setState] = useState<'busy' | 'ok' | string>('busy');
  useEffect(() => { server.verifyEmail(token).then(() => setState('ok'), e => setState(e instanceof Error ? e.message : 'That link did not work.')); }, [token]);
  return (
    <Split>
      <h1 className="display text-4xl sm:text-5xl display-tight">Confirm your email</h1>
      <p className="mt-4 text-ink-2" role="status">{state === 'busy' ? 'Checking the link…' : state === 'ok' ? 'Thanks, your email is confirmed.' : state}</p>
    </Split>
  );
};

/** Signed-out screens: landing at /, sign up at /signup, log in at /login, password reset at /forgot and /reset-password. */
export const Auth: React.FC = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/forgot')) return <Forgot />;
  if (pathname.startsWith('/reset-password')) return <ResetPassword />;
  if (pathname.startsWith('/verify-email')) return <VerifyEmail />;
  if (pathname.startsWith('/signup')) return <AuthForm key="signup" mode="signup" />;
  if (pathname.startsWith('/login')) return <AuthForm key="login" mode="login" />;
  return <Landing />;
};
