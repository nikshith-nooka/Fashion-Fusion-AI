import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useProfile } from '../contexts/ProfileContext';
import { useFeatureState, useOpenLook, type HomeLook } from '../contexts/FeatureStateContext';
import { useLive } from '../contexts/useLive';
import { useFeedback } from '../contexts/useFeedback';
import { clearRecent, listRecent, listSaved } from '../services/dbService';
import { LookCollage, LookThumb, SaveLookButton, Swatches } from '../components/OutfitCard';
import { useToast } from '../components/Toast';
import { DISCOVER_CATEGORIES, generateOutfitsForMood, getTrendCards, pieceFromCatalog, rankOutfits, shopUrl, STYLES, type OutfitRequest, type RankedOutfit } from '../services/styleEngine';
import { generateImageForOutfit } from '../services/collage';
import { answeredCount, brandPicks, buildHomeLooks, moodFromPreferences, OCCASION_CHOICES, STYLE_CHOICES, tasteFromPreferences, withoutMoodQuote } from '../services/personalise';
import { dayNumber, outfitOfTheDay, seasonalCategory } from '../services/studio';
import { hexOf } from '../services/colour';
import { Button, ErrorNote, ProductImage, SectionHead, Skeleton, buttonClass } from '../components/ui';
import { ExternalIcon, ShuffleIcon, SparkIcon } from '../components/Icons';
import { dur, ease } from '../components/motion';
import type { View } from '../App';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
const today = () => new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

/** The moodboard for a home look, built when it is opened or saved. */
const homeWithImage = async ({ pieces, label: _l, occasion: _o, mood: _m, ...outfit }: HomeLook) => ({ ...outfit, imageUrl: await generateImageForOutfit(pieces) });
const rankedWithImage = async (look: RankedOutfit) =>
  ({ name: look.name, description: look.description, items: look.items, imagePrompt: look.imagePrompt, imageUrl: await generateImageForOutfit(look.pieces) });

