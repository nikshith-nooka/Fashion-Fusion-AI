import React, { useCallback, useEffect, useState } from 'react';
import { useProfile } from '../contexts/ProfileContext';
import { useFeatureState, type HomeLook } from '../contexts/FeatureStateContext';
import { generateOutfitsForMood, pieceFromCatalog, shopUrl } from '../services/styleEngine';
import { generateImageForOutfit } from '../services/collage';
import { answeredCount, brandPicks, homeRequests, moodFromPreferences, OCCASION_CHOICES, withoutMoodQuote } from '../services/personalise';
import { Button, Card, ErrorNote, ProductImage, Skeleton, buttonClass } from '../components/ui';
import { BookIcon, ChatIcon, ExternalIcon, HangerIcon, ShuffleIcon, SparkIcon, TrendIcon } from '../components/Icons';
import type { View } from '../App';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

/** A look as a small mosaic of its real piece photos. */
const LookTile: React.FC<{ look: HomeLook; onOpen: () => void; busy: boolean }> = ({ look, onOpen, busy }) => {
  const pieces = look.pieces.slice(0, 4);
  return (
    <Card as="article" className="overflow-hidden flex flex-col">
      <div className="grid grid-cols-4 gap-px bg-line">
        {pieces.map((p, i) => (
          <ProductImage key={i} src={p.image} alt={p.name} contain={!p.owned} className="aspect-[3/4]" />
        ))}
        {Array.from({ length: 4 - pieces.length }, (_, i) => <div key={`e${i}`} className="bg-tile" />)}
      </div>
      <div className="p-5 flex flex-col flex-1">
        <p className="text-xs font-semibold text-accent">{look.label}</p>
        <h3 className="display text-xl mt-1">{look.name}</h3>
        <p className="text-sm text-ink-2 mt-2 line-clamp-2">{look.description}</p>
        <div className="mt-auto pt-5">
          <Button variant="secondary" size="sm" onClick={onOpen} disabled={busy}>{busy ? 'Opening…' : 'See the pieces'}</Button>
        </div>
      </div>
    </Card>
  );
};

