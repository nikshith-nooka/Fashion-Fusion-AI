// The wardrobe's two look screens: ranked outfits from your own pieces (optionally completed from the shop),
// and "What's missing", the one piece that would add the most new complete outfits.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LookCard, LookCardSkeleton } from '../components/OutfitCard';
import { LookDetail } from '../components/LookDetail';
import { MyntraLink, productPath } from '../components/ProductCard';
import { Button, Card, Chip, EmptyState, ErrorNote, ProductImage, ShopNote, Switch } from '../components/ui';
import { HangerIcon, SparkIcon } from '../components/Icons';
import { useProfile } from '../contexts/ProfileContext';
import { useFeedback } from '../contexts/useFeedback';
import { OCCASION_CHOICES, tasteFromPreferences } from '../services/personalise';
import { pieceFromCatalog, rankOutfits, type Line, type OutfitRequest, type RankedOutfit } from '../services/outfits';
import { findGaps, ownedPieces } from '../services/gaps';
import { plural } from '../services/feedback';

const ALL_OCCASIONS = ['Casual Hangout', 'Date Night', 'Office / Professional', 'Formal Event', 'Creative / Artsy', 'Workout / Fitness', 'Cozy Day In'];
const SHORT: Record<string, string> = { 'Casual Hangout': 'Casual', 'Office / Professional': 'Office', 'Creative / Artsy': 'Creative', 'Workout / Fitness': 'Workout' };
const short = (o: string) => SHORT[o] ?? o;

/** Your onboarding occasions, as Stylist occasions, in the order you picked them. */
function useMyOccasions(): string[] {
  const { preferences } = useProfile();
  return [...new Set(preferences.occasions.map(id => OCCASION_CHOICES.find(o => o.id === id)?.occasion).filter((o): o is string => !!o))];
}

/** What a complete outfit needs, in words, from what's missing among your available pieces. */
function missingNote(pieces: ReturnType<typeof ownedPieces>): string | null {
  const has = (c: string) => pieces.some(p => p.category === c);
  const base = has('Dresses') || (has('Tops') && has('Bottoms'));
  if (base && has('Footwear')) return null;
  const need = [!base && (has('Tops') ? 'a bottom' : has('Bottoms') ? 'a top' : 'a top and a bottom (or a dress)'), !has('Footwear') && 'a pair of shoes'].filter(Boolean);
  return `A complete outfit needs ${need.join(' and ')} that ${need.length > 1 ? 'are' : 'is'} ready to wear.`;
}

