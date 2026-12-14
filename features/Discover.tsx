import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LookCard, LookCardSkeleton } from '../components/OutfitCard';
import { LookDetail } from '../components/LookDetail';
import { CATALOG, DISCOVER_CATEGORIES, rankOutfits, STYLE_LABEL, type OutfitFilters, type OutfitRequest, type RankedOutfit } from '../services/styleEngine';
import { tasteFromPreferences } from '../services/personalise';
import { useProfile } from '../contexts/ProfileContext';
import { useFeedback } from '../contexts/useFeedback';
import { Button, Chip, EmptyState, ErrorNote, PageHeader, Switch, fieldClass } from '../components/ui';
import { CompassIcon } from '../components/Icons';

const OCCASIONS = ['Casual Hangout', 'Date Night', 'Office / Professional', 'Formal Event', 'Creative / Artsy', 'Workout / Fitness', 'Cozy Day In'];
// Every colour with enough pieces to build looks around, A to Z.
const COLOURS = Object.entries(CATALOG.reduce<Record<string, number>>((n, i) => ({ ...n, [i.colour]: (n[i.colour] ?? 0) + 1 }), {}))
  .filter(([, n]) => n >= 20).map(([c]) => c).sort();
const WEATHER = [{ id: 'warm', label: 'Warm weather' }, { id: 'cold', label: 'Cold weather' }];
const PAGE = 12;