/** Ranked looks for one request, recomputed when `key` changes. */
function useRanked(req: OutfitRequest, key: string, n: number, seed: number) {
  const [looks, setLooks] = useState<RankedOutfit[] | null>(null);
  useEffect(() => {
    let live = true;
    setLooks(null);
    rankOutfits(req, { n, seed }).then(l => { if (live) setLooks(l); }).catch(e => { console.error(e); if (live) setLooks([]); });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return looks;
}

/** A home look: the collage leads, the label and name sit under it. */
const CuratedLook: React.FC<{ look: HomeLook; onOpen: () => void; busy: boolean; lead?: boolean }> = ({ look, onOpen, busy, lead }) => (
  <article className="group flex flex-col">
    <button onClick={onOpen} disabled={busy} className="text-left">
      <LookCollage items={look.items} className={lead ? 'aspect-[4/5] md:aspect-[5/4]' : 'aspect-[4/5]'} />
      <span className="block mt-4 text-sm text-ink-3">{look.label}</span>
      <span className={`block display mt-1 group-hover:underline decoration-1 underline-offset-4 ${lead ? 'text-3xl' : 'text-2xl'}`}>
        {busy ? 'Opening…' : look.name}<span className="sr-only">, open in the Studio</span>
      </span>
    </button>
    <p className="text-sm text-ink-2 mt-2 line-clamp-2 max-w-prose">{look.description}</p>
    <div className="mt-4"><SaveLookButton items={look.items} getLook={() => homeWithImage(look)} /></div>
  </article>
);

export const Dashboard: React.FC<{ setView: (view: View) => void }> = ({ setView }) => {
  const profile = useProfile();
  const { uid, username, styleDNA, preferences, wardrobe, gender, bodyProfile } = profile;
  const { homeLooks: home, setHomeLooks } = useFeatureState();
  const fb = useFeedback();
  const showLook = useOpenLook();
  const toast = useToast();
  const saved = useLive(() => listSaved(uid), [uid]);
  const recent = useLive(() => listRecent(uid), [uid]);
  // The answers the home looks depend on: change one in Profile and new looks are built.
  const key = JSON.stringify([preferences, gender, styleDNA?.title, bodyProfile.bodyType, wardrobe.map(w => w.id)]);
  const homeLooks = home?.looks;
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const { done, total } = answeredCount(preferences);
  const picks = brandPicks(preferences, 6);
  const name = username === 'Guest' ? '' : `, ${username}`;

  // One request shape for the day's look and the seasonal edit: your line, taste, style and body notes.
  const firstOcc = OCCASION_CHOICES.find(o => o.id === preferences.occasions[0]);
  const base: OutfitRequest = { gender, wardrobe, styleDNA: styleDNA ?? undefined, bodyProfile, taste: tasteFromPreferences(preferences) };
  const day = dayNumber();
  const [ootd, setOotd] = useState<RankedOutfit | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setOotd(undefined);
    outfitOfTheDay({ ...base, occasion: firstOcc?.occasion }).then(l => { if (live) setOotd(l); }).catch(e => { console.error(e); if (live) setOotd(null); });
    return () => { live = false; };
  }, [key, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const season = seasonalCategory();
  const seasonCat = DISCOVER_CATEGORIES.find(c => c.id === season)!;
  const seasonal = useRanked({ ...base, category: season }, `${key}-${season}-${day}`, 3, day);

  const inspiration = STYLES[day % STYLES.length];
  const trends = getTrendCards();

  const makeLooks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setHomeLooks({ key, looks: await buildHomeLooks(preferences, gender, wardrobe, styleDNA ?? undefined, bodyProfile, undefined, fb.model) });
    } catch (e) {
      console.error(e);
      setError("We couldn't put your looks together just now.");
    } finally {
      setLoading(false);
    }
  }, [key, preferences, gender, wardrobe, styleDNA, bodyProfile, setHomeLooks, fb.model]);

  useEffect(() => { if (fb.ready && home?.key !== key) makeLooks(); }, [key, fb.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Open any look in the Studio with its moodboard. */
  const open = async (id: string, build: () => Promise<Parameters<typeof showLook>[0]>) => {
    setOpening(id);
    try {
      showLook(await build());
    } catch (e) {
      console.error(e);
      setError("We couldn't open that look. Try again.");
      setOpening(null);
    }
  };

  const styleMeNow = () => open('now', async () => {
    const mood = [firstOcc?.mood, moodFromPreferences(preferences)].filter(Boolean).join(' ');
    const look = withoutMoodQuote(await generateOutfitsForMood(mood, firstOcc?.occasion ?? '', gender, wardrobe.length > 0, wardrobe, styleDNA ?? undefined,
      bodyProfile, undefined, undefined, tasteFromPreferences(preferences), fb.model), mood);
    return homeWithImage({ ...look, label: '', occasion: '', mood });
  });

  const styles = preferences.styles.map(s => STYLE_CHOICES.find(c => c.id === s)?.label).filter(Boolean) as string[];
  const occasions = preferences.occasions.map(o => OCCASION_CHOICES.find(c => c.id === o)?.label).filter(Boolean) as string[];

  return (
    <div className="space-y-20 md:space-y-28">
      {/* Greeting */}
      <section className="pt-2 flex flex-col gap-6 md:flex-row md:items-end md:justify-between border-b border-line pb-8">
        <div>
          <p className="text-sm text-ink-3">{today()}</p>
          <h1 className="display text-4xl sm:text-5xl md:text-6xl mt-2">{greeting()}{name}.</h1>
          <p className="mt-4 text-ink-2 text-lg max-w-xl">
            {styleDNA ? `Today's looks lean on your ${styleDNA.title} style.` : done ? "Today's looks are picked from your answers." : 'A few looks to start with. Answer more questions and they get closer to you.'}
          </p>
        </div>
        <Button size="lg" onClick={styleMeNow} disabled={!!opening} className="w-full md:w-auto shrink-0">
          <SparkIcon className="w-5 h-5" />{opening === 'now' ? 'Styling you…' : 'Style me now'}
        </Button>
      </section>

      {error && <ErrorNote action={<Button size="sm" variant="secondary" onClick={makeLooks}>Try again</Button>}>{error}</ErrorNote>}

      {/* Curated for you */}
      <section aria-labelledby="curated-h">
        <SectionHead id="curated-h" title="Curated for you" note="Built from your answers, your wardrobe and what you liked."
          action={<Button variant="ghost" size="sm" onClick={makeLooks} disabled={loading}><ShuffleIcon className="w-4 h-4" />{loading ? 'Shuffling…' : 'Shuffle'}</Button>} />
        <div className="grid gap-10 md:grid-cols-12 md:gap-8">
          {loading || !homeLooks
            ? [0, 1].map(i => <div key={i} className={i ? 'md:col-span-5' : 'md:col-span-7'} aria-hidden="true"><div className="skeleton aspect-[4/5]" /><Skeleton className="h-6 w-2/3 mt-4" /></div>)
            : homeLooks.map((l, i) => (
              <div key={`${l.name}-${i}`} className={i === 0 ? 'md:col-span-7' : 'md:col-span-5 md:mt-24'}>
                <CuratedLook look={l} lead={i === 0} busy={opening === String(i)} onOpen={() => open(String(i), () => homeWithImage(l))} />
              </div>
            ))}
        </div>
        {loading && <p role="status" className="sr-only">Putting your looks together</p>}
      </section>

      {/* Outfit of the day */}
      <section aria-labelledby="ootd-h" className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16 items-center">
        <div className="lg:order-2">
          {ootd === undefined ? <div className="skeleton aspect-[4/5]" aria-hidden="true" /> : ootd ? <LookCollage items={ootd.items} /> : null}
        </div>
        <div className="lg:order-1">
          <h2 id="ootd-h" className="text-sm text-ink-3">Outfit of the day</h2>
          {ootd === undefined ? <Skeleton className="h-12 w-3/4 mt-3" /> : ootd ? (
            <>
              <p className="display text-4xl md:text-5xl mt-3">{ootd.name}</p>
              <p className="text-ink-2 mt-4 max-w-prose">{ootd.why[0] ?? ootd.description}</p>
              <Swatches palette={ootd.palette} showNames className="mt-6" />
              <p className="text-xs text-ink-3 mt-6 max-w-sm">The same look all day for anyone with your answers. A new one tomorrow.</p>
              <div className="flex flex-wrap gap-2 mt-6">
                <Button onClick={() => open('ootd', () => rankedWithImage(ootd))} disabled={!!opening}>{opening === 'ootd' ? 'Opening…' : 'Open in the Studio'}</Button>
                <SaveLookButton items={ootd.items} size="md" getLook={() => rankedWithImage(ootd)} />
              </div>
            </>
          ) : <p className="text-ink-2 mt-3">No look today: the catalogue has nothing for these answers. Try another occasion in Profile.</p>}
        </div>
      </section>

      {/* Today's inspiration and your style universe */}
      <section className="grid gap-12 lg:grid-cols-12 lg:gap-8">
        <article aria-labelledby="insp-h" className="lg:col-span-7 border-t border-ink pt-6">
          <h2 id="insp-h" className="text-sm text-ink-3">Today's inspiration</h2>
          <p className="display text-4xl md:text-5xl mt-3">{inspiration.styleName}</p>
          <p className="text-ink-2 mt-4 max-w-prose leading-relaxed line-clamp-4">{inspiration.description}</p>
          {inspiration.keyElements.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Key pieces">
              {inspiration.keyElements.slice(0, 6).map(k => <li key={k} className="rounded-full border border-line px-3 py-1.5 text-sm">{k}</li>)}
            </ul>
          )}
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <button onClick={() => setView('library')} className="link-quiet">Look it up in the style library</button>
            {inspiration.source && <a href={inspiration.source.uri} target="_blank" rel="noopener noreferrer" className="link-quiet inline-flex items-center gap-1">Read on Wikipedia <ExternalIcon className="w-3 h-3" /><span className="sr-only">(opens in a new tab)</span></a>}
          </div>
        </article>
        <article aria-labelledby="uni-h" className="lg:col-span-5 bg-surface border border-line rounded-card p-6 md:p-8">
          <h2 id="uni-h" className="text-sm text-ink-3">Your style universe</h2>
          {styleDNA ? (
            <>
              <p className="display text-3xl mt-3">{styleDNA.title}</p>
              <p className="text-sm text-ink-2 mt-2 line-clamp-3">{styleDNA.summary}</p>
              <div className="flex mt-5 h-14" role="img" aria-label={`${styleDNA.colorPalette.name} palette`}>
                {styleDNA.colorPalette.hexCodes.map(hex => <span key={hex} className="flex-1 first:rounded-l-ctl last:rounded-r-ctl" style={{ backgroundColor: hex }} />)}
              </div>
            </>
          ) : (
            <p className="text-sm text-ink-2 mt-3">Five quick questions name your style and add a palette that every look leans on.</p>
          )}
          <dl className="mt-6 space-y-4 text-sm">
            {styles.length > 0 && <div><dt className="text-ink-3">Styles</dt><dd className="mt-1">{styles.join(', ')}</dd></div>}
            {preferences.colours.length > 0 && (
              <div><dt className="text-ink-3">Colours</dt><dd className="mt-2 flex flex-wrap gap-1.5">
                {preferences.colours.map(c => <span key={c} title={c} className="w-6 h-6 rounded-full ring-1 ring-ink/15" style={{ background: hexOf(c) }}><span className="sr-only">{c}</span></span>)}
              </dd></div>
            )}
            {occasions.length > 0 && <div><dt className="text-ink-3">Dressing for</dt><dd className="mt-1">{occasions.join(', ')}</dd></div>}
          </dl>
          <div className="mt-6 flex flex-wrap gap-2">
            {!styleDNA && <Button size="sm" onClick={() => setView('quiz')}>Take the quiz</Button>}
            <Button size="sm" variant="secondary" onClick={() => setView('profile')}>Edit your answers</Button>
          </div>
        </article>
      </section>

      {/* Trending */}
      <section aria-labelledby="trend-h">
        <SectionHead id="trend-h" title="Trending this week" note={`Styles ranked by Wikipedia readers, ${trends.from} to ${trends.to}.`}
          action={<Button variant="ghost" size="sm" onClick={() => setView('trends')}>All trends</Button>} />
        <ol className="grid gap-x-6 gap-y-10 grid-cols-2 lg:grid-cols-4">
          {trends.cards.slice(0, 4).map(c => (
            <li key={c.styleName} className="flex flex-col">
              {c.image ? <ProductImage src={c.image} alt="" className="aspect-[3/4] bg-tile" /> : <div className="aspect-[3/4] bg-tile" />}
              <p className="mt-3 flex items-baseline gap-3"><span className="display text-3xl num">{c.rank}</span><span className="display text-xl leading-tight">{c.styleName}</span></p>
              <p className="text-xs text-ink-3 mt-1 num">{c.monthlyReaders.toLocaleString()} readers a month, {c.change >= 0 ? 'up' : 'down'} {Math.abs(Math.round(c.change))}%</p>
              <a href={c.source.uri} target="_blank" rel="noopener noreferrer" className="link-quiet text-sm mt-2 self-start">Read about it<span className="sr-only"> on Wikipedia (opens in a new tab)</span></a>
            </li>
          ))}
        </ol>
      </section>

      {/* Seasonal edit */}
      <section aria-labelledby="season-h">
        <SectionHead id="season-h" title={`The ${seasonCat.label.toLowerCase()} edit`} note={seasonCat.blurb}
          action={<Link to={`/discover?c=${season}`} className={buttonClass('ghost', 'sm')}>See all</Link>} />
        <ul className="rail flex gap-5 overflow-x-auto -mx-5 px-5 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 sm:overflow-visible">
          {(seasonal ?? [null, null, null]).map((l, i) => (
            <li key={l?.key ?? i} className="w-[72vw] shrink-0 snap-start sm:w-auto">
              {l ? (
                <button onClick={() => open(`s${i}`, () => rankedWithImage(l))} className="group text-left w-full">
                  <LookCollage items={l.items} />
                  <span className="block display text-xl mt-3 group-hover:underline decoration-1 underline-offset-4">{opening === `s${i}` ? 'Opening…' : l.name}</span>
                </button>
              ) : <div className="skeleton aspect-[4/5]" aria-hidden="true" />}
            </li>
          ))}
        </ul>
      </section>

      {/* Discover new looks */}
      <section aria-labelledby="disc-h">
        <SectionHead id="disc-h" title="Discover new looks" note={`${DISCOVER_CATEGORIES.length} edits, each ranked for you.`} />
        <ul className="flex flex-wrap gap-x-6 gap-y-3">
          {DISCOVER_CATEGORIES.map(c => (
            <li key={c.id}><Link to={`/discover?c=${c.id}`} className="display text-2xl md:text-3xl link-quiet">{c.label}</Link></li>
          ))}
        </ul>
      </section>

      {/* Recently viewed */}
      <section aria-labelledby="recent-h">
        <SectionHead id="recent-h" title="Recently viewed"
          action={recent?.length ? <Button variant="ghost" size="sm" onClick={async () => { await clearRecent(uid); toast('Recently viewed cleared'); }}>Clear</Button> : undefined} />
        {recent && (recent.length ? (
          <ul className="rail flex gap-5 overflow-x-auto -mx-5 px-5 sm:mx-0 sm:px-0">
            {recent.map(r => <li key={r.id} className="w-56 sm:w-64 shrink-0 snap-start"><LookThumb look={r.look} onOpen={() => showLook(r.look)} className="h-full" /></li>)}
          </ul>
        ) : <p className="text-ink-2">Looks you open show up here, so you can find them again.</p>)}
      </section>

      {/* Saved collection */}
      <section aria-labelledby="saved-h">
        <SectionHead id="saved-h" title="Your saved collection"
          action={saved?.length ? <Button variant="ghost" size="sm" onClick={() => setView('saved')}>See all {saved.length}</Button> : undefined} />
        {saved && (saved.length ? (
          <ul className="grid gap-x-5 gap-y-10 grid-cols-2 lg:grid-cols-4">
            {saved.slice(0, 4).map((s, i) => (
              <motion.li key={s.id} initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: dur.base, ease: ease.out, delay: i * 0.05 }}>
                <LookThumb look={s.look} tall onOpen={() => showLook(s.look)} className="h-full" />
              </motion.li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-2">Nothing saved yet. Save any look and it waits for you here. <Link to="/discover" className="link-quiet text-ink">Browse looks</Link></p>
        ))}
      </section>

      {picks.length > 0 && (
        <section aria-labelledby="picks-h">
          <SectionHead id="picks-h" title="From brands you like" note="Sample catalogue pieces. Links open a Myntra search for similar items." />
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-8">
            {picks.map(i => (
              <li key={i.id}>
                <Link to={`/product/${i.id}`} className="group block">
                  <ProductImage src={pieceFromCatalog(i).image} alt="" className="aspect-[3/4] bg-tile" />
                  <span className="block text-sm mt-2 line-clamp-2 group-hover:underline">{i.name}</span>
                </Link>
                <a href={shopUrl(i)} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs link-quiet">
                  Search on Myntra <ExternalIcon className="w-3 h-3" /><span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {done < total && (
        <section className="border-t border-ink pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="display text-2xl">Finish your profile</h2>
            <p className="text-sm text-ink-2 mt-1">You've answered {done} of {total} question groups. Colours, occasions and sizes bring your looks closer to you.</p>
          </div>
          <button onClick={() => setView('onboarding')} className={`${buttonClass('primary')} shrink-0`}>Continue setup</button>
        </section>
      )}
    </div>
  );
};