export const WardrobeOutfits: React.FC<{ onAdd: () => void; onMissing: () => void }> = ({ onAdd, onMissing }) => {
  const { gender, wardrobe, styleDNA, bodyProfile, preferences } = useProfile();
  const fb = useFeedback();
  const mine = useMyOccasions();
  const occasions = [...new Set([...mine, ...ALL_OCCASIONS])];
  const [occasion, setOccasion] = useState(occasions[0]);
  const [complete, setComplete] = useState(false);
  const [looks, setLooks] = useState<RankedOutfit[] | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<RankedOutfit | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const pieces = ownedPieces(wardrobe);
  const missing = missingNote(pieces);
  const req: OutfitRequest = { occasion, gender, wardrobe, useWardrobe: true, wardrobeOnly: !complete, styleDNA: styleDNA ?? undefined, bodyProfile,
    taste: tasteFromPreferences(preferences) };
  const key = JSON.stringify([occasion, complete, gender, wardrobe.map(w => [w.id, w.available, w.type, w.category, w.color])]);

  useEffect(() => {
    if (!fb.ready || (missing && !complete)) { setLooks([]); return; }
    let live = true;
    setLooks(null);
    setError(false);
    setOpen(null);
    rankOutfits({ ...req, feedback: fb.model }, { n: 24, seed: 1 })
      .then(l => { if (live) setLooks(l); })
      .catch(e => { console.error(e); if (live) setError(true); });
    return () => { live = false; };
  }, [key, fb.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const toTop = () => requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  const visible = (looks ?? []).filter(o => !fb.model.hiddenLooks.has(o.key));

  if (!wardrobe.length) {
    return (
      <EmptyState icon={<HangerIcon />} title="Add your clothes first" action={<Button onClick={onAdd}>Add a piece</Button>}>
        Once you've added a few tops, bottoms and shoes, we put them together into ranked outfits here.
      </EmptyState>
    );
  }

  return (
    <div ref={topRef} className="scroll-mt-6">
      {open ? (
        <LookDetail look={open} req={req} backLabel="All wardrobe outfits" onBack={() => { setOpen(null); toTop(); }} onHidden={() => { setOpen(null); toTop(); }}
          onChange={l => { setLooks(ls => ls && ls.map(o => (o.key === open.key ? l : o))); setOpen(l); }} />
      ) : (
        <>
          <div className="rounded-card bg-surface border border-line p-4 sm:p-5 space-y-4">
            <div role="group" aria-labelledby="wo-occ">
              <p id="wo-occ" className="text-sm font-semibold mb-3">Occasion</p>
              <div className="flex flex-wrap gap-2">{occasions.map(o => <Chip key={o} selected={occasion === o} onClick={() => setOccasion(o)}>{o}</Chip>)}</div>
            </div>
            <Switch checked={complete} onChange={setComplete} label="Complete with shop pieces"
              description="Fill a missing piece from the catalogue, at most two per look. Off: only what you own." />
          </div>

          <div className="mt-8">
            {error ? (
              <ErrorNote>We couldn't put your outfits together just now.</ErrorNote>
            ) : !looks ? (
              <ul className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">{[0, 1, 2].map(i => <li key={i}><LookCardSkeleton /></li>)}</ul>
            ) : visible.length ? (
              <section aria-labelledby="wo-h">
                <h2 id="wo-h" className="text-xl font-semibold">{visible.length} {visible.length === 1 ? 'outfit' : 'outfits'} for {occasion}</h2>
                <p className="text-sm text-ink-3 mt-1 mb-5">
                  {complete ? 'Your pieces first, with a shop piece where something is missing.' : 'Only pieces you own and have marked ready to wear.'} Best match first. Save the ones you like.
                </p>
                <ul className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                  {visible.map(o => <li key={o.key}><LookCard look={o} onOpen={() => { setOpen(o); toTop(); }} /></li>)}
                </ul>
              </section>
            ) : (
              <EmptyState icon={<SparkIcon className="w-6 h-6" />} title={missing && !complete ? 'Not enough pieces yet' : `No outfits for ${short(occasion)}`}
                action={
                  <div className="flex flex-col sm:flex-row gap-2">
                    {!complete && <Button onClick={() => setComplete(true)}>Complete with shop pieces</Button>}
                    <Button variant="secondary" onClick={onMissing}>See what's missing</Button>
                  </div>
                }>
                {missing && !complete ? missing : `None of your ready-to-wear pieces fit the rules for ${short(occasion).toLowerCase()} together. Try another occasion, or let the shop fill the gap.`}
              </EmptyState>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export const WardrobeGaps: React.FC<{ onAdd: () => void }> = ({ onAdd }) => {
  const { gender, wardrobe } = useProfile();
  const mine = useMyOccasions();
  const [chosen, setChosen] = useState<string[]>(mine.length ? mine : ['Casual Hangout', 'Office / Professional', 'Date Night']);
  const lines: Line[] = gender === 'Male' ? ['Men'] : gender === 'Female' ? ['Women'] : ['Men', 'Women'];
  const occasions = ALL_OCCASIONS.filter(o => chosen.includes(o));
  const result = useMemo(() => findGaps(wardrobe, occasions, lines, 6), [wardrobe, occasions.join(), lines.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = Object.values(result.now).reduce((a, b) => a + b, 0);
  const toggle = (o: string) => setChosen(c => (c.includes(o) ? (c.length > 1 ? c.filter(x => x !== o) : c) : [...c, o]));

  if (!wardrobe.length) {
    return (
      <EmptyState icon={<HangerIcon />} title="Add your clothes first" action={<Button onClick={onAdd}>Add a piece</Button>}>
        We look at what you own and work out which one piece would add the most new outfits.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-8">
      <div className="rounded-card bg-surface border border-line p-4 sm:p-5">
        <div role="group" aria-labelledby="gap-occ">
          <p id="gap-occ" className="text-sm font-semibold">Occasions to count</p>
          <p className="text-xs text-ink-3 mt-0.5 mb-3">{mine.length ? 'Starts with the occasions from your profile.' : 'Pick the occasions you dress for most.'}</p>
          <div className="flex flex-wrap gap-2">{ALL_OCCASIONS.map(o => <Chip key={o} selected={chosen.includes(o)} onClick={() => toggle(o)}>{o}</Chip>)}</div>
        </div>
        <div className="mt-5 pt-5 border-t border-line">
          <p className="text-sm text-ink-2">Right now your ready-to-wear pieces make</p>
          <p className="display text-3xl mt-1"><span className="num">{total}</span> complete {total === 1 ? 'outfit' : 'outfits'}</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm text-ink-2">
            {occasions.map(o => <li key={o}>{short(o)}: <span className="num font-semibold text-ink">{result.now[o]}</span></li>)}
          </ul>
        </div>
      </div>

      {result.gaps.length ? (
        <section aria-labelledby="gaps-h">
          <h2 id="gaps-h" className="text-xl font-semibold">Add one of these next</h2>
          <p className="text-sm text-ink-3 mt-1 mb-5">Each number is the count of new complete outfits that one piece makes with what you own, for the occasions above.</p>
          <ol className="space-y-4">
            {result.gaps.map((g, n) => (
              <li key={g.type}>
                <Card as="article" className="p-4 sm:p-5 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] md:items-center">
                  <div>
                    <p className="text-xs font-semibold text-ink-3">#{n + 1}</p>
                    <h3 className="text-lg font-semibold mt-0.5">{g.colour} {g.type}</h3>
                    <p className="mt-2"><span className="display text-2xl text-accent num">+{g.added}</span> <span className="text-sm text-ink-2">new {g.added === 1 ? 'outfit' : 'outfits'}</span></p>
                    <p className="text-xs text-ink-3 mt-1">{occasions.filter(o => g.byOccasion[o]).map(o => `${short(o)} +${g.byOccasion[o]}`).join(' · ')}</p>
                    <MyntraLink item={{ colour: g.colour, type: g.type, gender: lines.length === 1 ? lines[0] : undefined }} className="text-sm mt-3" />
                  </div>
                  <ul className="grid grid-cols-4 gap-2" aria-label={`${g.colour} ${plural(g.type)} in the catalogue`}>
                    {g.suggestions.slice(0, 4).map(i => (
                      <li key={i.id}>
                        <Link to={productPath(i.id)} className="block rounded-ctl overflow-hidden border border-line hover:border-ink-3 transition-colors" title={i.name}>
                          <ProductImage src={pieceFromCatalog(i).image} alt={i.name} className="aspect-[3/4]" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              </li>
            ))}
          </ol>
          <p className="text-xs text-ink-3 mt-5 max-w-prose">
            How we count: a complete outfit is a top and a bottom (or a dress) plus shoes, from pieces marked ready to wear, that keeps every rule for the
            occasion (no jeans at the office, for example) and has no two colours that clash. We try each type and colour in the catalogue as if you owned
            it and count the new outfits it makes. Accessories and layers don't complete an outfit, so they aren't suggested.
          </p>
          <ShopNote className="mt-2" />
        </section>
      ) : (
        <EmptyState icon={<SparkIcon className="w-6 h-6" />} title={missingNote(ownedPieces(wardrobe)) ? 'One piece isn\'t enough yet' : 'Nothing to add for these occasions'}
          action={<Button onClick={onAdd}>Add a piece</Button>}>
          {missingNote(ownedPieces(wardrobe))
            ? `${missingNote(ownedPieces(wardrobe))} No single new piece can make an outfit until then, so add a couple more of your clothes.`
            : 'No single piece from the catalogue would add an outfit for these occasions. Try other occasions.'}
        </EmptyState>
      )}
    </div>
  );
};