const Select: React.FC<{ label: string; value: string; onChange: (v: string) => void; any: string; options: { id: string; label: string }[] }> = ({ label, value, onChange, any, options }) => (
  <label className="block">
    <span className="block text-xs font-semibold text-ink-2 mb-1">{label}</span>
    <select name={label.toLowerCase()} value={value} onChange={e => onChange(e.target.value)} className={`${fieldClass} h-10 text-sm`}>
      <option value="">{any}</option>
      {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  </label>
);

/** Browse ranked looks by category, with filters. */
export const Discover: React.FC = () => {
  const { styleDNA, bodyProfile, gender, wardrobe, preferences } = useProfile();
  const fb = useFeedback();
  const [params, setParams] = useSearchParams();
  const category = DISCOVER_CATEGORIES.find(c => c.id === params.get('c')) ?? DISCOVER_CATEGORIES[0];
  const [filters, setFilters] = useState<OutfitFilters>({});
  const [useWardrobe, setUseWardrobe] = useState(false);
  const [looks, setLooks] = useState<RankedOutfit[] | null>(null);
  const [error, setError] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<RankedOutfit | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const req: OutfitRequest = { category: category.id, gender, useWardrobe, wardrobe, styleDNA: styleDNA ?? undefined, bodyProfile: bodyProfile ?? undefined,
    taste: tasteFromPreferences(preferences), filters };
  const key = JSON.stringify([category.id, filters, useWardrobe, gender]);

  // Rank again when the category or a filter changes (not on every like, so the grid doesn't jump around).
  useEffect(() => {
    if (!fb.ready) return;
    let live = true;
    setLooks(null);
    setError(false);
    setOpen(null);
    setShown(PAGE);
    rankOutfits({ ...req, feedback: fb.model }, { n: 24, seed: 1 })
      .then(l => { if (live) setLooks(l); })
      .catch(e => { console.error(e); if (live) setError(true); });
    return () => { live = false; };
  }, [key, fb.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // On a phone the chips scroll sideways: keep the chosen one in view (e.g. when opened from a link).
  const chipsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = chipsRef.current, chip = nav?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!nav || !chip || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft += chip.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - chip.offsetWidth) / 2;
  }, [category.id]);

  const set = (patch: Partial<OutfitFilters>) => setFilters(f => ({ ...f, ...patch }));
  const anyFilter = Object.values(filters).some(Boolean) || useWardrobe;
  const clear = () => { setFilters({}); setUseWardrobe(false); };
  const visible = (looks ?? []).filter(o => !fb.model.hiddenLooks.has(o.key) && !o.pieces.some(p => fb.model.hiddenPieces.has(p.image)));
  const toTop = () => requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));

  return (
    <div>
      <PageHeader title="Discover" intro="Browse full outfits by style or occasion, ranked for you." />

      <nav ref={chipsRef} aria-label="Categories" className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto">
        <div className="flex gap-2 sm:flex-wrap w-max sm:w-auto pb-1">
          {DISCOVER_CATEGORIES.map(c => (
            <Chip key={c.id} selected={c.id === category.id} onClick={() => setParams({ c: c.id }, { replace: true })}>{c.label}</Chip>
          ))}
        </div>
      </nav>

      <section aria-label="Filters" className="mt-6 rounded-card bg-surface border border-line p-4 sm:p-5">
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          <Select label="Style" value={filters.style ?? ''} onChange={v => set({ style: v })} any="Any style"
            options={Object.entries(STYLE_LABEL).map(([id, label]) => ({ id, label }))} />
          <Select label="Colour" value={filters.colour ?? ''} onChange={v => set({ colour: v })} any="Any colour"
            options={COLOURS.map(c => ({ id: c, label: c }))} />
          <Select label="Occasion" value={filters.occasion ?? ''} onChange={v => set({ occasion: v })} any="Any occasion"
            options={OCCASIONS.map(o => ({ id: o, label: o }))} />
          <Select label="Weather" value={filters.season ?? ''} onChange={v => set({ season: v })} any="Any weather" options={WEATHER} />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <Switch checked={useWardrobe} onChange={setUseWardrobe} label="Use my wardrobe"
            description={wardrobe.length ? 'Start from your own pieces, then fill gaps from the catalogue.' : 'Your wardrobe is empty, so pieces come from the catalogue.'} />
          {anyFilter && <Button variant="ghost" size="sm" onClick={clear}>Clear filters</Button>}
        </div>
        <p className="text-xs text-ink-3 mt-3">There's no budget filter: these sample listings don't include prices.</p>
      </section>

      <div ref={topRef} className="scroll-mt-6 mt-10">
        {open ? (
          <LookDetail look={open} req={req} backLabel={`All ${category.label} looks`}
            onBack={() => { setOpen(null); toTop(); }} onHidden={() => { setOpen(null); toTop(); }}
            onChange={l => { setLooks(ls => ls && ls.map(o => (o.key === open.key ? l : o))); setOpen(l); }}
            onSimilar={l => { setOpen(null); setLooks(null); rankOutfits({ ...req, feedback: fb.model }, { n: 24, seed: 1, like: l, avoid: [l] }).then(setLooks); toTop(); }} />
        ) : error ? (
          <ErrorNote>We couldn't load these looks. Try another category.</ErrorNote>
        ) : !looks ? (
          <ul className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">{[0, 1, 2].map(i => <li key={i}><LookCardSkeleton /></li>)}</ul>
        ) : visible.length ? (
          <section aria-labelledby="disc-h">
            <h2 id="disc-h" className="text-xl font-semibold">{category.label}</h2>
            <p className="text-sm text-ink-3 mt-1 mb-5">{category.blurb}. {visible.length} looks, best match first.</p>
            <ul className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {visible.slice(0, shown).map(o => <li key={o.key}><LookCard look={o} onOpen={() => { setOpen(o); toTop(); }} /></li>)}
            </ul>
            {visible.length > shown && <div className="flex justify-center mt-8"><Button variant="secondary" onClick={() => setShown(visible.length)}>Show {visible.length - shown} more looks</Button></div>}
          </section>
        ) : (
          <EmptyState icon={<CompassIcon className="w-6 h-6" />} title="No looks match these filters"
            action={anyFilter ? <Button onClick={clear}>Clear filters</Button> : undefined}>
            {anyFilter ? 'Try fewer filters, or another category.' : 'Try another category.'}
          </EmptyState>
        )}
      </div>
    </div>
  );
};