export const Dashboard: React.FC<{ setView: (view: View) => void }> = ({ setView }) => {
  const profile = useProfile();
  const { username, styleDNA, preferences, wardrobe, gender, bodyProfile } = profile;
  const { homeLooks, setHomeLooks, setStylistResult, setStylistError } = useFeatureState();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const { done, total } = answeredCount(preferences);
  const picks = brandPicks(preferences, 6);
  const name = username === 'Guest' ? '' : `, ${username}`;

  const makeLooks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const looks = await Promise.all(homeRequests(preferences).map(async r => ({
        ...withoutMoodQuote(await generateOutfitsForMood(r.mood, r.occasion, gender, wardrobe.length > 0, wardrobe, styleDNA ?? undefined, bodyProfile), r.mood),
        label: r.label, occasion: r.occasion, mood: r.mood,
      })));
      setHomeLooks(looks);
    } catch (e) {
      console.error(e);
      setError("We couldn't put your looks together just now.");
    } finally {
      setLoading(false);
    }
  }, [preferences, gender, wardrobe, styleDNA, bodyProfile, setHomeLooks]);

  useEffect(() => { if (!homeLooks) makeLooks(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Open a look in the Stylist with its moodboard.
  const open = async (key: string, look: Omit<HomeLook, 'label' | 'occasion' | 'mood'>) => {
    setOpening(key);
    try {
      const { pieces, ...outfit } = look;
      setStylistResult({ ...outfit, imageUrl: await generateImageForOutfit(pieces) });
      setStylistError(null);
      setView('stylist');
    } catch (e) {
      console.error(e);
      setError("We couldn't open that look. Try again.");
      setOpening(null);
    }
  };

  const styleMeNow = async () => {
    setOpening('now');
    setError(null);
    try {
      const occ = OCCASION_CHOICES.find(o => o.id === preferences.occasions[0]);
      const mood = [occ?.mood, moodFromPreferences(preferences)].filter(Boolean).join(' ');
      const look = withoutMoodQuote(await generateOutfitsForMood(mood, occ?.occasion ?? '', gender, wardrobe.length > 0, wardrobe, styleDNA ?? undefined, bodyProfile), mood);
      await open('now', look);
    } catch (e) {
      console.error(e);
      setError("We couldn't put a look together just now.");
      setOpening(null);
    }
  };

  const links: { view: View; title: string; text: string; Icon: React.FC<{ className?: string }> }[] = [
    { view: 'wardrobe', title: 'Wardrobe', text: wardrobe.length ? `${wardrobe.length} piece${wardrobe.length === 1 ? '' : 's'} saved` : 'Add photos of your clothes', Icon: HangerIcon },
    { view: 'bot', title: 'FusionBot', text: 'Ask what to wear or if colours go', Icon: ChatIcon },
    { view: 'library', title: 'Style library', text: 'Look up a style, get a starter look', Icon: BookIcon },
    { view: 'trends', title: 'Trend Pulse', text: 'Styles people are reading about', Icon: TrendIcon },
  ];

  return (
    <div className="space-y-12">
      <section className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="display text-3xl sm:text-4xl md:text-5xl">{greeting()}{name}.</h1>
          <p className="mt-3 text-ink-2 text-lg max-w-xl">
            {styleDNA ? `Looks picked for your ${styleDNA.title} style.` : done ? 'Looks picked from your answers.' : 'Here are a couple of looks to start with.'}
          </p>
        </div>
        <Button size="lg" onClick={styleMeNow} disabled={!!opening} className="w-full md:w-auto">
          <SparkIcon className="w-5 h-5" />{opening === 'now' ? 'Styling you…' : 'Style me now'}
        </Button>
      </section>

      {error && <ErrorNote action={<Button size="sm" variant="secondary" onClick={makeLooks}>Try again</Button>}>{error}</ErrorNote>}

      <section aria-labelledby="looks-h">
        <div className="flex items-center justify-between mb-5">
          <h2 id="looks-h" className="text-xl font-semibold">Looks for you</h2>
          <Button variant="ghost" size="sm" onClick={makeLooks} disabled={loading}><ShuffleIcon className="w-4 h-4" />{loading ? 'Shuffling…' : 'Shuffle'}</Button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {loading || !homeLooks
            ? [0, 1].map(i => (
              <div key={i} className="rounded-card border border-line overflow-hidden" aria-hidden="true">
                <div className="grid grid-cols-4 gap-px">{[0, 1, 2, 3].map(j => <div key={j} className="skeleton aspect-[3/4]" />)}</div>
                <div className="p-5 space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-6 w-2/3" /><Skeleton className="h-4 w-full" /></div>
              </div>
            ))
            : homeLooks.map((l, i) => <LookTile key={`${l.name}-${i}`} look={l} busy={opening === String(i)} onOpen={() => open(String(i), l)} />)}
        </div>
        {loading && <p role="status" className="sr-only">Putting your looks together</p>}
      </section>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card className="p-6">
          <h2 className="text-xl font-semibold">Your Style DNA</h2>
          {styleDNA ? (
            <>
              <p className="display text-2xl mt-4">{styleDNA.title}</p>
              <p className="text-ink-2 mt-2 text-sm max-w-prose">{styleDNA.summary}</p>
              <div className="flex gap-1.5 mt-5" role="img" aria-label={`${styleDNA.colorPalette.name} palette`}>
                {styleDNA.colorPalette.hexCodes.map(hex => <span key={hex} className="h-10 flex-1 rounded-md border border-ink/10" style={{ backgroundColor: hex }} />)}
              </div>
              <p className="text-xs text-ink-3 mt-2">{styleDNA.colorPalette.name}</p>
            </>
          ) : (
            <>
              <p className="text-ink-2 mt-2 text-sm max-w-prose">Five quick questions name your style and give you a colour palette. Every look then leans on it.</p>
              <Button className="mt-5" onClick={() => setView('quiz')}>Take the quiz</Button>
            </>
          )}
        </Card>
        <nav aria-label="Shortcuts" className="rounded-card bg-surface border border-line divide-y divide-line overflow-hidden">
          {links.map(({ view, title, text, Icon }) => (
            <button key={view} onClick={() => setView(view)} className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-sunk transition-colors">
              <span className="w-10 h-10 rounded-full bg-accent-soft text-accent flex items-center justify-center shrink-0"><Icon className="w-5 h-5" /></span>
              <span className="min-w-0"><span className="block font-semibold">{title}</span><span className="block text-sm text-ink-3 truncate">{text}</span></span>
            </button>
          ))}
        </nav>
      </section>

      {picks.length > 0 && (
        <section aria-labelledby="picks-h">
          <h2 id="picks-h" className="text-xl font-semibold">From brands you like</h2>
          <p className="text-sm text-ink-3 mt-1 mb-5">Sample catalogue pieces. Links open a Myntra search for similar items.</p>
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {picks.map(i => (
              <li key={i.id}>
                <ProductImage src={pieceFromCatalog(i).image} alt="" className="aspect-[3/4] rounded-card" />
                <p className="text-sm font-medium mt-2 line-clamp-2">{i.name}</p>
                <a href={shopUrl(i)} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                  Search on Myntra <ExternalIcon className="w-3 h-3" /><span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {done < total && (
        <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-accent-soft border-transparent">
          <div>
            <h2 className="font-semibold">Finish your profile</h2>
            <p className="text-sm text-ink-2 mt-1">You've answered {done} of {total} question groups. Colours, occasions and sizes make your looks closer to you.</p>
          </div>
          <button onClick={() => setView('onboarding')} className={`${buttonClass('primary')} shrink-0`}>Continue setup</button>
        </Card>
      )}
    </div>
  );
};
